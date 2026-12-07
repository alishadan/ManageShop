package database

import (
	"database/sql"
	"errors"
	"path/filepath"
	"testing"
)

// openTestStore opens a throw-away database and closes it when the test ends.
func openTestStore(t *testing.T) *Store {
	t.Helper()

	store, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() {
		if err := store.Close(); err != nil {
			t.Errorf("Close: %v", err)
		}
	})
	return store
}

func countRecords(t *testing.T, store *Store, entity string) int {
	t.Helper()

	records, err := store.List(entity)
	if err != nil {
		t.Fatalf("List(%q): %v", entity, err)
	}
	return len(records)
}

func TestOpenSeedsSampleData(t *testing.T) {
	store := openTestStore(t)

	for _, entity := range entityOrder {
		if got := countRecords(t, store, entity); got != 3 {
			t.Errorf("%s: got %d records, want 3", entity, got)
		}
	}
}

func TestOpenRejectsEmptyPath(t *testing.T) {
	if _, err := Open("   "); err == nil {
		t.Fatal("Open with an empty path: expected an error")
	}
}

func TestSaveInsertsAndMerges(t *testing.T) {
	store := openTestStore(t)

	saved, err := store.Save("customer", []Record{
		{"name": "Test Customer", "phone": "09120000000"},
	})
	if err != nil {
		t.Fatalf("Save insert: %v", err)
	}
	if len(saved) != 1 {
		t.Fatalf("Save insert: got %d records, want 1", len(saved))
	}

	id, ok := saved[0]["id"].(int64)
	if !ok || id <= 0 {
		t.Fatalf("Save insert: got id %#v, want a positive int64", saved[0]["id"])
	}
	if saved[0]["name"] != "Test Customer" {
		t.Errorf("Save insert: name = %#v", saved[0]["name"])
	}

	// A partial record must keep the fields it does not mention.
	updated, err := store.Save("customer", []Record{
		{"id": id, "phone": "09350000000"},
	})
	if err != nil {
		t.Fatalf("Save update: %v", err)
	}
	if updated[0]["name"] != "Test Customer" {
		t.Errorf("Save update lost name: %#v", updated[0]["name"])
	}
	if updated[0]["phone"] != "09350000000" {
		t.Errorf("Save update phone = %#v", updated[0]["phone"])
	}
	if got := countRecords(t, store, "customer"); got != 4 {
		t.Errorf("customer count after insert: got %d, want 4", got)
	}
}

func TestSaveMany(t *testing.T) {
	store := openTestStore(t)

	saved, err := store.Save("supplier", []Record{
		{"name": "First"},
		{"name": "Second"},
	})
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	if len(saved) != 2 {
		t.Fatalf("Save: got %d records, want 2", len(saved))
	}
	if saved[0]["id"] == saved[1]["id"] {
		t.Errorf("Save: both records got id %#v", saved[0]["id"])
	}
}

func TestDelete(t *testing.T) {
	store := openTestStore(t)

	saved, err := store.Save("customer", []Record{{"name": "To Delete"}})
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	id, ok := saved[0]["id"].(int64)
	if !ok || id <= 0 {
		t.Fatalf("Save: got id %#v, want a positive int64", saved[0]["id"])
	}

	deleted, err := store.Delete("customer", id)
	if err != nil {
		t.Fatalf("Delete: %v", err)
	}
	if !deleted {
		t.Fatal("Delete: reported nothing deleted")
	}
	if got := countRecords(t, store, "customer"); got != 3 {
		t.Errorf("customer count after delete: got %d, want 3", got)
	}

	deleted, err = store.Delete("customer", id)
	if err != nil {
		t.Fatalf("second Delete: %v", err)
	}
	if deleted {
		t.Error("second Delete: reported a delete for a missing record")
	}

	if _, err := store.Delete("invoice", id); !errors.Is(err, ErrUnknownEntity) {
		t.Errorf("Delete unknown entity: got %v, want ErrUnknownEntity", err)
	}
}

func TestSearch(t *testing.T) {
	store := openTestStore(t)

	tests := []struct {
		entity string
		term   string
		want   int
	}{
		{entity: "product", term: "apple", want: 2},
		{entity: "product", term: "Apple", want: 2},
		{entity: "product", term: "", want: 3},
		{entity: "product", term: "100%", want: 0},
		{entity: "customer", term: "0912", want: 1},
		{entity: "supplier", term: "samsung", want: 1},
	}

	for _, test := range tests {
		records, err := store.Search(test.entity, test.term)
		if err != nil {
			t.Fatalf("Search(%q, %q): %v", test.entity, test.term, err)
		}
		if len(records) != test.want {
			t.Errorf("Search(%q, %q): got %d records, want %d",
				test.entity, test.term, len(records), test.want)
		}
	}
}

