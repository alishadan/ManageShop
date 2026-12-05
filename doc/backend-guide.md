# EditManageShop - How the API and Go Files Work

This guide explains the files that make the backend work:

| File | Role |
|---|---|
| `app/js/api.js` | The only frontend file that talks to the server |
| `app/js/entities.js` | Field keys, input types and per-screen labels |
| `app/js/nameSuggestions.js` | Product-name autocomplete for text inputs |
| `cmd/editshop/main.go` | Entry point: flags, open database, start `http.Server`, shut down |
| `internal/server/` | HTTP layer: routes requests, validates input, returns JSON, serves `app/` |
| `internal/database/` | SQLite layer: `Store`, `Open`, entity schema, invoices, reads, writes |

The diagrams are Mermaid sources in `doc/diagrams/`. Open `diagrams.html` to
see them all, or use the SVG copies in `doc/diagrams/svg/`.

| Diagram | What it shows |
|---|---|
| `09-backend-request-flow` | One request from a button click to SQLite and back |
| `10-api-contract` | JS function to endpoint to JSON response |
| `11-database-functions` | Every function in the storage layer and how they call each other |
| `12-sequence-save` | Saving records, step by step |
| `13-sequence-search` | Searching records, including the stale-response guard |
| `14-schema-mapping` | Tables, columns and their JSON names |
| `15-invoice-save` | Saving an invoice and its items, step by step |

---

## 1. The big picture

![Backend request flow](diagrams/svg/09-backend-request-flow.svg)

There are exactly two directions of travel:

1. **Page code → `api.js`.** The entity screens (`AddEntity.js`,
   `viewEntity.js`, `searchEntity.js`, `editEntity.js`) and `invoice.js` never
   call `fetch` themselves. They import the functions exported by `api.js`.
2. **`api.js` → Go → SQLite.** `api.js` sends JSON over HTTP. The server
   package parses the URL and body, calls the storage layer, and writes JSON
   back.

Because the Go server also serves the `app/` folder, the page and the API share
the same origin when you open `http://localhost:8080`. The absolute `API_BASE`
in `api.js` also lets the page work when a different tool serves it, such as
Live Server on port 5500.

---

## 2. `app/js/api.js`

```js
import { isEntity } from './entities.js';

const API_BASE = 'http://localhost:8080';
const TIMEOUT_MS = 10_000;
```

### 2.1 Entity functions

| Function | HTTP call | Returns |
|---|---|---|
| `getDataBackend(entity)` | `GET /api/{entity}` | `Record[]` |
| `searchBackend(entity, term)` | `GET /api/{entity}?q=term` | `Record[]` |
| `saveDataBackend(entity, records)` | `POST /api/{entity}` | `{ success: true, saved: Record[] }` |

`saveDataBackend` accepts **one record or an array**, so the "Save All" button
and the single "Save" button in the Edit screen use the same function.

### 2.2 Invoice functions

| Function | HTTP call | Returns |
|---|---|---|
| `getInvoicesBackend()` | `GET /api/invoice` | `Invoice[]` |
| `saveInvoiceBackend(invoice)` | `POST /api/invoice` | `{ success: true, invoice: Invoice }` |
| `deleteInvoiceBackend(id)` | `DELETE /api/invoice/{id}` | `{ success: true }` |

An invoice is a nested document:
`{ id, type, customerName, customerPhone, total, createdAt, items: [{
productName, price, quantity }] }`. `type` is `sale` or `purchase`. Saving with
`id: 0` inserts; saving a real id replaces the header and its items.

### 2.3 `request()` does four jobs

Every call goes through `request(path, options)`:

1. Builds the URL, `API_BASE + path`.
2. Adds a 10 second timeout with `AbortSignal.timeout(TIMEOUT_MS)`.
3. Turns network failures into a readable message, for example
   "Could not reach the backend at http://localhost:8080. Is the Go server
   running?"
4. Turns an error status into an `Error` using the JSON body:
   `{"error": "unknown entity ..."}` becomes
   `new Error("unknown entity ...")`.

If a response is not OK and has no JSON body, the message is
`Request failed with status 500.`

### 2.4 Entity guard

`requireEntity()` lowercases the name and uses `isEntity()` from
`entities.js` to reject anything that is not `product`, `customer` or
`supplier` before a request is even sent. The Go side checks again, because the
browser is not trusted.

