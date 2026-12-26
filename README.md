# VyaparKit

A small, local-first web toolkit for Indian shops, students and independent sellers. Build a quotation, keep a lightweight stock list, and print SKU labels using one no-account interface.

## Run

Requires a modern browser. Clone/download this repository, then serve the folder locally using Python 3:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000/>. No dependencies, setup fees, account, or network requests are needed beyond serving the included files. Static hosts (e.g. a GitHub Pages deployment) can also serve the files unchanged.

## Features

- **Quotations:** add fractional quantities (up to three decimals), INR unit prices and configurable per-line GST rates. Load product defaults from your stock list. Print on A4 / save PDF or copy the quote as plain text.
- **Stock:** add/edit/delete uniquely coded products, filter by SKU/name, import or export a comma-separated list. Import first validates the entire file and asks before replacing the list. Stock is not automatically reduced by quotations (this is not a billing system).
- **SKU labels:** select one stock product, choose up to 60 copies, optionally show its pre-tax price, and print a sheet of readable text labels. No barcode is implied.
- **Local persistence:** entries are stored in the browser's localStorage on the same origin. There is no server-side database. Data is not synced between devices; it may be removed by clearing browser storage. Don't enter confidential data on shared devices.

### CSV example

```csv
sku,name,quantity,price,tax
DEMO-001,Sample notebook,12,45.50,0
DEMO-002,Sample item,3.25,110.00,18
```

All values above are fictional examples, with illustrative tax rates only. Headers may be in any order; product names can contain quoted commas and double quotes. Export quotes fields and protects potential spreadsheet formulas by prefixing an apostrophe to formula-like names (reversed on import). Import limit: 1 MB, 1,000 rows. Export current stock before imports. Quotation drafts and stock lists remain independent.

### GST arithmetic

All supplied prices are before GST. Choose the tax percentage yourself; the tool does not determine applicable tax classifications/rates or provide tax/compliance advice. The arithmetic first rounds quantity × unit price to paise, computes GST on that rounded amount and rounds GST to paise, then sums each line. The document is a **quotation, not a GST tax invoice**. It does not handle tax segregation, discounts, e-invoicing, accounting, billing records or inventory adjustments.

## Tests

```sh
node --test
```

Node 18+ is enough. Pure logic tests cover arithmetic, rounding, validation, CSV round trips and malformed files. Open the app and try adding a stock item, loading it into a quotation, refreshing to verify retention, and opening the label workspace.

## Contribute

Issue reports and pull requests are welcome. Include reproduction steps, keep user data local, add tests for arithmetic/parser changes, and avoid committing actual customer data. For major feature requests, describe the intended workflow before changing persistence or tax math.

## License

MIT. See [LICENSE](LICENSE).