func TestUnknownEntity(t *testing.T) {
	store := openTestStore(t)

	if _, err := store.List("invoice"); !errors.Is(err, ErrUnknownEntity) {
		t.Errorf("List: got %v, want ErrUnknownEntity", err)
	}
	if _, err := store.Search("invoice", "x"); !errors.Is(err, ErrUnknownEntity) {
		t.Errorf("Search: got %v, want ErrUnknownEntity", err)
	}
	if _, err := store.Save("invoice", []Record{{"name": "x"}}); !errors.Is(err, ErrUnknownEntity) {
		t.Errorf("Save: got %v, want ErrUnknownEntity", err)
	}
}

func TestOpenAddsQuantityToOldProductTable(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.db")

	raw, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatalf("sql.Open: %v", err)
	}
	_, err = raw.Exec(`CREATE TABLE products (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT,
		code TEXT,
		buy_price REAL,
		sell_price REAL,
		supplier TEXT,
		dollar_price REAL,
		expiry TEXT,
		produced TEXT
	)`)
	if err != nil {
		t.Fatalf("create old products table: %v", err)
	}
	if _, err := raw.Exec(`INSERT INTO products (name, code) VALUES ('Legacy', 'L1')`); err != nil {
		t.Fatalf("insert old product: %v", err)
	}
	if err := raw.Close(); err != nil {
		t.Fatalf("close old database: %v", err)
	}

	store, err := Open(path)
	if err != nil {
		t.Fatalf("Open old database: %v", err)
	}
	defer store.Close()

	records, err := store.List("product")
	if err != nil {
		t.Fatalf("List(product): %v", err)
	}
	if len(records) != 1 {
		t.Fatalf("got %d products, want 1", len(records))
	}
	if records[0]["name"] != "Legacy" {
		t.Errorf("name = %#v, want Legacy", records[0]["name"])
	}
	if quantity, ok := records[0]["quantity"].(float64); !ok || quantity != 0 {
		t.Errorf("quantity = %#v, want 0", records[0]["quantity"])
	}
}

func TestOpenAddsTypeToOldInvoiceTable(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old-invoices.db")

	raw, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatalf("sql.Open: %v", err)
	}
	statements := []string{
		`CREATE TABLE invoices (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			customer_name TEXT NOT NULL DEFAULT '',
			customer_phone TEXT NOT NULL DEFAULT '',
			total REAL NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL
		)`,
		`CREATE TABLE invoice_items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			invoice_id INTEGER NOT NULL,
			position INTEGER NOT NULL,
			product_name TEXT NOT NULL DEFAULT '',
			price REAL NOT NULL DEFAULT 0,
			quantity REAL NOT NULL DEFAULT 0
		)`,
		`INSERT INTO invoices (customer_name, total, created_at)
		 VALUES ('Legacy', 12.5, '2024-01-02T03:04:05Z')`,
		`INSERT INTO invoice_items (invoice_id, position, product_name, price, quantity)
		 VALUES (1, 0, 'Legacy item', 12.5, 1)`,
	}
	for _, statement := range statements {
		if _, err := raw.Exec(statement); err != nil {
			t.Fatalf("prepare old invoice database: %v", err)
		}
	}
	if err := raw.Close(); err != nil {
		t.Fatalf("close old database: %v", err)
	}

	store, err := Open(path)
	if err != nil {
		t.Fatalf("Open old database: %v", err)
	}
	defer store.Close()

	invoices, err := store.ListInvoices()
	if err != nil {
		t.Fatalf("ListInvoices: %v", err)
	}
	if len(invoices) != 1 {
		t.Fatalf("got %d invoices, want 1", len(invoices))
	}
	if invoices[0].Type != InvoiceTypeSale {
		t.Errorf("type = %q, want %q", invoices[0].Type, InvoiceTypeSale)
	}
	if len(invoices[0].Items) != 1 {
		t.Errorf("got %d items, want 1", len(invoices[0].Items))
	}
}

