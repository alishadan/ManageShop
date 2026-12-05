package database

import (
	"errors"
	"path/filepath"
	"testing"
)

func sampleInvoice() Invoice {
	return Invoice{
		CustomerName:  "Test Customer",
		CustomerPhone: "09120000000",
		Items: []InvoiceItem{
			{ProductName: "Apple", Price: 10, Quantity: 3},
			{ProductName: "Pear", Price: 2.5, Quantity: 2},
		},
	}
}

func TestInvoiceSaveListAndGet(t *testing.T) {
	store := openTestStore(t)

	saved, err := store.SaveInvoice(sampleInvoice())
	if err != nil {
		t.Fatalf("SaveInvoice: %v", err)
	}
	if saved.ID <= 0 {
		t.Fatalf("SaveInvoice: id = %d, want a positive id", saved.ID)
	}
	if saved.Total != 35 {
		t.Errorf("SaveInvoice: total = %v, want 35", saved.Total)
	}
	if saved.CreatedAt == "" {
		t.Error("SaveInvoice: createdAt is empty")
	}
	if saved.Type != InvoiceTypeSale {
		t.Errorf("SaveInvoice: type = %q, want %q", saved.Type, InvoiceTypeSale)
	}
	if len(saved.Items) != 2 {
		t.Fatalf("SaveInvoice: got %d items, want 2", len(saved.Items))
	}
	if saved.Items[0].ProductName != "Apple" || saved.Items[1].ProductName != "Pear" {
		t.Errorf("SaveInvoice: items out of order: %#v", saved.Items)
	}

	invoices, err := store.ListInvoices()
	if err != nil {
		t.Fatalf("ListInvoices: %v", err)
	}
	if len(invoices) != 1 {
		t.Fatalf("ListInvoices: got %d invoices, want 1", len(invoices))
	}
	if len(invoices[0].Items) != 2 {
		t.Errorf("ListInvoices: got %d items, want 2", len(invoices[0].Items))
	}

	one, found, err := store.GetInvoice(saved.ID)
	if err != nil {
		t.Fatalf("GetInvoice: %v", err)
	}
	if !found {
		t.Fatal("GetInvoice: invoice not found")
	}
	if one.Total != 35 || len(one.Items) != 2 {
		t.Errorf("GetInvoice: got total %v and %d items", one.Total, len(one.Items))
	}

	if _, found, err := store.GetInvoice(saved.ID + 1000); err != nil {
		t.Fatalf("GetInvoice missing: %v", err)
	} else if found {
		t.Error("GetInvoice missing: found an invoice that does not exist")
	}
}

func productQuantity(t *testing.T, store *Store, name string) float64 {
	t.Helper()

	records, err := store.List("product")
	if err != nil {
		t.Fatalf("List(product): %v", err)
	}
	for _, record := range records {
		if record["name"] == name {
			quantity, ok := record["quantity"].(float64)
			if !ok {
				t.Fatalf("product %q quantity = %#v, want float64", name, record["quantity"])
			}
			return quantity
		}
	}
	t.Fatalf("product %q not found", name)
	return 0
}

func TestInvoiceUpdatesProductStock(t *testing.T) {
	store := openTestStore(t)

	if got := productQuantity(t, store, "iPhone 15"); got != 10 {
		t.Fatalf("initial iPhone stock = %v, want 10", got)
	}
	if got := productQuantity(t, store, "Samsung S24"); got != 8 {
		t.Fatalf("initial Samsung stock = %v, want 8", got)
	}

	saved, err := store.SaveInvoice(Invoice{
		CustomerName: "Stock Test",
		Items: []InvoiceItem{
			{ProductName: "iPhone 15", Price: 1200, Quantity: 3},
			{ProductName: "Samsung S24", Price: 1100, Quantity: 2},
		},
	})
	if err != nil {
		t.Fatalf("SaveInvoice: %v", err)
	}
	if got := productQuantity(t, store, "iPhone 15"); got != 7 {
		t.Errorf("iPhone stock after save = %v, want 7", got)
	}
	if got := productQuantity(t, store, "Samsung S24"); got != 6 {
		t.Errorf("Samsung stock after save = %v, want 6", got)
	}

	// Updating must put the old items back before taking the new ones out.
	if _, err := store.SaveInvoice(Invoice{
		ID: saved.ID,
		Items: []InvoiceItem{
			{ProductName: "iPhone 15", Price: 1200, Quantity: 1},
		},
	}); err != nil {
		t.Fatalf("update SaveInvoice: %v", err)
	}
	if got := productQuantity(t, store, "iPhone 15"); got != 9 {
		t.Errorf("iPhone stock after update = %v, want 9", got)
	}
	if got := productQuantity(t, store, "Samsung S24"); got != 8 {
		t.Errorf("Samsung stock after update = %v, want 8 (old item restored)", got)
	}

	if _, err := store.DeleteInvoice(saved.ID); err != nil {
		t.Fatalf("DeleteInvoice: %v", err)
	}
	if got := productQuantity(t, store, "iPhone 15"); got != 10 {
		t.Errorf("iPhone stock after delete = %v, want 10", got)
	}
	if got := productQuantity(t, store, "Samsung S24"); got != 8 {
		t.Errorf("Samsung stock after delete = %v, want 8", got)
	}
}

