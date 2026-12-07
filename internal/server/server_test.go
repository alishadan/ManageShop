package server

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"testing"

	"editmanageshop/internal/database"
)

func newTestServer(t *testing.T) *httptest.Server {
	t.Helper()

	store, err := database.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("database.Open: %v", err)
	}
	t.Cleanup(func() {
		if err := store.Close(); err != nil {
			t.Errorf("database.Close: %v", err)
		}
	})

	srv := httptest.NewServer(New(store, filepath.Join("..", "..", "app")))
	t.Cleanup(srv.Close)
	return srv
}

func doRequest(t *testing.T, method, url, body string) (*http.Response, []byte) {
	t.Helper()

	req, err := http.NewRequest(method, url, strings.NewReader(body))
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, url, err)
	}
	defer resp.Body.Close()

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read response: %v", err)
	}
	return resp, data
}

func decodeJSON(t *testing.T, data []byte, target any) {
	t.Helper()

	if err := json.Unmarshal(data, target); err != nil {
		t.Fatalf("decode %q: %v", data, err)
	}
}

func TestHealth(t *testing.T) {
	srv := newTestServer(t)

	resp, body := doRequest(t, http.MethodGet, srv.URL+"/api/health", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}

	var payload map[string]string
	decodeJSON(t, body, &payload)
	if payload["status"] != "ok" {
		t.Errorf("status = %q, want ok", payload["status"])
	}
}

func TestListAndSearch(t *testing.T) {
	srv := newTestServer(t)

	resp, body := doRequest(t, http.MethodGet, srv.URL+"/api/customer", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list status = %d, want 200", resp.StatusCode)
	}
	var customers []map[string]any
	decodeJSON(t, body, &customers)
	if len(customers) != 3 {
		t.Errorf("list customers: got %d, want 3", len(customers))
	}

	resp, body = doRequest(t, http.MethodGet, srv.URL+"/api/product?q=apple", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("search status = %d, want 200", resp.StatusCode)
	}
	var products []map[string]any
	decodeJSON(t, body, &products)
	if len(products) != 2 {
		t.Errorf("search apple: got %d, want 2", len(products))
	}

	resp, body = doRequest(t, http.MethodGet, srv.URL+"/api/product?q="+url.QueryEscape("100%"), "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("escaped search status = %d, want 200", resp.StatusCode)
	}
	decodeJSON(t, body, &products)
	if len(products) != 0 {
		t.Errorf("search 100%%: got %d, want 0", len(products))
	}
}

func TestSaveSingleAndArray(t *testing.T) {
	srv := newTestServer(t)

	type saveResponse struct {
		Success bool             `json:"success"`
		Saved   []map[string]any `json:"saved"`
	}

	resp, body := doRequest(t, http.MethodPost, srv.URL+"/api/customer",
		`{"name":"Test Customer","phone":"0912"}`)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("single save status = %d, want 200 (body %s)", resp.StatusCode, body)
	}

	var single saveResponse
	decodeJSON(t, body, &single)
	if !single.Success || len(single.Saved) != 1 {
		t.Fatalf("single save response = %#v", single)
	}
	if single.Saved[0]["id"] == nil {
		t.Errorf("single save: no id in %#v", single.Saved[0])
	}

	resp, body = doRequest(t, http.MethodPost, srv.URL+"/api/supplier",
		`[{"name":"A"},{"name":"B"}]`)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("array save status = %d, want 200 (body %s)", resp.StatusCode, body)
	}

	var many saveResponse
	decodeJSON(t, body, &many)
	if !many.Success || len(many.Saved) != 2 {
		t.Fatalf("array save response = %#v", many)
	}
}

