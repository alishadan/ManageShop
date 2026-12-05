package server

import (
	"net/http"
	"strconv"
	"strings"
	"testing"

	"editmanageshop/internal/database"
)

type invoiceResponse struct {
	Success bool             `json:"success"`
	Invoice database.Invoice `json:"invoice"`
}

func TestInvoiceEndpoints(t *testing.T) {
	srv := newTestServer(t)

	body := `{
		"customerName":"Test Customer",
		"customerPhone":"0912",
		"items":[
			{"productName":"Apple","price":10,"quantity":3},
			{"productName":"Pear","price":2.5,"quantity":2}
		]
	}`

	resp, data := doRequest(t, http.MethodPost, srv.URL+"/api/invoice", body)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("save: status = %d, want 200 (body %s)", resp.StatusCode, data)
	}

	var saved invoiceResponse
	decodeJSON(t, data, &saved)
	if !saved.Success || saved.Invoice.ID <= 0 {
		t.Fatalf("save: response = %#v", saved)
	}
	if saved.Invoice.Total != 35 {
		t.Errorf("save: total = %v, want 35", saved.Invoice.Total)
	}
	if saved.Invoice.Type != database.InvoiceTypeSale {
		t.Errorf("save: type = %q, want %q", saved.Invoice.Type, database.InvoiceTypeSale)
	}
	if len(saved.Invoice.Items) != 2 {
		t.Errorf("save: got %d items, want 2", len(saved.Invoice.Items))
	}

	id := saved.Invoice.ID

	resp, data = doRequest(t, http.MethodGet, srv.URL+"/api/invoice", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list: status = %d, want 200", resp.StatusCode)
	}
	var invoices []database.Invoice
	decodeJSON(t, data, &invoices)
	if len(invoices) != 1 || invoices[0].ID != id {
		t.Fatalf("list: got %#v", invoices)
	}

	resp, data = doRequest(t, http.MethodGet, srv.URL+"/api/invoice/"+itoa(id), "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get: status = %d, want 200 (body %s)", resp.StatusCode, data)
	}
	var one database.Invoice
	decodeJSON(t, data, &one)
	if one.ID != id || one.Total != 35 {
		t.Errorf("get: got %#v", one)
	}

	update := `{
		"customerName":"Changed",
		"items":[{"productName":"Only","price":5,"quantity":4}]
	}`
	resp, data = doRequest(t, http.MethodPut, srv.URL+"/api/invoice/"+itoa(id), update)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update: status = %d, want 200 (body %s)", resp.StatusCode, data)
	}
	var updated invoiceResponse
	decodeJSON(t, data, &updated)
	if updated.Invoice.ID != id || updated.Invoice.Total != 20 || len(updated.Invoice.Items) != 1 {
		t.Errorf("update: got %#v", updated.Invoice)
	}

	resp, _ = doRequest(t, http.MethodDelete, srv.URL+"/api/invoice/"+itoa(id), "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("delete: status = %d, want 200", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodGet, srv.URL+"/api/invoice/"+itoa(id), "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("get after delete: status = %d, want 404", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodDelete, srv.URL+"/api/invoice/"+itoa(id), "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("second delete: status = %d, want 404", resp.StatusCode)
	}
}

func TestInvoiceListStartsEmpty(t *testing.T) {
	srv := newTestServer(t)

	resp, data := doRequest(t, http.MethodGet, srv.URL+"/api/invoice", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
	if strings.TrimSpace(string(data)) != "[]" {
		t.Errorf("empty list = %s, want []", data)
	}
}

func TestInvoicePurchaseType(t *testing.T) {
	srv := newTestServer(t)

	body := `{
		"type":"purchase",
		"customerName":"Supplier",
		"items":[{"productName":"iPhone 15","price":1000,"quantity":2}]
	}`
	resp, data := doRequest(t, http.MethodPost, srv.URL+"/api/invoice", body)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("save purchase: status = %d, want 200 (body %s)", resp.StatusCode, data)
	}

	var saved invoiceResponse
	decodeJSON(t, data, &saved)
	if saved.Invoice.Type != database.InvoiceTypePurchase {
		t.Errorf("saved type = %q, want %q", saved.Invoice.Type, database.InvoiceTypePurchase)
	}

	resp, data = doRequest(t, http.MethodGet, srv.URL+"/api/invoice/"+itoa(saved.Invoice.ID), "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("get purchase: status = %d, want 200 (body %s)", resp.StatusCode, data)
	}
	var one database.Invoice
	decodeJSON(t, data, &one)
	if one.Type != database.InvoiceTypePurchase {
		t.Errorf("get type = %q, want %q", one.Type, database.InvoiceTypePurchase)
	}
}

func TestInvoiceBadRequests(t *testing.T) {
	srv := newTestServer(t)

	tests := []struct {
		name string
		body string
	}{
		{"empty", ""},
		{"null", "null"},
		{"array", "[]"},
		{"malformed", "{bad"},
		{"no items", `{"customerName":"A"}`},
		{"empty product name", `{"items":[{"productName":" ","price":1,"quantity":1}]}`},
		{"negative price", `{"items":[{"productName":"A","price":-1,"quantity":1}]}`},
		{"zero quantity", `{"items":[{"productName":"A","price":1,"quantity":0}]}`},
		{"unknown type", `{"type":"wholesale","items":[{"productName":"A","price":1,"quantity":1}]}`},
	}

	for _, test := range tests {
		resp, data := doRequest(t, http.MethodPost, srv.URL+"/api/invoice", test.body)
		if resp.StatusCode != http.StatusBadRequest {
			t.Errorf("%s: status = %d, want 400 (body %s)", test.name, resp.StatusCode, data)
		}
	}
}

func TestInvoiceOversizedBody(t *testing.T) {
	srv := newTestServer(t)

	body := `{"customerName":"` + strings.Repeat("a", maxBodyBytes) + `","items":[]}`
	resp, _ := doRequest(t, http.MethodPost, srv.URL+"/api/invoice", body)
	if resp.StatusCode != http.StatusRequestEntityTooLarge {
		t.Errorf("status = %d, want 413", resp.StatusCode)
	}
}

func TestInvoiceRoutingAndMethods(t *testing.T) {
	srv := newTestServer(t)

	resp, _ := doRequest(t, http.MethodGet, srv.URL+"/api/invoice/abc", "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("bad id: status = %d, want 404", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodGet, srv.URL+"/api/invoice/1/extra", "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("extra segment: status = %d, want 404", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodDelete, srv.URL+"/api/invoice", "")
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("delete list: status = %d, want 405", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodPatch, srv.URL+"/api/invoice", "")
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("patch: status = %d, want 405", resp.StatusCode)
	}

	update := `{"items":[{"productName":"A","price":1,"quantity":1}]}`
	resp, _ = doRequest(t, http.MethodPut, srv.URL+"/api/invoice/999", update)
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("update missing: status = %d, want 404", resp.StatusCode)
	}
}

func itoa(value int64) string {
	return strconv.FormatInt(value, 10)
}