![API contract](diagrams/svg/10-api-contract.svg)

---

## 3. `cmd/editshop/main.go`

```go
go run ./cmd/editshop -addr :8080 -db shop.db -app app
```

| Flag | Default | Meaning |
|---|---|---|
| `-addr` | `:8080` | listen address |
| `-db` | `shop.db` | SQLite file |
| `-app` | `app` | folder with `main.html` |

### 3.1 Startup

`main()` does four things:

1. `database.Open(dbPath)` — open SQLite, create tables, seed if empty.
2. Build the handler with `server.New(store, appDir)`.
3. Create an `http.Server` with timeouts:
   read header 5 s, read 15 s, write 30 s.
4. Start listening, and close the server on Ctrl+C so the WAL is flushed.

### 3.2 Routing

The routing lives in `internal/server/server.go`:

```go
mux.Handle("/api/", &apiHandler{store: store})
mux.Handle("/", staticHandler(appDir))
return withLogging(withCORS(mux))
```

`cmd/editshop` (the `main` package) only wires these two packages together;
all HTTP code is in `internal/server`.

| Path | Handler |
|---|---|
| `/api/...` | `apiHandler` |
| everything else | `staticHandler` (the frontend) |

Middleware wraps the mux, so a request passes through:

```
http.Server -> withLogging -> withCORS -> ServeMux -> apiHandler
```

- `withLogging` prints one line per API call:
  `POST /api/customer -> 200 (4ms)`.
- `withCORS` adds `Access-Control-Allow-Origin: *` and answers `OPTIONS` with
  204. This is what allows Live Server to call the API on port 8080.

### 3.3 `apiHandler`

`ServeHTTP` strips `/api/` from the path and switches on the method:

| Method | Action |
|---|---|
| `GET` `/api/health` (or `/api/`) | `{"status":"ok"}` |
| `GET` `/api/{entity}` | `List` or `Search` when `?q=` is present |
| `POST` / `PUT` `/api/{entity}` | `Save` |
| `GET` `/api/invoice` | `ListInvoices` |
| `GET` `/api/invoice/{id}` | `GetInvoice` |
| `POST` / `PUT` `/api/invoice` or `/api/invoice/{id}` | `SaveInvoice` |
| `DELETE` `/api/invoice/{id}` | `DeleteInvoice` |
| anything else | 405 with an `Allow` header |

`decodeRecords()` reads up to 1 MiB and accepts either shape:

```json
{ "name": "Pixel 9", "code": "PX9" }
```

```json
[ { "name": "Pixel 9" }, { "name": "USB Cable" } ]
```

An empty body, invalid JSON, `null`, an empty object/array, or an array
containing `null` becomes **400**. A body over 1 MiB becomes **413**.

`decodeInvoice()` accepts only one JSON object. It rejects `null`, malformed
JSON and arrays with **400**. Invoice validation (a type of `sale` or
`purchase`, at least one item, a product name, a price of 0 or more and a count
above 0) also returns **400**.

### 3.4 Errors

`writeStoreError` maps `ErrUnknownEntity` to **404**. Any other database error
is logged in full and returned as a generic **500** `{"error":"database error"}`,
so internal details do not leak to the browser.

All responses are JSON written by `writeJSON`, which sets
`Content-Type: application/json; charset=utf-8`.

### 3.5 Static files

`staticHandler` serves `app/`. `/` maps to `app/main.html`. Path traversal is
blocked by `http.Dir`. Everything is sent with `Cache-Control: no-store`, so
editing CSS or JS shows up on reload.

---

## 4. The storage layer

The storage layer lives in `internal/database` and is split by responsibility.
All seven files declare `package database`, so they share one namespace: `read.go`
can call `specFor` from `schema.go` and `toDBValue` from `values.go` without any
imports between them.

| File | Contains |
|---|---|
| `database.go` | `Record`, `Store`, `Open`, `Close` |
| `schema.go` | `column`, `entitySpec`, the `entities` map, `specFor`, `migrate` |
| `seed.go` | `seed`, `seedData` |
| `read.go` | `List`, `Search`, `scanRows`, `scanRow`, `likePattern` |
| `write.go` | `Save`, `saveOne`, `insert`, `update`, `getByID` |
| `values.go` | `toDBValue`, `recordID` |
| `invoice.go` | `Invoice`, `InvoiceItem`, `SaveInvoice`, `ListInvoices`, `GetInvoice`, `DeleteInvoice`, `adjustProductStock`, `migrateInvoices` |

