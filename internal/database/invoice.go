package database

// Invoice persistence.
//
// An invoice is stored in two tables: one header row in invoices and one row
// per line item in invoice_items. The items keep a snapshot of the product
// name and price, so changing a product later never rewrites an old invoice.
//
// This is deliberately separate from the entity schema in schema.go: an
// invoice is a document with a variable number of nested items, not a flat
// record.

import (
	"database/sql"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode/utf8"
)

var (
	// ErrInvalidInvoice means the invoice failed validation; the message
	// explains which field is wrong and is safe to show to the user.
	ErrInvalidInvoice = errors.New("invalid invoice")
	// ErrInvoiceNotFound is returned when an update targets a missing id.
	ErrInvoiceNotFound = errors.New("invoice not found")
)

const (
	maxInvoiceItems = 200
	maxInvoiceText  = 200

	// InvoiceTypeSale removes stock; InvoiceTypePurchase adds stock.
	InvoiceTypeSale     = "sale"
	InvoiceTypePurchase = "purchase"
)

// InvoiceItem is one line of an invoice. Price and quantity are snapshots
// taken when the invoice is saved.
type InvoiceItem struct {
	ProductName string  `json:"productName"`
	Price       float64 `json:"price"`
	Quantity    float64 `json:"quantity"`
}

// Invoice is one saved invoice with its line items. Type is "sale" or
// "purchase"; an empty type is stored as a sale for older clients.
type Invoice struct {
	ID            int64         `json:"id"`
	Type          string        `json:"type"`
	CustomerName  string        `json:"customerName"`
	CustomerPhone string        `json:"customerPhone"`
	Total         float64       `json:"total"`
	CreatedAt     string        `json:"createdAt"`
	Items         []InvoiceItem `json:"items"`
}

