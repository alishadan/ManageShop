# EditManageShop

A small shop manager for products, customers, suppliers and invoices.
The frontend is plain HTML, CSS and JavaScript; the backend is Go with SQLite.
The interface is available in English and Persian (Persian uses a right-to-left
layout).

## Requirements

- Go 1.26 or newer
- A modern browser

## Run

From the project root:

```powershell
go run ./cmd/editshop
```

Then open <http://localhost:8080>.

| Flag | Default | Meaning |
|---|---|---|
| `-addr` | `:8080` | HTTP listen address |
| `-db` | `shop.db` | SQLite database file |
| `-app` | `app` | folder that contains `main.html` |

For example:

```powershell
go run ./cmd/editshop -addr :9090 -db data/shop.db -app app
```

## Language

**SETTINGS** in the header, next to **HOME** and **ABOUT**, changes the app
language. English and Persian are available; Persian switches the whole
interface to right-to-left. The choice is saved in the browser under the
`editshop.language` localStorage key and is restored on the next start. No
server setting is involved, and the backend keeps answering in English.

All interface text lives in `app/js/i18n.js`. To translate a new string, add the
same key to the `EN` and `FA` dictionaries and render it with `t(key)`; values
may contain `{name}` placeholders. `tPlural(baseKey, count)` picks the `.one` or
`.other` variant.

## Build

```powershell
go build -o editshop.exe ./cmd/editshop
./editshop.exe
```

## Test

```powershell
go test ./...
```

The tests use temporary databases, so they never touch `shop.db`.

## Project layout

```
cmd/editshop/        entry point: flags, server lifecycle, shutdown
internal/server/     HTTP API, middleware, static file handler
internal/database/   SQLite storage: entities, invoices, schema, seed
app/                 frontend (HTML, CSS, ES modules, i18n)
doc/                 design notes, diagrams and the backend guide
```

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | health check |
| `GET` | `/api/{entity}` | list records |
| `GET` | `/api/{entity}?q=term` | search records |
| `POST` / `PUT` | `/api/{entity}` | save one record or an array |
| `GET` | `/api/invoice` | list saved invoices with their items |
| `GET` | `/api/invoice/{id}` | read one invoice |
| `POST` / `PUT` | `/api/invoice[/{id}]` | save or update an invoice |
| `DELETE` | `/api/invoice/{id}` | delete an invoice and its items |

`entity` is `product`, `customer` or `supplier`. JSON keys are camelCase
(`buyPrice`, `sellPrice`, `quantity`), while SQL columns are snake_case
(`buy_price`, `sell_price`, `quantity`).
Unknown entities or invoices return `404`; invalid or oversized bodies return
`400` or `413`.

An invoice body looks like this:

```json
{
  "type": "sale",
  "customerName": "New Customer",
  "customerPhone": "0912",
  "items": [
    { "productName": "Apple", "price": 10, "quantity": 3 }
  ]
}
```

`type` is `"sale"` or `"purchase"` and defaults to `"sale"` when omitted.
The server computes `total` and `createdAt`; sending `id` updates that invoice,
omitting it inserts a new one.

Opening **INVOICE** shows three choices: **Purchase Invoice**, **Sale Invoice**
and **View Invoices**. Sale invoices use the product's sell price and remove
stock; purchase invoices use the buy price and add stock. View Invoices lists
every saved invoice with its type; Open loads it back into the matching form.

On an invoice form, typing in a product name shows products whose names start
with that text. Choosing one fills the name and the product's sell or buy price,
depending on the form.

The purchase form shows one product record per row: Product name, Code, Buy
price, Sell price, Stock, Supplier, Dollar price, Expiry date, Production date
and Total. Choosing an existing product fills its saved details, and typing an
exact saved name fills them too; the user can still edit every field. Stock is
the quantity being purchased. Saving a purchase invoice adds that quantity to an
existing product's stock and updates the product's other fields. A product name
that does not exist yet is inserted after the invoice saves, using the row's
Stock as its starting stock.

On a purchase invoice, typing in the supplier name suggests saved suppliers.
Choosing one fills the supplier telephone with that supplier's saved number. If
the invoice is saved with a supplier name that does not exist yet, the app
creates that supplier with the entered telephone after the invoice is saved.

On the product edit screen, the search box and each row's Product name box also
suggest product names by prefix. Choosing a search suggestion runs the search.

## Data

`shop.db` is created on first run. Entity tables are seeded with sample rows
only when empty, so restarting the server keeps saved data. Invoices are stored
in `invoices` and `invoice_items`; their line items keep the product name and
price as they were when the invoice was saved. The database and build output
are ignored by git.

Products have a stock `quantity`. Saving a sale invoice subtracts each item's
quantity from the matching product; saving a purchase invoice adds it. Updating
an invoice first restores its old quantities and type effect, then applies the
new ones; deleting an invoice restores its quantities. Existing databases get
the stock and invoice-type columns automatically; an old invoice is a sale.

## Documentation

- `doc/backend-guide.md` — how the API and Go packages work
- `doc/description.txt` — feature and file overview
- `doc/design.txt` — layer and module design
- `doc/diagrams/` — Mermaid sources and rendered SVGs