### 4.1 One description per entity

`entitySpec` is the single source of truth for the schema. It is also the
security boundary: table and column names come only from this table, never from
the request.

```go
"product": {
    table: "products",
    columns: []column{
        {DB: "name",         JSON: "name",         Search: true},
        {DB: "code",         JSON: "code",         Search: true},
        {DB: "buy_price",    JSON: "buyPrice",     Numeric: true},
        {DB: "sell_price",   JSON: "sellPrice",    Numeric: true},
        {DB: "quantity",     JSON: "quantity",     Numeric: true},
        {DB: "supplier",     JSON: "supplier",     Search: true},
        {DB: "dollar_price", JSON: "dollarPrice",  Numeric: true},
        {DB: "expiry",       JSON: "expiry"},
        {DB: "produced",     JSON: "produced"},
    },
},
```

Each column knows:

- `DB` — the SQL column name
- `JSON` — the key the browser uses
- `Numeric` — store as `REAL` instead of `TEXT`
- `Search` — include this column in search queries

![Schema and JSON mapping](diagrams/svg/14-schema-mapping.svg)

### 4.2 `Open`

```
sql.Open("sqlite", "shop.db?_pragma=busy_timeout(5000)" +
                   "&_pragma=journal_mode(WAL)" +
                   "&_pragma=foreign_keys(1)")
SetMaxOpenConns(1)
Ping()
migrate()   CREATE TABLE IF NOT EXISTS for each spec, then add a missing
            products.quantity column to an older database
seed()      insert sample rows only when the table is empty
```

The plain file-name form (no `file:` prefix) is used so absolute Windows paths
keep their backslashes; the driver strips the `?` query before opening.

Why these settings:

- **WAL** lets reads continue while a write happens.
- **busy_timeout** makes a second writer wait instead of failing at once.
- **`SetMaxOpenConns(1)`** removes "database is locked" errors on SQLite, which
  has one writer anyway.

### 4.3 Read functions

`List(entity)` runs `SELECT id, ... FROM table ORDER BY id`.

`Search(entity, term)`:

- empty term → same as `List`
- otherwise → `WHERE name LIKE ? OR code LIKE ? ...` over the `Search` columns
- `likePattern()` escapes `\`, `%` and `_`, so searching for `100%` does not
  match everything
- SQLite `LIKE` is case-insensitive for ASCII, matching the old mock behaviour

Both end in `scanRows` / `scanRow`, which turn each SQL row into a `Record`
with JSON keys. NULL values stay `nil`, which the View screen shows as `—`.

### 4.4 `Save`

```
Save(entity, records)
  specFor(entity)        unknown -> ErrUnknownEntity
  mutex.Lock()           one save at a time
  tx.Begin()
  saveOne(record) ...    for each record
  tx.Commit()            or tx.Rollback() on the first error