func TestPurchaseInvoiceUpdatesProductStock(t *testing.T) {
	store := openTestStore(t)

	saved, err := store.SaveInvoice(Invoice{
		Type:         InvoiceTypePurchase,
		CustomerName: "Supplier",
		Items: []InvoiceItem{
			{ProductName: "iPhone 15", Price: 1000, Quantity: 4},
		},
	})
	if err != nil {
		t.Fatalf("SaveInvoice purchase: %v", err)
	}
	if saved.Type != InvoiceTypePurchase {
		t.Fatalf("saved type = %q, want %q", saved.Type, InvoiceTypePurchase)
	}
	if got := productQuantity(t, store, "iPhone 15"); got != 14 {
		t.Errorf("iPhone stock after purchase = %v, want 14", got)
	}

	// Updating a purchase reverses the old quantity, then adds the new one:
	// 10 + 4 - 4 + 2 = 12.
	if _, err := store.SaveInvoice(Invoice{
		ID:   saved.ID,
		Type: InvoiceTypePurchase,
		Items: []InvoiceItem{
			{ProductName: "iPhone 15", Price: 1000, Quantity: 2},
		},
	}); err != nil {
		t.Fatalf("update purchase: %v", err)
	}
	if got := productQuantity(t, store, "iPhone 15"); got != 12 {
		t.Errorf("iPhone stock after purchase update = %v, want 12", got)
	}

	// Changing the type reverses the purchase and applies a sale:
	// 12 - 2 + 2 = 10, then 10 - 2 = 8.
	if _, err := store.SaveInvoice(Invoice{
		ID:   saved.ID,
		Type: InvoiceTypeSale,
		Items: []InvoiceItem{
			{ProductName: "iPhone 15", Price: 1200, Quantity: 2},
		},
	}); err != nil {
		t.Fatalf("change purchase to sale: %v", err)
	}
	if got := productQuantity(t, store, "iPhone 15"); got != 8 {
		t.Errorf("iPhone stock after type change = %v, want 8", got)
	}

	if _, err := store.DeleteInvoice(saved.ID); err != nil {
		t.Fatalf("DeleteInvoice: %v", err)
	}
	if got := productQuantity(t, store, "iPhone 15"); got != 10 {
		t.Errorf("iPhone stock after delete = %v, want 10", got)
	}
}

func TestInvoiceListNewestFirst(t *testing.T) {
	store := openTestStore(t)

	first, err := store.SaveInvoice(sampleInvoice())
	if err != nil {
		t.Fatalf("first SaveInvoice: %v", err)
	}
	second, err := store.SaveInvoice(sampleInvoice())
	if err != nil {
		t.Fatalf("second SaveInvoice: %v", err)
	}

	invoices, err := store.ListInvoices()
	if err != nil {
		t.Fatalf("ListInvoices: %v", err)
	}
	if len(invoices) != 2 {
		t.Fatalf("ListInvoices: got %d invoices, want 2", len(invoices))
	}
	if invoices[0].ID != second.ID || invoices[1].ID != first.ID {
		t.Errorf("ListInvoices: order = [%d, %d], want newest first [%d, %d]",
			invoices[0].ID, invoices[1].ID, second.ID, first.ID)
	}
}

func TestInvoiceUpdateReplacesItems(t *testing.T) {
	store := openTestStore(t)

	saved, err := store.SaveInvoice(sampleInvoice())
	if err != nil {
		t.Fatalf("SaveInvoice: %v", err)
	}

	updated, err := store.SaveInvoice(Invoice{
		ID:            saved.ID,
		CustomerName:  "Changed",
		CustomerPhone: "0935",
		Items: []InvoiceItem{
			{ProductName: "Only", Price: 5, Quantity: 4},
		},
	})
	if err != nil {
		t.Fatalf("update SaveInvoice: %v", err)
	}

	if updated.ID != saved.ID {
		t.Errorf("update: id = %d, want %d", updated.ID, saved.ID)
	}
	if updated.Total != 20 {
		t.Errorf("update: total = %v, want 20", updated.Total)
	}
	if updated.CustomerName != "Changed" {
		t.Errorf("update: customer = %q, want Changed", updated.CustomerName)
	}
	if len(updated.Items) != 1 {
		t.Errorf("update: got %d items, want 1", len(updated.Items))
	}
	if updated.CreatedAt != saved.CreatedAt {
		t.Errorf("update: createdAt changed from %q to %q", saved.CreatedAt, updated.CreatedAt)
	}

	invoices, err := store.ListInvoices()
	if err != nil {
		t.Fatalf("ListInvoices: %v", err)
	}
	if len(invoices) != 1 {
		t.Errorf("update: got %d invoices, want 1 (update must not insert)", len(invoices))
	}
}