func TestDeleteEntity(t *testing.T) {
	srv := newTestServer(t)

	_, body := doRequest(t, http.MethodGet, srv.URL+"/api/customer", "")
	var customers []map[string]any
	decodeJSON(t, body, &customers)
	if len(customers) != 3 {
		t.Fatalf("list customers: got %d, want 3", len(customers))
	}
	id := int64(customers[0]["id"].(float64))

	resp, body := doRequest(t, http.MethodDelete,
		fmt.Sprintf("%s/api/customer/%d", srv.URL, id), "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("delete status = %d, want 200 (body %s)", resp.StatusCode, body)
	}

	resp, body = doRequest(t, http.MethodGet, srv.URL+"/api/customer", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("list after delete: status = %d, want 200", resp.StatusCode)
	}
	decodeJSON(t, body, &customers)
	if len(customers) != 2 {
		t.Errorf("customers after delete: got %d, want 2", len(customers))
	}

	resp, _ = doRequest(t, http.MethodDelete,
		fmt.Sprintf("%s/api/customer/%d", srv.URL, id), "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("second delete status = %d, want 404", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodDelete, srv.URL+"/api/customer/not-a-number", "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("bad id status = %d, want 404", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodDelete, srv.URL+"/api/purchase/1", "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("unknown entity status = %d, want 404", resp.StatusCode)
	}
}

func TestBadRequestBodies(t *testing.T) {
	srv := newTestServer(t)

	tests := []struct {
		name string
		body string
	}{
		{"empty", ""},
		{"malformed", "{bad"},
		{"null", "null"},
		{"empty object", "{}"},
		{"empty array", "[]"},
		{"array with null", "[null]"},
	}

	for _, test := range tests {
		resp, body := doRequest(t, http.MethodPost, srv.URL+"/api/customer", test.body)
		if resp.StatusCode != http.StatusBadRequest {
			t.Errorf("%s: status = %d, want 400 (body %s)", test.name, resp.StatusCode, body)
		}
	}
}

func TestOversizedBody(t *testing.T) {
	srv := newTestServer(t)

	body := `{"name":"` + strings.Repeat("a", maxBodyBytes) + `"}`
	resp, _ := doRequest(t, http.MethodPost, srv.URL+"/api/customer", body)
	if resp.StatusCode != http.StatusRequestEntityTooLarge {
		t.Errorf("status = %d, want 413", resp.StatusCode)
	}
}

func TestUnknownEntityAndMethod(t *testing.T) {
	srv := newTestServer(t)

	resp, _ := doRequest(t, http.MethodGet, srv.URL+"/api/purchase", "")
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("unknown entity: status = %d, want 404", resp.StatusCode)
	}

	resp, _ = doRequest(t, http.MethodDelete, srv.URL+"/api/customer", "")
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("delete: status = %d, want 405", resp.StatusCode)
	}
	if allow := resp.Header.Get("Allow"); !strings.Contains(allow, http.MethodGet) {
		t.Errorf("delete: Allow = %q, want it to contain GET", allow)
	}

	resp, _ = doRequest(t, http.MethodPost, srv.URL+"/api/health", "")
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("health POST: status = %d, want 405", resp.StatusCode)
	}
}

func TestStaticFilesAndHeaders(t *testing.T) {
	srv := newTestServer(t)

	resp, body := doRequest(t, http.MethodGet, srv.URL+"/", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("root: status = %d, want 200", resp.StatusCode)
	}
	if !strings.Contains(string(body), "NGARSH CALCULATOR") {
		t.Errorf("root: unexpected body %q", body)
	}
	if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
		t.Errorf("X-Content-Type-Options = %q, want nosniff", got)
	}

	resp, body = doRequest(t, http.MethodGet, srv.URL+"/js/entities.js", "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("entities.js: status = %d, want 200", resp.StatusCode)
	}
	if !strings.Contains(string(body), "ENTITY_FIELDS") {
		t.Errorf("entities.js: unexpected body %q", body)
	}

	resp, _ = doRequest(t, http.MethodOptions, srv.URL+"/api/customer", "")
	if resp.StatusCode != http.StatusNoContent {
		t.Errorf("options: status = %d, want 204", resp.StatusCode)
	}
	if got := resp.Header.Get("Access-Control-Allow-Origin"); got != "*" {
		t.Errorf("Access-Control-Allow-Origin = %q, want *", got)
	}
}