```

`saveOne` decides between insert and update:

| Record | Action |
|---|---|
| no `id` | `INSERT`, SQLite gives the new id |
| `id` that exists | merge only the supplied fields, then `UPDATE` |
| `id` that does not exist | `INSERT` with that id |

The merge matters: the Edit screen sends a full record, but the same code path
also supports a partial record such as `{"id": 101, "phone": "..."}`. Fields
not in the JSON body keep their old value.

After writing, `saveOne` re-reads the row so the response is exactly what is
stored, including generated ids.

### 4.5 Value conversion

`toDBValue` keeps the database clean:

| JSON value | Numeric column | Text column |
|---|---|---|
| `1200` | `1200` (REAL) | `"1200"` |
| `""` | `NULL` | `""` |
| `null` | `NULL` | `NULL` |
| `"0412"` | `NULL` (not a number) | `"0412"` |

`recordID` treats zero, negative, missing and non-numeric ids as "new record".

### 4.6 Seeding

`seedData` holds the original sample products, customers and suppliers with
their original ids (1-3, 101-103, 201-203). It is inserted only when a table is
empty, so restarting the server never overwrites real data.

### 4.7 Invoices

Invoices do not use `entitySpec`: they are documents with nested items, so they
have their own file and two tables.

```
invoices       id, type, customer_name, customer_phone, total, created_at
invoice_items  id, invoice_id, position, product_name, price, quantity
```

`type` is `sale` or `purchase`; older rows receive the `sale` default during
migration. A sale removes product stock and a purchase adds it.

`SaveInvoice`:

- accepts an empty type as `sale` and rejects any other value;
- validates customer text, item names, prices and counts;
- computes the total itself from `price * quantity` (rounded per line), so a
  wrong client total cannot be stored;
- inserts when `id` is 0, otherwise replaces the header and all items in one
  transaction while keeping `created_at`;
- for an update, reads the old items and type first, reverses the old stock
  effect, then applies the new items with the new type's direction;
- matches products by name, case-insensitively, and skips a name that no
  longer exists;
- returns the stored invoice, read back from SQLite.

`DeleteInvoice` reverses the invoice's stock effect and removes the items and
header in one transaction.
`ListInvoices` reads headers newest first and attaches every item with one
extra query. That avoids both N+1 queries and a second query while rows are
still open (the store has a single connection).

![Storage layer function map](diagrams/svg/11-database-functions.svg)

---

## 5. Three complete flows

### 5.1 Save All (Add screen)

![Save sequence](diagrams/svg/12-sequence-save.svg)

1. `AddEntitySection.collectRecords()` skips rows where every input is empty.
2. `saveDataBackend("product", records)` sends a JSON array.
3. `apiHandler.handleSave` decodes it and calls `Store.Save`.
4. `Save` opens a transaction and processes every record.
5. The response is `{ success: true, saved: [...] }`.
6. The screen shows "Saved N product record(s)." and clears the rows.

### 5.2 Search and Edit

![Search sequence](diagrams/svg/13-sequence-search.svg)

1. `SearchSection` or `EditEntitySection` increments `_requestId`.
2. `searchBackend(entity, term)` calls `GET /api/{entity}?q=term`.
3. `Store.Search` builds the `LIKE` query.
4. When the answer arrives, the screen compares `_requestId` with the current
   value. If another search started meanwhile, the old answer is ignored.
5. Edit renders one editable row per result; Save sends one record with its
   `id` and the server updates only that row.

On the product edit screen, `EditEntitySection` also loads every product once
with `getDataBackend('product')` and attaches `attachProductSuggestions` from
`nameSuggestions.js` to the search box and to each row's Product name box. The
list is filtered locally by `startsWith`, shows up to 50 names, and supports the
mouse, arrow keys, Enter and Escape. Choosing a search suggestion fills the box
and runs the search; choosing a row suggestion fills only that row's name.

The **View** screen is the simplest path: `getDataBackend(entity)` →
`GET /api/{entity}` → `Store.List` → table, with "Loading…", "No records yet."
and "Could not load data. Please try again." as the three states.

### 5.3 Save an invoice

![Invoice save sequence](diagrams/svg/15-invoice-save.svg)

The INVOICE page is an options screen like the Customer and Product pages:
**Purchase Invoice**, **Sale Invoice** and **View Invoices**. The sale form uses
the simple Product/Price/Count row with `sellPrice`; the purchase form uses a
full product row with Product name, Code, Buy price, Sell price, Stock,
Supplier, Dollar price, Expiry date, Production date and Total. The view page
renders the saved table with a type column, and Open sends a saved invoice to the
matching form page.

`InvoiceSection.loadProducts()` loads every product once with
`getDataBackend('product')`. While a row's name input is focused,
`InvoiceRecord.refreshSuggestions()` filters those products by `startsWith`,
shows up to 50 options, and lets the user pick one with the mouse or arrow keys
and Enter. Picking a product fills its name and the type's price; the user can
still edit the price. Suggestion lookups are local, so typing does not call the
API.

On the purchase form, `PurchaseInvoiceRecord` shows the full product record.
Choosing a product fills its saved code, prices, supplier, dollar price and
dates; typing an exact saved name fills them too. The row's Stock is the
purchased quantity and the row total is `buyPrice * stock`. The purchase form
hides the generic Product/Price/Count header because each row labels its own
fields.

On the purchase form, `HeadInvoiceTop` also suggests saved suppliers.
`InvoiceSection.loadSuppliers()` loads them once, and choosing one fills the
telephone input. After a purchase invoice saves successfully,
`saveNewSupplier()` checks the supplier list case-insensitively and creates the
supplier with `POST /api/supplier` only when the name is new.

`syncPurchaseProducts()` then reloads the products and gives each non-empty row
to the entity API. A row whose name matches an existing product is updated with
`PUT /api/product`; the invoice save already added its purchased quantity, so
the reloaded stock is kept. A row whose name is new is inserted with
`POST /api/product`, using the row's Stock as its starting stock because the
invoice could not move stock for a product that did not exist yet.

1. `InvoiceSection.collectInvoice()` skips untouched rows and validates names,
   prices and counts, including the invoice type.
2. `saveInvoiceBackend(invoice)` sends one JSON object to `POST /api/invoice`.
3. `handleInvoices` decodes it with `decodeInvoice` and calls
   `Store.SaveInvoice`.
4. `SaveInvoice` computes the total, reverses the old stock effect when
   updating, applies the new quantities in the type's direction, writes the
   header and items in one transaction, and reads the stored invoice back.
5. On a purchase invoice, `saveNewSupplier()` saves a new supplier name and
   telephone through the entity API.
6. `syncPurchaseProducts()` saves or updates the product records behind the
   purchase rows.
7. The screen remembers the returned id, shows the saved type and id, and
   reloads product stock. Saving again updates that invoice instead of adding
   another.

---

## 6. Endpoint reference

```powershell
# health
curl.exe http://localhost:8080/api/health