func TestPersistenceAcrossReopen(t *testing.T) {
	path := filepath.Join(t.TempDir(), "persist.db")

	first, err := Open(path)
	if err != nil {
		t.Fatalf("first Open: %v", err)
	}
	saved, err := first.Save("customer", []Record{{"name": "Persisted"}})
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	id := saved[0]["id"]
	if err := first.Close(); err != nil {
		t.Fatalf("first Close: %v", err)
	}

	second, err := Open(path)
	if err != nil {
		t.Fatalf("second Open: %v", err)
	}
	defer second.Close()

	records, err := second.List("customer")
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if len(records) != 4 {
		t.Fatalf("after reopen: got %d records, want 4 (3 seeded + 1 saved)", len(records))
	}

	found := false
	for _, record := range records {
		if record["id"] == id {
			found = true
		}
	}
	if !found {
		t.Errorf("saved record %v not found after reopen", id)
	}
}

func TestSchemaIsConsistent(t *testing.T) {
	seen := make(map[string]bool, len(entityOrder))

	for _, entity := range entityOrder {
		if seen[entity] {
			t.Errorf("entity %q appears twice in entityOrder", entity)
		}
		seen[entity] = true

		spec, ok := entities[entity]
		if !ok {
			t.Errorf("entity %q is in entityOrder but not in entities", entity)
			continue
		}
		if spec.table == "" {
			t.Errorf("entity %q has an empty table name", entity)
		}
		if len(spec.columns) == 0 {
			t.Errorf("entity %q has no columns", entity)
		}

		dbNames := make(map[string]bool, len(spec.columns))
		jsonNames := make(map[string]bool, len(spec.columns))
		for _, c := range spec.columns {
			if c.DB == "" || c.JSON == "" {
				t.Errorf("entity %q has a column with an empty name: %#v", entity, c)
			}
			if c.DB == "id" {
				t.Errorf("entity %q defines the id column explicitly", entity)
			}
			if dbNames[c.DB] {
				t.Errorf("entity %q repeats column %q", entity, c.DB)
			}
			if jsonNames[c.JSON] {
				t.Errorf("entity %q repeats JSON key %q", entity, c.JSON)
			}
			dbNames[c.DB] = true
			jsonNames[c.JSON] = true
		}
	}

	for entity := range entities {
		if !seen[entity] {
			t.Errorf("entity %q is in entities but missing from entityOrder", entity)
		}
	}
}

func TestToDBValue(t *testing.T) {
	numeric := column{DB: "price", JSON: "price", Numeric: true}
	defaulted := column{DB: "quantity", JSON: "quantity", Numeric: true, Default: float64(0)}
	text := column{DB: "name", JSON: "name"}

	tests := []struct {
		name  string
		col   column
		value any
		want  any
	}{
		{"nil", numeric, nil, nil},
		{"nil with default", defaulted, nil, float64(0)},
		{"float", numeric, float64(1200), float64(1200)},
		{"numeric string", numeric, " 12.5 ", 12.5},
		{"empty numeric string", numeric, "", nil},
		{"empty string with default", defaulted, " ", float64(0)},
		{"invalid numeric string", numeric, "abc", nil},
		{"invalid string with default", defaulted, "abc", float64(0)},
		{"text number", text, float64(1200), "1200"},
		{"text integer", text, int64(7), "7"},
		{"text bool", text, true, "true"},
	}

	for _, test := range tests {
		if got := toDBValue(test.col, test.value); got != test.want {
			t.Errorf("%s: toDBValue(%#v) = %#v, want %#v",
				test.name, test.value, got, test.want)
		}
	}
}

func TestRecordID(t *testing.T) {
	tests := []struct {
		name   string
		record Record
		wantID int64
		wantOK bool
	}{
		{"missing", Record{}, 0, false},
		{"nil", Record{"id": nil}, 0, false},
		{"zero", Record{"id": float64(0)}, 0, false},
		{"negative", Record{"id": int64(-1)}, 0, false},
		{"float", Record{"id": float64(5)}, 5, true},
		{"int", Record{"id": int64(6)}, 6, true},
		{"string", Record{"id": "7"}, 7, true},
		{"bad string", Record{"id": "x"}, 0, false},
	}

	for _, test := range tests {
		id, ok := recordID(test.record)
		if id != test.wantID || ok != test.wantOK {
			t.Errorf("%s: recordID = (%d, %v), want (%d, %v)",
				test.name, id, ok, test.wantID, test.wantOK)
		}
	}
}

func TestLikePatternEscapesWildcards(t *testing.T) {
	if got, want := likePattern(`100%_a\b`), `%100\%\_a\\b%`; got != want {
		t.Errorf("likePattern = %q, want %q", got, want)
	}
}