// migrateInvoices creates the invoice tables. It is safe to run on every
// start, and it does not touch the existing entity tables.
func (s *Store) migrateInvoices() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS invoices (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			type TEXT NOT NULL DEFAULT 'sale',
			customer_name TEXT NOT NULL DEFAULT '',
			customer_phone TEXT NOT NULL DEFAULT '',
			total REAL NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS invoice_items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			invoice_id INTEGER NOT NULL,
			position INTEGER NOT NULL,
			product_name TEXT NOT NULL DEFAULT '',
			price REAL NOT NULL DEFAULT 0,
			quantity REAL NOT NULL DEFAULT 0,
			FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
		)`,
		`CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice
			ON invoice_items(invoice_id)`,
	}

	for _, statement := range statements {
		if _, err := s.db.Exec(statement); err != nil {
			return fmt.Errorf("migrate invoices: %w", err)
		}
	}

	// Older databases have invoices without a type; they were all sales.
	if err := s.ensureColumn("invoices", "type", "TEXT NOT NULL DEFAULT 'sale'"); err != nil {
		return err
	}
	return nil
}

// ListInvoices returns every invoice, newest first, with its items.
func (s *Store) ListInvoices() ([]Invoice, error) {
	rows, err := s.db.Query(
		`SELECT id, type, customer_name, customer_phone, total, created_at
		 FROM invoices ORDER BY id DESC`,
	)
	if err != nil {
		return nil, fmt.Errorf("list invoices: %w", err)
	}

	invoices := make([]Invoice, 0, 16)
	for rows.Next() {
		var invoice Invoice
		if err := rows.Scan(
			&invoice.ID,
			&invoice.Type,
			&invoice.CustomerName,
			&invoice.CustomerPhone,
			&invoice.Total,
			&invoice.CreatedAt,
		); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan invoice: %w", err)
		}
		invoice.Items = []InvoiceItem{}
		invoices = append(invoices, invoice)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, fmt.Errorf("list invoices: %w", err)
	}
	if err := rows.Close(); err != nil {
		return nil, fmt.Errorf("list invoices: %w", err)
	}

	if err := s.attachInvoiceItems(invoices); err != nil {
		return nil, err
	}
	return invoices, nil
}

// GetInvoice returns one invoice and its items. The boolean is false when the
// id does not exist.
func (s *Store) GetInvoice(id int64) (Invoice, bool, error) {
	var invoice Invoice
	err := s.db.QueryRow(
		`SELECT id, type, customer_name, customer_phone, total, created_at
		 FROM invoices WHERE id = ?`,
		id,
	).Scan(
		&invoice.ID,
		&invoice.Type,
		&invoice.CustomerName,
		&invoice.CustomerPhone,
		&invoice.Total,
		&invoice.CreatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return Invoice{}, false, nil
	}
	if err != nil {
		return Invoice{}, false, fmt.Errorf("read invoice %d: %w", id, err)
	}

	items, err := s.invoiceItems(id)
	if err != nil {
		return Invoice{}, false, err
	}
	invoice.Items = items
	return invoice, true, nil
}

// SaveInvoice inserts a new invoice when ID is zero and replaces an existing
// one otherwise. The total is always recomputed from the items, so the client
// cannot store a wrong total. Saving also moves product stock: an update first
// puts the old items back, then takes the new items out.
func (s *Store) SaveInvoice(invoice Invoice) (Invoice, error) {
	if invoice.ID < 0 {
		return Invoice{}, fmt.Errorf("%w: id must not be negative", ErrInvalidInvoice)
	}
	if err := validateInvoice(&invoice); err != nil {
		return Invoice{}, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return Invoice{}, fmt.Errorf("begin invoice save: %w", err)
	}
	defer tx.Rollback() // no-op after a successful Commit

	total := invoiceTotal(invoice.Items)
	var previousItems []InvoiceItem
	previousType := InvoiceTypeSale

	if invoice.ID > 0 {
		err := tx.QueryRow(`SELECT type FROM invoices WHERE id = ?`, invoice.ID).Scan(&previousType)
		if errors.Is(err, sql.ErrNoRows) {
			return Invoice{}, ErrInvoiceNotFound
		}
		if err != nil {
			return Invoice{}, fmt.Errorf("check invoice %d: %w", invoice.ID, err)
		}

		previousItems, err = invoiceItemsFrom(tx, invoice.ID)
		if err != nil {
			return Invoice{}, err
		}

		if _, err := tx.Exec(
			`UPDATE invoices
			 SET type = ?, customer_name = ?, customer_phone = ?, total = ?
			 WHERE id = ?`,
			invoice.Type, invoice.CustomerName, invoice.CustomerPhone, total, invoice.ID,
		); err != nil {
			return Invoice{}, fmt.Errorf("update invoice %d: %w", invoice.ID, err)
		}
		if _, err := tx.Exec(`DELETE FROM invoice_items WHERE invoice_id = ?`, invoice.ID); err != nil {
			return Invoice{}, fmt.Errorf("replace items of invoice %d: %w", invoice.ID, err)
		}
	} else {
		result, err := tx.Exec(
			`INSERT INTO invoices (type, customer_name, customer_phone, total, created_at)
			 VALUES (?, ?, ?, ?, ?)`,
			invoice.Type,
			invoice.CustomerName,
			invoice.CustomerPhone,
			total,
			time.Now().UTC().Format(time.RFC3339),
		)
		if err != nil {
			return Invoice{}, fmt.Errorf("insert invoice: %w", err)
		}
		id, err := result.LastInsertId()
		if err != nil {
			return Invoice{}, fmt.Errorf("insert invoice: last insert id: %w", err)
		}
		invoice.ID = id
	}

	// Undo the previous stock effect, then apply the new one. A new invoice has
	// no previous items, so only the second call changes stock. Changing an
	// invoice from sale to purchase reverses both directions correctly.
	if err := adjustProductStock(tx, previousItems, -invoiceStockSign(previousType)); err != nil {
		return Invoice{}, err
	}
	if err := adjustProductStock(tx, invoice.Items, invoiceStockSign(invoice.Type)); err != nil {
		return Invoice{}, err
	}

	for position, item := range invoice.Items {
		if _, err := tx.Exec(
			`INSERT INTO invoice_items
			 (invoice_id, position, product_name, price, quantity)
			 VALUES (?, ?, ?, ?, ?)`,
			invoice.ID, position, item.ProductName, item.Price, item.Quantity,
		); err != nil {
			return Invoice{}, fmt.Errorf("insert item for invoice %d: %w", invoice.ID, err)
		}
	}

	if err := tx.Commit(); err != nil {
		return Invoice{}, fmt.Errorf("commit invoice: %w", err)
	}

	// Read the stored row back so the caller gets the real id, total and
	// creation time in one consistent shape.
	stored, found, err := s.GetInvoice(invoice.ID)
	if err != nil {
		return Invoice{}, err
	}
	if !found {
		return Invoice{}, ErrInvoiceNotFound
	}
	return stored, nil
}

// DeleteInvoice removes one invoice and its items, putting the sold
// quantities back into product stock. The boolean reports whether a row
// existed.
func (s *Store) DeleteInvoice(id int64) (bool, error) {
	if id <= 0 {
		return false, fmt.Errorf("%w: id must be positive", ErrInvalidInvoice)
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return false, fmt.Errorf("begin invoice delete: %w", err)
	}
	defer tx.Rollback() // no-op after a successful Commit

	var invoiceType string
	err = tx.QueryRow(`SELECT type FROM invoices WHERE id = ?`, id).Scan(&invoiceType)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return false, fmt.Errorf("read type of invoice %d: %w", id, err)
	}

	items, err := invoiceItemsFrom(tx, id)
	if err != nil {
		return false, err
	}
	if err := adjustProductStock(tx, items, -invoiceStockSign(invoiceType)); err != nil {
		return false, err
	}

	if _, err := tx.Exec(`DELETE FROM invoice_items WHERE invoice_id = ?`, id); err != nil {
		return false, fmt.Errorf("delete items of invoice %d: %w", id, err)
	}
	result, err := tx.Exec(`DELETE FROM invoices WHERE id = ?`, id)
	if err != nil {
		return false, fmt.Errorf("delete invoice %d: %w", id, err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("delete invoice %d: rows affected: %w", id, err)
	}

	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("commit invoice delete: %w", err)
	}
	return affected > 0, nil
}

// normalizeInvoiceType accepts an empty type as a sale, so older clients and
// rows keep working, and rejects anything else.
func normalizeInvoiceType(value string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "", InvoiceTypeSale:
		return InvoiceTypeSale, nil
	case InvoiceTypePurchase:
		return InvoiceTypePurchase, nil
	default:
		return "", fmt.Errorf("%w: type must be sale or purchase", ErrInvalidInvoice)
	}
}

// invoiceStockSign is the effect of a saved invoice on product stock: sales
// take stock out (-1) and purchases put stock in (+1).
func invoiceStockSign(invoiceType string) float64 {
	if invoiceType == InvoiceTypePurchase {
		return 1
	}
	return -1
}

// validateInvoice trims text, checks limits and normalises the items in place.
func validateInvoice(invoice *Invoice) error {
	invoiceType, err := normalizeInvoiceType(invoice.Type)
	if err != nil {
		return err
	}
	invoice.Type = invoiceType

	invoice.CustomerName = strings.TrimSpace(invoice.CustomerName)
	invoice.CustomerPhone = strings.TrimSpace(invoice.CustomerPhone)

	if utf8.RuneCountInString(invoice.CustomerName) > maxInvoiceText {
		return fmt.Errorf("%w: customer name is too long", ErrInvalidInvoice)
	}
	if utf8.RuneCountInString(invoice.CustomerPhone) > maxInvoiceText {
		return fmt.Errorf("%w: customer phone is too long", ErrInvalidInvoice)
	}
	if len(invoice.Items) == 0 {
		return fmt.Errorf("%w: add at least one item", ErrInvalidInvoice)
	}
	if len(invoice.Items) > maxInvoiceItems {
		return fmt.Errorf("%w: an invoice can have at most %d items", ErrInvalidInvoice, maxInvoiceItems)
	}

	for i := range invoice.Items {
		item := &invoice.Items[i]
		item.ProductName = strings.TrimSpace(item.ProductName)

		if item.ProductName == "" {
			return fmt.Errorf("%w: item %d needs a product name", ErrInvalidInvoice, i+1)
		}
		if utf8.RuneCountInString(item.ProductName) > maxInvoiceText {
			return fmt.Errorf("%w: item %d product name is too long", ErrInvalidInvoice, i+1)
		}
		if math.IsNaN(item.Price) || math.IsInf(item.Price, 0) || item.Price < 0 {
			return fmt.Errorf("%w: item %d price must be zero or more", ErrInvalidInvoice, i+1)
		}
		if math.IsNaN(item.Quantity) || math.IsInf(item.Quantity, 0) || item.Quantity <= 0 {
			return fmt.Errorf("%w: item %d count must be greater than zero", ErrInvalidInvoice, i+1)
		}
	}

	return nil
}

// invoiceTotal rounds each line to cents before summing, matching what the
// screen shows.
func invoiceTotal(items []InvoiceItem) float64 {
	var total float64
	for _, item := range items {
		total += math.Round(item.Price*item.Quantity*100) / 100
	}
	return math.Round(total*100) / 100
}

// rowQueryer is implemented by both *sql.DB and *sql.Tx.
type rowQueryer interface {
	Query(query string, args ...any) (*sql.Rows, error)
}

// invoiceItems reads the items of one invoice in display order.
func (s *Store) invoiceItems(invoiceID int64) ([]InvoiceItem, error) {
	return invoiceItemsFrom(s.db, invoiceID)
}

// invoiceItemsFrom reads the items inside a transaction or from the database.
func invoiceItemsFrom(q rowQueryer, invoiceID int64) ([]InvoiceItem, error) {
	rows, err := q.Query(
		`SELECT product_name, price, quantity
		 FROM invoice_items
		 WHERE invoice_id = ?
		 ORDER BY position, id`,
		invoiceID,
	)
	if err != nil {
		return nil, fmt.Errorf("list items of invoice %d: %w", invoiceID, err)
	}
	defer rows.Close()

	items := make([]InvoiceItem, 0, 8)
	for rows.Next() {
		var item InvoiceItem
		if err := rows.Scan(&item.ProductName, &item.Price, &item.Quantity); err != nil {
			return nil, fmt.Errorf("scan item of invoice %d: %w", invoiceID, err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list items of invoice %d: %w", invoiceID, err)
	}
	return items, nil
}

// adjustProductStock adds sign * quantity to the matching product. Callers
// pass invoiceStockSign when applying an invoice and the opposite sign when
// reversing one. Invoice items keep a product name snapshot, so a product that
// no longer exists is simply skipped.
func adjustProductStock(tx *sql.Tx, items []InvoiceItem, sign float64) error {
	for _, item := range items {
		delta := sign * item.Quantity
		if delta == 0 {
			continue
		}

		if _, err := tx.Exec(
			`UPDATE products
			 SET quantity = COALESCE(quantity, 0) + ?
			 WHERE id = (
				SELECT id FROM products
				WHERE name = ? COLLATE NOCASE
				ORDER BY id
				LIMIT 1
			 )`,
			delta, item.ProductName,
		); err != nil {
			return fmt.Errorf("update stock for %q: %w", item.ProductName, err)
		}
	}
	return nil
}

// attachInvoiceItems loads every item in one query and appends it to the
// matching invoice. One query avoids the N+1 problem and, because the store
// uses a single connection, also avoids opening a second query while the
// header rows are still open.
func (s *Store) attachInvoiceItems(invoices []Invoice) error {
	if len(invoices) == 0 {
		return nil
	}

	rows, err := s.db.Query(
		`SELECT invoice_id, product_name, price, quantity
		 FROM invoice_items
		 ORDER BY invoice_id, position, id`,
	)
	if err != nil {
		return fmt.Errorf("list invoice items: %w", err)
	}
	defer rows.Close()

	index := make(map[int64]int, len(invoices))
	for i := range invoices {
		index[invoices[i].ID] = i
	}

	for rows.Next() {
		var invoiceID int64
		var item InvoiceItem
		if err := rows.Scan(&invoiceID, &item.ProductName, &item.Price, &item.Quantity); err != nil {
			return fmt.Errorf("scan invoice item: %w", err)
		}
		if i, ok := index[invoiceID]; ok {
			invoices[i].Items = append(invoices[i].Items, item)
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("list invoice items: %w", err)
	}
	return nil
}
