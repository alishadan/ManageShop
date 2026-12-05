package server

// JSON API handler.
//
//	GET  /api/health          -> {"status":"ok"}
//	GET  /api/{entity}        -> [record, ...]
//	GET  /api/{entity}?q=term -> [record, ...] filtered by term
//	POST /api/{entity}        -> {"success":true,"saved":[...]}
//	                             body: one record or an array of records
//
// entity is product, customer or supplier.

import (
	"errors"
	"net/http"
	"strings"

	"editmanageshop/internal/database"
)

type apiHandler struct {
	store *database.Store
}

func (h *apiHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	path := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api"), "/")

	if path == "" || path == "health" {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", "GET, OPTIONS")
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"status": "ok"})
		return
	}

	entity := strings.ToLower(path)

	if entity == "invoice" || strings.HasPrefix(entity, "invoice/") {
		h.handleInvoices(w, r, entity)
		return
	}

	switch r.Method {
	case http.MethodGet:
		h.handleRead(w, r, entity)
	case http.MethodPost, http.MethodPut:
		h.handleSave(w, r, entity)
	default:
		w.Header().Set("Allow", "GET, POST, PUT, OPTIONS")
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (h *apiHandler) handleRead(w http.ResponseWriter, r *http.Request, entity string) {
	term := r.URL.Query().Get("q")

	var (
		records []database.Record
		err     error
	)
	if term == "" {
		records, err = h.store.List(entity)
	} else {
		records, err = h.store.Search(entity, term)
	}
	if err != nil {
		writeStoreError(w, err)
		return
	}
	if records == nil {
		records = []database.Record{}
	}
	writeJSON(w, http.StatusOK, records)
}

func (h *apiHandler) handleSave(w http.ResponseWriter, r *http.Request, entity string) {
	records, err := decodeRecords(w, r)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, errBodyTooLarge) {
			status = http.StatusRequestEntityTooLarge
		}
		writeError(w, status, err.Error())
		return
	}

	saved, err := h.store.Save(entity, records)
	if err != nil {
		writeStoreError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"saved":   saved,
	})
}
