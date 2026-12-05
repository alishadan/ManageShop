package server

// Request and response helpers shared by the API handlers.

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"

	"editmanageshop/internal/database"
)

const maxBodyBytes = 1 << 20 // 1 MiB

// errBodyTooLarge lets the handler answer 413 instead of a generic 400.
var errBodyTooLarge = errors.New("request body is too large")

// decodeRecords accepts either a single JSON object or an array of them.
func decodeRecords(w http.ResponseWriter, r *http.Request) ([]database.Record, error) {
	body, err := readBody(w, r)
	if err != nil {
		return nil, err
	}

	if body[0] == '[' {
		var records []database.Record
		if err := json.Unmarshal(body, &records); err != nil {
			return nil, errors.New("invalid JSON array")
		}
		if len(records) == 0 {
			return nil, errors.New("no records to save")
		}
		for _, record := range records {
			if len(record) == 0 {
				return nil, errors.New("records must not be empty")
			}
		}
		return records, nil
	}

	var record database.Record
	if err := json.Unmarshal(body, &record); err != nil {
		return nil, errors.New("invalid JSON object")
	}
	if len(record) == 0 {
		return nil, errors.New("record must not be empty")
	}
	return []database.Record{record}, nil
}

// decodeInvoice reads one invoice object. Arrays are rejected because an
// invoice is a document with nested line items.
func decodeInvoice(w http.ResponseWriter, r *http.Request) (database.Invoice, error) {
	body, err := readBody(w, r)
	if err != nil {
		return database.Invoice{}, err
	}

	var invoice *database.Invoice
	if err := json.Unmarshal(body, &invoice); err != nil {
		return database.Invoice{}, errors.New("invalid JSON object")
	}
	if invoice == nil {
		return database.Invoice{}, errors.New("invoice must not be null")
	}
	return *invoice, nil
}

// readBody reads a small JSON request body and reports an oversized body as
// errBodyTooLarge so the handler can answer 413.
func readBody(w http.ResponseWriter, r *http.Request) ([]byte, error) {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)

	body, err := io.ReadAll(r.Body)
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return nil, errBodyTooLarge
		}
		return nil, errors.New("could not read request body")
	}

	body = bytes.TrimSpace(body)
	if len(body) == 0 {
		return nil, errors.New("request body is empty")
	}
	return body, nil
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	// Marshal first so a bad payload cannot produce a half-written response.
	data, err := json.Marshal(payload)
	if err != nil {
		log.Printf("encode response: %v", err)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte("{\"error\":\"internal error\"}\n"))
		return
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if _, err := w.Write(append(data, '\n')); err != nil {
		log.Printf("write response: %v", err)
	}
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func writeStoreError(w http.ResponseWriter, err error) {
	if errors.Is(err, database.ErrUnknownEntity) {
		writeError(w, http.StatusNotFound, "unknown entity (expected product, customer or supplier)")
		return
	}
	log.Printf("database error: %v", err)
	writeError(w, http.StatusInternalServerError, "database error")
}
