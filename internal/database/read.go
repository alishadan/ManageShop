package database

// Read side of the storage layer: List and Search, plus the helpers that turn
// SQL rows into Records.

import (
	"database/sql"
	"fmt"
	"strings"
)

// List returns every record of one entity ordered by id.
func (s *Store) List(entity string) ([]Record, error) {
	spec, err := specFor(entity)
	if err != nil {
		return nil, err
	}

	query := "SELECT id, " + dbColumnList(spec) + " FROM " + spec.table + " ORDER BY id"
	rows, err := s.db.Query(query)
	if err != nil {
		return nil, fmt.Errorf("list %s: %w", spec.table, err)
	}
	return scanRows(rows, spec)
}

// Search returns the records whose searchable text contains term
// (case-insensitive). An empty term returns every record, matching the old
// mock backend.
func (s *Store) Search(entity, term string) ([]Record, error) {
	spec, err := specFor(entity)
	if err != nil {
		return nil, err
	}

	term = strings.TrimSpace(term)
	if term == "" {
		return s.List(entity)
	}

	searchable := make([]column, 0, len(spec.columns))
	for _, c := range spec.columns {
		if c.Search {
			searchable = append(searchable, c)
		}
	}

	conditions := make([]string, 0, len(searchable))
	args := make([]any, 0, len(searchable))
	for _, c := range searchable {
		conditions = append(conditions, "COALESCE("+c.DB+", '') LIKE ? ESCAPE '\\'")
		args = append(args, likePattern(term))
	}

	query := "SELECT id, " + dbColumnList(spec) +
		" FROM " + spec.table +
		" WHERE " + strings.Join(conditions, " OR ") +
		" ORDER BY id"

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, fmt.Errorf("search %s: %w", spec.table, err)
	}
	return scanRows(rows, spec)
}

// dbColumnList returns "name, code, ..." in schema order.
func dbColumnList(spec entitySpec) string {
	names := make([]string, 0, len(spec.columns))
	for _, c := range spec.columns {
		names = append(names, c.DB)
	}
	return strings.Join(names, ", ")
}

func scanRows(rows *sql.Rows, spec entitySpec) ([]Record, error) {
	defer rows.Close()

	records := make([]Record, 0, 16)
	for rows.Next() {
		record, err := scanRow(rows, spec)
		if err != nil {
			return nil, fmt.Errorf("scan %s: %w", spec.table, err)
		}
		records = append(records, record)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("scan %s: %w", spec.table, err)
	}
	return records, nil
}

// rowScanner is implemented by both *sql.Row and *sql.Rows.
type rowScanner interface {
	Scan(dest ...any) error
}

// scanRow reads one row: the id first, then the columns in schema order.
func scanRow(scanner rowScanner, spec entitySpec) (Record, error) {
	var id int64

	// One pointer per column; scanning into *any keeps NULLs as nil.
	values := make([]any, len(spec.columns))
	dest := make([]any, 0, len(spec.columns)+1)
	dest = append(dest, &id)
	for i := range values {
		dest = append(dest, &values[i])
	}

	if err := scanner.Scan(dest...); err != nil {
		return nil, err
	}

	record := make(Record, len(spec.columns)+1)
	record["id"] = id
	for i, c := range spec.columns {
		record[c.JSON] = values[i]
	}
	return record, nil
}

// likePattern wraps term in wildcards and escapes the characters LIKE treats
// as wildcards, so searching for "100%" does not match everything.
func likePattern(term string) string {
	replacer := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return "%" + replacer.Replace(term) + "%"
}
