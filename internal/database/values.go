package database

// Value conversion between JSON (what the browser sends) and SQLite.

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
)

// toDBValue converts a JSON value into something SQLite stores cleanly.
func toDBValue(c column, value any) any {
	if value == nil {
		return c.Default
	}

	if c.Numeric {
		switch v := value.(type) {
		case float64:
			return v
		case float32:
			return float64(v)
		case int:
			return int64(v)
		case int64:
			return v
		case json.Number:
			if f, err := v.Float64(); err == nil {
				return f
			}
			return c.Default
		case string:
			text := strings.TrimSpace(v)
			if text == "" {
				return c.Default
			}
			if f, err := strconv.ParseFloat(text, 64); err == nil {
				return f
			}
			return c.Default
		default:
			return c.Default
		}
	}

	switch v := value.(type) {
	case string:
		return v
	case float64:
		return strconv.FormatFloat(v, 'f', -1, 64)
	case int64:
		return strconv.FormatInt(v, 10)
	case int:
		return strconv.Itoa(v)
	case bool:
		return strconv.FormatBool(v)
	default:
		return fmt.Sprint(v)
	}
}

// recordID reads the optional id field. Zero, negative or missing means "new
// record".
func recordID(record Record) (int64, bool) {
	raw, ok := record["id"]
	if !ok || raw == nil {
		return 0, false
	}

	switch v := raw.(type) {
	case float64:
		if v <= 0 {
			return 0, false
		}
		return int64(v), true
	case int64:
		if v <= 0 {
			return 0, false
		}
		return v, true
	case int:
		if v <= 0 {
			return 0, false
		}
		return int64(v), true
	case string:
		id, err := strconv.ParseInt(strings.TrimSpace(v), 10, 64)
		if err != nil || id <= 0 {
			return 0, false
		}
		return id, true
	default:
		return 0, false
	}
}