func TestInvoiceDelete(t *testing.T) {
	store := openTestStore(t)

	saved, err := store.SaveInvoice(sampleInvoice())
	if err != nil {
		t.Fatalf("SaveInvoice: %v", err)
	}

	deleted, err := store.DeleteInvoice(saved.ID)
	if err != nil {
		t.Fatalf("DeleteInvoice: %v", err)
	}
	if !deleted {
		t.Fatal("DeleteInvoice: reported that nothing was deleted")
	}

	if _, found, err := store.GetInvoice(saved.ID); err != nil {
		t.Fatalf("GetInvoice after delete: %v", err)
	} else if found {
		t.Error("GetInvoice after delete: invoice still exists")
	}

	deleted, err = store.DeleteInvoice(saved.ID)
	if err != nil {
		t.Fatalf("second DeleteInvoice: %v", err)
	}
	if deleted {
		t.Error("second DeleteInvoice: reported a delete for a missing invoice")
	}
}

func TestInvoiceValidation(t *testing.T) {
	store := openTestStore(t)

	tests := []struct {
		name    string
		invoice Invoice
	}{
		{
			name:    "no items",
			invoice: Invoice{CustomerName: "A"},
		},
		{
			name: "empty product name",
			invoice: Invoice{Items: []InvoiceItem{
				{ProductName: "  ", Price: 1, Quantity: 1},
			}},
		},
		{
			name: "negative price",
			invoice: Invoice{Items: []InvoiceItem{
				{ProductName: "A", Price: -1, Quantity: 1},
			}},
		},
		{
			name: "zero quantity",
			invoice: Invoice{Items: []InvoiceItem{
				{ProductName: "A", Price: 1, Quantity: 0},
			}},
		},
		{
			name: "negative id",
			invoice: Invoice{ID: -1, Items: []InvoiceItem{
				{ProductName: "A", Price: 1, Quantity: 1},
			}},
		},
		{
			name: "unknown type",
			invoice: Invoice{Type: "wholesale", Items: []InvoiceItem{
				{ProductName: "A", Price: 1, Quantity: 1},
			}},
		},
	}

	for _, test := range tests {
		if _, err := store.SaveInvoice(test.invoice); !errors.Is(err, ErrInvalidInvoice) {
			t.Errorf("%s: got %v, want ErrInvalidInvoice", test.name, err)
		}
	}

	if _, err := store.DeleteInvoice(0); !errors.Is(err, ErrInvalidInvoice) {
		t.Errorf("DeleteInvoice(0): got %v, want ErrInvalidInvoice", err)
	}
}

func TestInvoiceUpdateMissing(t *testing.T) {
	store := openTestStore(t)

	_, err := store.SaveInvoice(Invoice{
		ID: 999,
		Items: []InvoiceItem{
			{ProductName: "A", Price: 1, Quantity: 1},
		},
	})
	if !errors.Is(err, ErrInvoiceNotFound) {
		t.Errorf("SaveInvoice missing id: got %v, want ErrInvoiceNotFound", err)
	}
}

func TestInvoiceTotalRounding(t *testing.T) {
	tests := []struct {
		name  string
		items []InvoiceItem
		want  float64
	}{
		{
			name: "whole numbers",
			items: []InvoiceItem{
				{Price: 10, Quantity: 3},
				{Price: 2.5, Quantity: 2},
			},
			want: 35,
		},
		{
			name: "cents",
			items: []InvoiceItem{
				{Price: 0.1, Quantity: 3},
				{Price: 0.2, Quantity: 1},
			},
			want: 0.5,
		},
	}

	for _, test := range tests {
		if got := invoiceTotal(test.items); got != test.want {
			t.Errorf("%s: invoiceTotal = %v, want %v", test.name, got, test.want)
		}
	}
}

func TestInvoicePersistenceAcrossReopen(t *testing.T) {
	path := filepath.Join(t.TempDir(), "invoices.db")

	first, err := Open(path)
	if err != nil {
		t.Fatalf("first Open: %v", err)
	}
	saved, err := first.SaveInvoice(sampleInvoice())
	if err != nil {
		t.Fatalf("SaveInvoice: %v", err)
	}
	if err := first.Close(); err != nil {
		t.Fatalf("first Close: %v", err)
	}

	second, err := Open(path)
	if err != nil {
		t.Fatalf("second Open: %v", err)
	}
	defer second.Close()

	invoices, err := second.ListInvoices()
	if err != nil {
		t.Fatalf("ListInvoices after reopen: %v", err)
	}
	if len(invoices) != 1 {
		t.Fatalf("after reopen: got %d invoices, want 1", len(invoices))
	}
	if invoices[0].ID != saved.ID || invoices[0].Total != 35 || len(invoices[0].Items) != 2 {
		t.Errorf("after reopen: got %#v", invoices[0])
	}
}
