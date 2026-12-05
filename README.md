# 0h $hit — household budget app

A phone-first, single-page budgeting app: Safe to Spend until payday, budget, bills, shopping and price checks, meals, cars, home, utilities, subscriptions, debt, goals, family, reports, and workbook import/export. Everything ships as **one self-contained HTML file**.

## Layout

```
src/                 Source, concatenated in filename order into one <script>
  shell.html           Page shell: <head>, all CSS, and the /*__APP__*/ slot for the script
  01-core.js           Utilities: money (integer cents), dates, schedules, units, CSV, crypto, images
  02-schema.js         Record types (ENT), fields, modules, default categories
  03-store.js          IndexedDB storage, save/remove (sync fields), postTx, snapshots
  04-ui.js             Routing, header/nav, lists, forms, sheets, toasts, charts
  05-budget.js         Budget engine (Safe to Spend, obligations, forecast, afford), alerts, dashboard, budget screens, CSV bank import, monthly review
  06-modules.js        Shopping, price check, meals, cars/gas/mileage, repairs, inventory, utilities, subscriptions, advances, loans
  07-sync.js           Cloud sync (Claude artifact db), merge engine and conflicts, backup export/import, settings, passcode, quick add, first-run setup
  08-sample.js         Fictional sample household
  10-ext-budget.js     Feature pack: money moves, templates, paycheck splitter, bills tools, calendar (.ics), year view, cash envelopes, private money, approvals, comments
  11-ext-shop-meals.js Receipts (incl. reading photos with Claude), coupons, loyalty barcodes, wishlist, returns, best store, aisles, meal extras
  12-ext-car-home-util.js Tires, documents, car schedule, commute, recalls, home care, checklists, assets, meter readings, rate plans
  13-ext-more.js       Calculators, subscription/debt extras, goals, couples & kids, reports & taxes, glance, voice entry
  14-ext-alerts.js     Extra alerts
  15-mobile.js         Mobile improvements: gestures, quick expense, search, customizable Home, phone settings, trash, data health, light/dark
  16-workbook.js       .xlsx import/export (built-in zip + XML reader/writer, no library)
  99-boot.js           Startup
build.py             Builds dist/index.html (add --test for dist/test.html, which exposes internals for tests)
wb/build_wb.py       Builds the import workbook from schema.json (openpyxl)
schema.json          Field list exported from the app, used by wb/build_wb.py
dist/
  index.html           The app (what is published)
  0h-shit.html         Same app, for saving and opening outside Claude
  import-workbook.xlsx The blank import template (also built into the app; build.py embeds wb/0h-shit-import-workbook.xlsx)
tests/               Playwright smoke and feature tests (run against dist/test.html)
```

## Build

```bash
python3 build.py            # -> dist/index.html
python3 build.py --test     # -> dist/test.html (window.__t exposes internals)
```

Rebuild the workbook after changing fields:

```bash
python3 build.py --test
python3 tests/schema.py               # writes schema.json from the running app
python3 wb/build_wb.py                # -> wb/0h-shit-import-workbook.xlsx
python3 build.py                      # re-embeds the template in the app
```

## Test

Needs Python Playwright and Chrome (paths in the scripts point at /home/claude/hub/dist and /usr/bin/google-chrome; adjust for your machine).

```bash
python3 tests/smoke.py     # every screen and tab at phone size, no errors
python3 tests/flow.py      # money math, price check, afford, forms, export/import round trip
python3 tests/sync.py      # two-device sync, field merges, conflicts (mock cloud store)
python3 tests/feat.py      # feature packs
python3 tests/mobile.py    # gestures and phone interactions
python3 tests/wbtest.py    # workbook import (needs tests/filled.xlsx) and export round trip
python3 tests/theme.py     # light default, dark switch
python3 tests/tpl.py       # template download from setup, More and Settings; workbook export
```

## Running it

- **Inside Claude** (published artifact): data syncs privately between devices and people the page is shared with (Contributor or Editor), using the artifact `db` capability. Declared capabilities: `db` (rules: root read/write `interact`; `data/users/{self}` write `interact`), `user`, `downloads`, `sample` (images), `dictation`.
- **Anywhere else** (any static host or opened as a file): works fully offline-first on one device with IndexedDB; move data with backup files or workbooks. Cloud sync, receipt reading, voice entry and private money need Claude.

Money is stored as integer cents. Dates are local `YYYY-MM-DD` strings. Every record carries sync fields (`id`, `createdAt`, `updatedAt`, `updatedBy`, `deviceId`, `version`, `deleted`).

_Moved here from JORJ1989/split (tools/0h-shit). Open `index.html` or the GitHub Pages site._