# all customers
curl.exe http://localhost:8080/api/customer

# search products for "apple"
curl.exe "http://localhost:8080/api/product?q=apple"

# insert one customer
curl.exe -X POST http://localhost:8080/api/customer `
  -H "Content-Type: application/json" `
  -d '{"name":"New Customer","phone":"09120000000"}'

# update customer 101 (only the phone changes)
curl.exe -X POST http://localhost:8080/api/customer `
  -H "Content-Type: application/json" `
  -d '{"id":101,"phone":"09000000000"}'

# save an invoice with two items
curl.exe -X POST http://localhost:8080/api/invoice `
  -H "Content-Type: application/json" `
  -d '{"type":"sale","customerName":"New Customer","customerPhone":"0912","items":[{"productName":"Apple","price":10,"quantity":3},{"productName":"Pear","price":2.5,"quantity":2}]}'

# list invoices, then delete one
curl.exe http://localhost:8080/api/invoice
curl.exe -X DELETE http://localhost:8080/api/invoice/1
```

| Status | When |
|---|---|
| 200 | success |
| 204 | CORS preflight (`OPTIONS`) |
| 400 | empty, invalid, `null`, empty-array or invalid invoice body |
| 404 | unknown entity or invoice |
| 405 | method not allowed for that path |
| 413 | body larger than 1 MiB |
| 500 | database failure (details only in the server log) |

---

## 7. Tests

`go test ./...` runs:

- `internal/database/database_test.go` — seeding, insert/merge, search escaping,
  persistence across reopen, schema consistency and value conversion.
- `internal/database/invoice_test.go` — invoice insert/update/delete, totals,
  validation, newest-first listing and persistence across reopen.
- `internal/server/server_test.go` — health, list/search, single and array
  saves, 400/404/405/413 paths, static files, CORS and security headers.
- `internal/server/invoice_test.go` — invoice save/list/get/update/delete,
  400/404/405/413 paths and the empty-list shape.

Each test opens its own database in `t.TempDir()`, so `shop.db` is never
touched.

---

## 8. Things that are easy to miss

- **Invoices are documents.** `invoices` and `invoice_items` keep a snapshot of
  the product name and price, so editing a product never rewrites an old
  invoice. The server computes the total; the client cannot set it.
- **Ids are numbers.** SQLite `INTEGER` leaves Go as `int64` and arrives in
  JavaScript as a number, so `record.id` comparisons are safe.
- **`product.supplier` is text**, not a foreign key to `suppliers`. It is a
  name, exactly as the original mock had it.
- **The API is stateless.** No sessions, no auth, no cookies. It is a local
  development backend; put authentication in front of it before exposing it.
- **`shop.db`, `shop.db-wal` and `shop.db-shm`** are created next to the Go
  files. Delete them to get the seed data back on the next start.
