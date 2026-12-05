package database

// SQLite storage layer for EditManageShop.
//
// The frontend (app/js/api.js) talks to the HTTP server, which stores every
// record in a single SQLite file. Three tables mirror the three entities used
// by the app:
//
//	products   id, name, code, buy_price, sell_price, quantity, supplier,
//	           dollar_price, expiry, produced
//	customers  id, name, phone
//	suppliers  id, name, phone
//
// Records travel between Go and JavaScript as JSON objects with camelCase keys
// (buyPrice, sellPrice, ...), which is what the screens expect.
//
// The package is split across these files:
//
//	database.go  connection lifecycle: Store, Open, Close
//	schema.go    table descriptions: columns, entities, migrate
//	seed.go      sample data inserted into empty tables
//	read.go      List and Search plus row scanning
//	write.go     Save, insert, update
//	values.go    JSON value to SQL value conversion, id parsing
//	invoice.go   invoice and invoice_items tables, save/list/delete

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"sync"

	_ "modernc.org/sqlite" // pure-Go SQLite driver, no C compiler required
)

// Record is one row as the frontend sees it: JSON key -> value.
type Record map[string]any

// Store owns the SQLite connection.
type Store struct {
	db *sql.DB
	// mu serialises writes. SQLite allows one writer at a time and this keeps
	// concurrent "Save All" clicks from colliding.
	mu sync.Mutex
}

// Open opens (or creates) the database file, creates the tables and seeds
// sample data the first time.
func Open(path string) (*Store, error) {
	path = strings.TrimSpace(path)
	if path == "" {
		return nil, errors.New("database path is empty")
	}

	// A plain file name is the most portable form: the driver strips the
	// query before opening, so Windows paths keep their backslashes.
	dsn := path +
		"?_pragma=busy_timeout(5000)" +
		"&_pragma=journal_mode(WAL)" +
		"&_pragma=foreign_keys(1)"

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}

	// A single connection avoids "database is locked" errors on SQLite.
	db.SetMaxOpenConns(1)

	if err := db.Ping(); err != nil {
		db.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}

	store := &Store{db: db}

	if err := store.migrate(); err != nil {
		db.Close()
		return nil, err
	}
	if err := store.seed(); err != nil {
		db.Close()
		return nil, err
	}

	return store, nil
}

// Close releases the database file.
func (s *Store) Close() error {
	return s.db.Close()
}
