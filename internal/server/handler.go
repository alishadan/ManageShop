package server

// JSON API handler.
//
//	GET    /api/health          -> {"status":"ok"}
//	GET    /api/{entity}        -> [record, ...]
//	GET    /api/{entity}?q=term -> [record, ...] filtered by term
//	POST   /api/{entity}        -> {"success":true,"saved":[...]}
//	DELETE /api/{entity}/{id}   -> {"success":true}
//
// entity is product, customer or supplier.

import (
	"errors"
	"net/http"
	"strconv"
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

	if r.Method == http.MethodDelete {
		h.handleDelete(w, path)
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

// handleDelete removes one product, customer or supplier. The id is part of
// the path, matching DELETE /api/invoice/{id}.
func (h *apiHandler) handleDelete(w http.ResponseWriter, path string) {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if len(parts) != 2 {
		w.Header().Set("Allow", "GET, POST, PUT, OPTIONS")
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	id, err := strconv.ParseInt(parts[1], 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusNotFound, "record not found")
		return
	}

	deleted, err := h.store.Delete(parts[0], id)
	if err != nil {
		writeStoreError(w, err)
		return
	}
	if !deleted {
		writeError(w, http.StatusNotFound, "record not found")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}
