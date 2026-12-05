# EditManageShop - Diagrams

Mermaid sources and rendered SVG files for the project documentation.

| Source | Diagram |
|---|---|
| `01-context-dfd.mmd` | DFD Level 0 - Context Diagram |
| `02-level1-dfd.mmd` | DFD Level 1 - Main Processes |
| `03-use-case.mmd` | Use Case Diagram |
| `04-class-diagram.mmd` | Class Diagram |
| `05-sequence-add-customer.mmd` | Sequence - Add Customer |
| `06-navigation-map.mmd` | Screen Navigation Map |
| `07-erd.mmd` | Entity Relationship Diagram |
| `08-module-dependencies.mmd` | Module Dependencies |
| `09-backend-request-flow.mmd` | Backend Request Flow |
| `10-api-contract.mmd` | API Contract - JS Functions to Endpoints |
| `11-database-functions.mmd` | Storage Layer - Function Map |
| `12-sequence-save.mmd` | Sequence - Save Records |
| `13-sequence-search.mmd` | Sequence - Search Records |
| `14-schema-mapping.mmd` | Database Schema and JSON Mapping |
| `15-invoice-save.mmd` | Sequence - Save Invoice |

## View

Open `diagrams.html` in a browser. It is self-contained: Mermaid is stored in
`vendor/mermaid.min.js`, so it works without internet.

## Export

Every diagram has a **Download SVG** button. The `svg/` folder already contains
rendered copies.

To refresh every SVG at once (uses headless Edge or Chrome):

```
node render.mjs
```

- Word: Insert > Pictures, or drag the `.svg` file in.
- Visio: Insert > Pictures, or drag the `.svg` file onto the page.
- draw.io / diagrams.net: File > Import, or paste the `.mmd` source.

## Edit a diagram

1. Edit the `.mmd` file.
2. Run `node build.mjs` in this folder to rebuild `diagrams.html`.
3. Run `node render.mjs` to refresh the SVGs in `svg/`.
4. Reload `diagrams.html`.

## Notes and assumptions

- Diagrams `09` to `15` document the Go backend (`cmd/editshop/main.go`, the
  `internal/server` HTTP layer and the `internal/database` storage layer) and
  `app/js/api.js`. See `../backend-guide.md` for the written explanation.
- Invoices are persisted in `invoices` and `invoice_items`. Each item keeps the
  product name and price as a snapshot, so later product edits do not rewrite
  an old invoice.
- `product.supplier` is a **name string**, not a foreign key. The ERD
  relationship is logical, not enforced by the code.
- Add / View / Search / Edit pages are **factory functions**, not classes. The
  class diagram shows the classes they create.
- The DFDs (`01`, `02`) show data stores D1-D4 as abstract stores. They are now
  `products`, `customers`, `suppliers`, and `invoices` + `invoice_items` in
  `shop.db`.
