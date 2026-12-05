package server

// Invoice endpoints.
//
//	GET    /api/invoice       -> [invoice, ...]
//	GET    /api/invoice/{id}  -> invoice
//	POST   /api/invoice       -> {"success":true,"invoice":{...}}
//	PUT    /api/invoice/{id}  -> {"success":true,"invoice":{...}}
//	DELETE /api/invoice/{id}  -> {"success":true}
//
// An invoice is a document: a header plus nested line items. That is why it
// has its own handler instead of using the flat entity API.

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	"editmanageshop/internal/database"
)

func (h *apiHandler) handleInvoices(w http.ResponseWriter, r *http.Request, path string) {
	parts := strings.Split(strings.Trim(path, "/"), "/")

	var id int64
	switch {
	case len(parts) == 1:
		// /api/invoice
	case len(parts) == 2:
		parsed, err := strconv.ParseInt(parts[1], 10, 64)
		if err != nil || parsed <= 0 {
			writeError(w, http.StatusNotFound, "invoice not found")
			return
		}
		id = parsed
	default:
		writeError(w, http.StatusNotFound, "invoice not found")
		return
	}

	switch r.Method {
	case http.MethodGet:
		if id == 0 {
			h.listInvoices(w)
			return
		}
		h.getInvoice(w, id)
	case http.MethodPost, http.MethodPut:
		h.saveInvoice(w, r, id)
	case http.MethodDelete:
		if id == 0 {
			w.Header().Set("Allow", "GET, POST, OPTIONS")
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		h.deleteInvoice(w, id)
	default:
		w.Header().Set("Allow", "GET, POST, PUT, DELETE, OPTIONS")
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (h *apiHandler) listInvoices(w http.ResponseWriter) {
	invoices, err := h.store.ListInvoices()
	if err != nil {
		writeInvoiceError(w, err)
		return
	}
	if invoices == nil {
		invoices = []database.Invoice{}
	}
	writeJSON(w, http.StatusOK, invoices)
}

func (h *apiHandler) getInvoice(w http.ResponseWriter, id int64) {
	invoice, found, err := h.store.GetInvoice(id)
	if err != nil {
		writeInvoiceError(w, err)
		return
	}
	if !found {
		writeError(w, http.StatusNotFound, "invoice not found")
		return
	}
	writeJSON(w, http.StatusOK, invoice)
}

func (h *apiHandler) saveInvoice(w http.ResponseWriter, r *http.Request, pathID int64) {
	invoice, err := decodeInvoice(w, r)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, errBodyTooLarge) {
			status = http.StatusRequestEntityTooLarge
		}
		writeError(w, status, err.Error())
		return
	}

	if pathID > 0 {
		if invoice.ID != 0 && invoice.ID != pathID {
			writeError(w, http.StatusBadRequest, "invoice id in the body does not match the URL")
			return
		}
		invoice.ID = pathID
	}

	saved, err := h.store.SaveInvoice(invoice)
	if err != nil {
		writeInvoiceError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"invoice": saved,
	})
}

func (h *apiHandler) deleteInvoice(w http.ResponseWriter, id int64) {
	deleted, err := h.store.DeleteInvoice(id)
	if err != nil {
		writeInvoiceError(w, err)
		return
	}
	if !deleted {
		writeError(w, http.StatusNotFound, "invoice not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

// writeInvoiceError maps storage errors to the right status code.
func writeInvoiceError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, database.ErrInvoiceNotFound):
		writeError(w, http.StatusNotFound, "invoice not found")
	case errors.Is(err, database.ErrInvalidInvoice):
		writeError(w, http.StatusBadRequest, err.Error())
	default:
		log.Printf("invoice database error: %v", err)
		writeError(w, http.StatusInternalServerError, "database error")
	}
}
