package database

// Table descriptions for the SQLite database.
//
// Everything the rest of the code knows about tables comes from here: column
// names, their JSON counterpart, whether they hold numbers, and whether they
// take part in searches. Because table and column names are never taken from
// the request, this file is also the SQL injection boundary.

import (
	"errors"
	"fmt"
	"strings"
)

// ErrUnknownEntity is returned when an entity name is not product, customer or
// supplier.
var ErrUnknownEntity = errors.New("unknown entity")

// column maps a database column to the JSON field used by the frontend.
type column struct {
	DB      string // SQL column name
	JSON    string // key in the JSON objects sent to/from the browser
	Numeric bool   // stored as REAL instead of TEXT
	Search  bool   // included in search queries
	Default any    // stored when the request has no value
}

// entitySpec describes how one entity is stored.
type entitySpec struct {
	table   string
	columns []column
}

var humanColumns = []column{
	{DB: "name", JSON: "name", Search: true},
	{DB: "phone", JSON: "phone", Search: true},
}

// entities is the single source of truth for the schema. Only names listed
// here are accepted, so table names can never come from user input.
var entities = map[string]entitySpec{
	"product": {
		table: "products",
		columns: []column{
			{DB: "name", JSON: "name", Search: true},
			{DB: "code", JSON: "code", Search: true},
			{DB: "buy_price", JSON: "buyPrice", Numeric: true},
			{DB: "sell_price", JSON: "sellPrice", Numeric: true},
			{DB: "quantity", JSON: "quantity", Numeric: true, Default: float64(0)},
			{DB: "supplier", JSON: "supplier", Search: true},
			{DB: "dollar_price", JSON: "dollarPrice", Numeric: true},
			{DB: "expiry", JSON: "expiry"},
			{DB: "produced", JSON: "produced"},
		},
	},
	"customer": {table: "customers", columns: humanColumns},
	"supplier": {table: "suppliers", columns: humanColumns},
}

// entityOrder keeps migration and seeding deterministic.
var entityOrder = []string{"product", "customer", "supplier"}

// specFor returns the description of one entity, or ErrUnknownEntity.
func specFor(entity string) (entitySpec, error) {
	spec, ok := entities[strings.ToLower(strings.TrimSpace(entity))]
	if !ok {
		return entitySpec{}, ErrUnknownEntity
	}
	return spec, nil
}

// migrate creates any missing tables.
func (s *Store) migrate() error {
	for _, entity := range entityOrder {
		spec := entities[entity]

		var ddl strings.Builder
		fmt.Fprintf(&ddl, "CREATE TABLE IF NOT EXISTS %s (\n  id INTEGER PRIMARY KEY AUTOINCREMENT", spec.table)
		for _, c := range spec.columns {
			columnType := "TEXT"
			if c.Numeric {
				columnType = "REAL"
			}
			fmt.Fprintf(&ddl, ",\n  %s %s", c.DB, columnType)
		}
		ddl.WriteString("\n)")

		if _, err := s.db.Exec(ddl.String()); err != nil {
			return fmt.Errorf("create table %s: %w", spec.table, err)
		}
	}

	// CREATE TABLE IF NOT EXISTS does not add columns to an existing table.
	// shop.db from an older version has no quantity column, so add it in place
	// without touching the rows.
	if err := s.ensureColumn("products", "quantity", "REAL NOT NULL DEFAULT 0"); err != nil {
		return err
	}

	return s.migrateInvoices()
}

// ensureColumn adds one column to an existing table when it is missing.
// table, name and definition are compile-time constants, never request data.
func (s *Store) ensureColumn(table, name, definition string) error {
	exists, err := s.hasColumn(table, name)
	if err != nil {
		return err
	}
	if exists {
		return nil
	}

	if _, err := s.db.Exec("ALTER TABLE " + table + " ADD COLUMN " + name + " " + definition); err != nil {
		return fmt.Errorf("add %s.%s: %w", table, name, err)
	}
	return nil
}

// hasColumn reports whether a table already has a column.
func (s *Store) hasColumn(table, name string) (bool, error) {
	rows, err := s.db.Query("PRAGMA table_info(" + table + ")")
	if err != nil {
		return false, fmt.Errorf("inspect %s: %w", table, err)
	}
	defer rows.Close()

	for rows.Next() {
		var (
			cid          int
			columnName   string
			columnType   string
			notNull      int
			defaultValue any
			primaryKey   int
		)
		if err := rows.Scan(&cid, &columnName, &columnType, &notNull, &defaultValue, &primaryKey); err != nil {
			return false, fmt.Errorf("inspect %s: %w", table, err)
		}
		if columnName == name {
			return true, nil
		}
	}
	if err := rows.Err(); err != nil {
		return false, fmt.Errorf("inspect %s: %w", table, err)
	}
	return false, nil
}
