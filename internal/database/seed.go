package database

// Sample data for a fresh database.
//
// seed() inserts these rows only when a table is empty, so restarting the
// server keeps whatever the user has saved.

import "fmt"

// seed inserts the sample records from the original mock backend, but only
// into empty tables, so restarts keep whatever the user saved.
func (s *Store) seed() error {
	for _, entity := range entityOrder {
		if err := s.seedEntity(entity); err != nil {
			return err
		}
	}
	return nil
}

// seedEntity fills one empty table inside a single transaction.
func (s *Store) seedEntity(entity string) error {
	spec := entities[entity]

	var count int
	if err := s.db.QueryRow("SELECT COUNT(*) FROM " + spec.table).Scan(&count); err != nil {
		return fmt.Errorf("count %s: %w", spec.table, err)
	}
	if count > 0 {
		return nil
	}

	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("seed %s: %w", spec.table, err)
	}
	defer tx.Rollback() // no-op after a successful Commit

	for _, record := range seedData[entity] {
		id, _ := recordID(record)
		if _, err := s.insert(tx, spec, record, id); err != nil {
			return fmt.Errorf("seed %s: %w", spec.table, err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("seed %s: %w", spec.table, err)
	}
	return nil
}

// seedData is the same sample data the in-memory mock used.
var seedData = map[string][]Record{
	"product": {
		{
			"id": int64(1), "name": "iPhone 15", "code": "IP15",
			"buyPrice": 1000.0, "sellPrice": 1200.0, "quantity": 10.0, "supplier": "Apple",
			"dollarPrice": 50.0, "expiry": "2026-01-01", "produced": "2023-09-01",
		},
		{
			"id": int64(2), "name": "Samsung S24", "code": "SS24",
			"buyPrice": 900.0, "sellPrice": 1100.0, "quantity": 8.0, "supplier": "Samsung",
			"dollarPrice": 48.0, "expiry": "2025-12-01", "produced": "2023-10-01",
		},
		{
			"id": int64(3), "name": "MacBook Pro", "code": "MBP",
			"buyPrice": 2000.0, "sellPrice": 2500.0, "quantity": 5.0, "supplier": "Apple",
			"dollarPrice": 52.0, "expiry": "2027-05-01", "produced": "2023-11-01",
		},
	},
	"customer": {
		{"id": int64(101), "name": "John Doe", "phone": "09121234567"},
		{"id": int64(102), "name": "Sarah Smith", "phone": "09357654321"},
		{"id": int64(103), "name": "Ali Rezai", "phone": "09198887766"},
	},
	"supplier": {
		{"id": int64(201), "name": "Apple", "phone": "02112345678"},
		{"id": int64(202), "name": "Samsung", "phone": "02187654321"},
		{"id": int64(203), "name": "Lenovo", "phone": "02155667788"},
	},
}
