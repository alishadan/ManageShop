package database

// Write side of the storage layer: Save, which inserts new records and merges
// records that already have an id, all inside one transaction.

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

// Save inserts records without an id and merges records that have one. It
// accepts one or many records, so the "Save All" and single "Save" buttons use
// the same path.
func (s *Store) Save(entity string, records []Record) ([]Record, error) {
	spec, err := specFor(entity)
	if err != nil {
		return nil, err
	}

	if len(records) == 0 {
		return []Record{}, nil
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	tx, err := s.db.Begin()
	if err != nil {
		return nil, fmt.Errorf("begin save: %w", err)
	}
	defer tx.Rollback() // no-op after a successful Commit

	saved := make([]Record, 0, len(records))
	for _, record := range records {
		stored, err := s.saveOne(tx, spec, record)
		if err != nil {
			return nil, err
		}
		saved = append(saved, stored)
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit save: %w", err)
	}
	return saved, nil
}

// Delete removes one record by id. The boolean reports whether a row existed.
// Invoice items keep a product-name snapshot, so deleting a product leaves
// saved invoices intact.
func (s *Store) Delete(entity string, id int64) (bool, error) {
	spec, err := specFor(entity)
	if err != nil {
		return false, err
	}
	if id <= 0 {
		return false, nil
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	query := "DELETE FROM " + spec.table + " WHERE id = ?"
	result, err := s.db.Exec(query, id)
	if err != nil {
		return false, fmt.Errorf("delete %s %d: %w", spec.table, id, err)
	}
	affected, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("delete %s %d: rows affected: %w", spec.table, id, err)
	}
	return affected > 0, nil
}

// saveOne decides between insert and update, then returns the stored row.
func (s *Store) saveOne(tx *sql.Tx, spec entitySpec, record Record) (Record, error) {
	id, hasID := recordID(record)

	if !hasID {
		newID, err := s.insert(tx, spec, record, 0)
		if err != nil {
			return nil, err
		}
		id = newID
	} else {
		existing, found, err := s.getByID(tx, spec, id)
		if err != nil {
			return nil, err
		}

		if found {
			// Merge: only the fields present in the request are overwritten.
			for _, c := range spec.columns {
				if value, ok := record[c.JSON]; ok {
					existing[c.JSON] = value
				}
			}
			if err := s.update(tx, spec, existing, id); err != nil {
				return nil, err
			}
		} else {
			// Unknown id: keep it, so the frontend keeps a stable reference.
			if _, err := s.insert(tx, spec, record, id); err != nil {
				return nil, err
			}
		}
	}

	stored, found, err := s.getByID(tx, spec, id)
	if err != nil {
		return nil, err
	}
	if !found {
		return nil, fmt.Errorf("record %d disappeared after save", id)
	}
	return stored, nil
}

// insert writes a new row. When id is 0 SQLite assigns one.
func (s *Store) insert(tx *sql.Tx, spec entitySpec, record Record, id int64) (int64, error) {
	columns := make([]string, 0, len(spec.columns)+1)
	placeholders := make([]string, 0, len(spec.columns)+1)
	args := make([]any, 0, len(spec.columns)+1)

	if id > 0 {
		columns = append(columns, "id")
		placeholders = append(placeholders, "?")
		args = append(args, id)
	}

	for _, c := range spec.columns {
		columns = append(columns, c.DB)
		placeholders = append(placeholders, "?")
		args = append(args, toDBValue(c, record[c.JSON]))
	}

	query := fmt.Sprintf(
		"INSERT INTO %s (%s) VALUES (%s)",
		spec.table,
		strings.Join(columns, ", "),
		strings.Join(placeholders, ", "),
	)

	result, err := tx.Exec(query, args...)
	if err != nil {
		return 0, fmt.Errorf("insert %s: %w", spec.table, err)
	}
	if id > 0 {
		return id, nil
	}
	newID, err := result.LastInsertId()
	if err != nil {
		return 0, fmt.Errorf("insert %s: last insert id: %w", spec.table, err)
	}
	return newID, nil
}

// update overwrites every column of one row.
func (s *Store) update(tx *sql.Tx, spec entitySpec, record Record, id int64) error {
	assignments := make([]string, 0, len(spec.columns))
	args := make([]any, 0, len(spec.columns)+1)

	for _, c := range spec.columns {
		assignments = append(assignments, c.DB+" = ?")
		args = append(args, toDBValue(c, record[c.JSON]))
	}
	args = append(args, id)

	query := fmt.Sprintf(
		"UPDATE %s SET %s WHERE id = ?",
		spec.table,
		strings.Join(assignments, ", "),
	)

	if _, err := tx.Exec(query, args...); err != nil {
		return fmt.Errorf("update %s: %w", spec.table, err)
	}
	return nil
}

// getByID reads one row inside the current transaction.
func (s *Store) getByID(tx *sql.Tx, spec entitySpec, id int64) (Record, bool, error) {
	query := "SELECT id, " + dbColumnList(spec) + " FROM " + spec.table + " WHERE id = ?"

	record, err := scanRow(tx.QueryRow(query, id), spec)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, fmt.Errorf("read %s %d: %w", spec.table, id, err)
	}
	return record, true, nil
}
