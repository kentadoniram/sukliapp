# Sukli architecture

Technical specification of SukliApp as of v16.98. For what the app does see `README.md`; for what changed when see `CHANGELOG.md`. Facts here were checked against the code; where something is only a convention it says so.

## 1. Design constraints

- **Local-first.** All data is one JSON object in the browser (IndexedDB). Nothing is required from a server. Sync and backup are optional extras.
- **No build step.** Plain HTML, CSS and native ES modules (`<script type="module">`). No bundler, no framework, no npm dependencies in the app. Deploying means copying the folder to any static host.
- **Offline.** A service worker keeps a copy of every file.
- **No hard-coded duplicates.** Shared values live in one module each (`time.js`, `taxrates.js`, `palette.js`, `config.js`, `basics.js`, `interestmath.js`) and UI is built from `components.js`. Tests ratchet these counts so they only go down (section 11).
- **No AI service.** "Learning" features are small statistical models that run on the device (section 8).

## 2. Runtime overview

```
index.html ──► js/app.js (shell: boot, router, tab bar)
                 │  imports every screen module and registers its click actions
                 ├─ js/core.js      data store, money maths, undo      ◄── all modules read/write through get() / commit()
                 ├─ js/screens.js, views.js, accpage.js, invest.js ...  screens return HTML strings
                 ├─ js/entry.js     the add / edit sheet
                 ├─ js/ui.js        ACT registry, sheet(), toast(), esc(), ic()
                 └─ js/components.js  button, seg, toggle, field, popBox, card ... (HTML-string helpers)
sw.js ── offline cache          config.js ── optional Supabase URL and key
```

Screens are **functions that take the database and return an HTML string**. There is no virtual DOM and no component state outside the database and a few `ui` objects (current month, filters). Interaction is by delegation (below).

## 3. Application entry points

| Entry point | File | Purpose |
|---|---|---|
| Page | `index.html` | Empty `<main id="view">`, `<nav id="tabs">`, loads `design.css`, `styles.css`, `js/app.js` |
| App boot | `js/app.js` (async `boot()`) | Starts everything (section 4) |
| Service worker | `sw.js` | Registered by `app.js` on https or localhost; cache name `sukli-v<major>.<change>` |
| Manifest | `manifest.webmanifest` | Installable PWA (icons in `icons/`) |
| Config | `config.js` | `CONFIG.supabaseUrl` and `supabaseKey` (public by design) |
| Console handle | `window.sukli` | `{ get, commit, openEntry, ui, balancesNow }`, used by tests and for debugging |
| Routes | URL hash, `#/<route>` | `home, ledger, review, accounts, reports, settings, calendar, budget, cashflow, categories, accountset, outlook, bin, analytics, invest, debts, owed, reimburse, savings, spend, trips, styleguide, modelguide, modelslab, rates` (table `routes` in `app.js`; unknown hash falls back to `home`) |
| Tab bar | `TAB_DEFS`, `tabIds()` in `screens.js` | Bottom tabs, with the round **+** button in the middle; Investments swaps in its own bar (`invnav.js`) |
| Events | `sukli-render`, `sukli-latest` (window) | Ask the shell to redraw / jump to the latest month with data |
| Version | `js/version.js`, `tools/bump_version.py` | `major.change.base.MMDD`, shown in Settings |
| Tests | `run-all-tests.sh`, `tests/*`, `qa/run_qa.py` | Section 9 and 10 |
| DB setup | `supabase.sql` | Table, row-level security and trigger for cloud sync |

## 4. Boot sequence (`app.js`)

1. `initAppearance()`, `initIconStyle()`, `autoEnhance()` (theme, picture style, shared pickers).
2. `await load()` reads the database from IndexedDB (falls back to `localStorage['sukli-db']`, then to an empty database) and fills in missing settings.
3. `handleOAuthReturn()` (Supabase redirect), `runInterest()` (posts interest, Earn and debt interest for days that passed), loan sweep, token seeding, address back-fill after 6 s.
4. `initBackup()`, `showLatest()` (if this month has nothing, open the latest month with data).
5. `subscribe(...)`: every committed change queues one redraw (`requestAnimationFrame`) and schedules Drive sync, cloud sync and interest re-work.
6. `render()`: picks the route from the hash, calls the screen function, writes `#view` only if the HTML changed, redraws the tab bar, restores scroll, binds Ledger / Settings handlers. First run (no accounts, no entries) shows the welcome screen instead.
7. Later: Quick Glance, cloud init, live rates, gestures, bin purge, undo history load, timers (every minute for Earn; at 23:55 for interest), visual-viewport handling for the phone keyboard, service worker registration, persistent-storage request.

## 5. Rendering and interaction model

- **Draw.** `render()` compares the new HTML with the last one and leaves the page alone if equal (no flash). `morph.js` `patchHtml(el, html)` updates an element while keeping the parts that did not change (used where a full redraw would steal focus or restart an animation).
- **Actions.** Buttons carry `data-act="name"` plus `data-*` values. `ui.js` has one document click listener that looks the name up in the exported `ACT` object. A module registers handlers with `ACT['name'] = (el, e) => ...`. Hand-written `onclick` is not used.
- **Sheets and boxes.** `ui.js` `sheet(html, opts)` is the bottom sheet; `components.js` `popBox`, `box` build the small windows (title, hint, Done, Remove). `toast()` shows messages with optional Undo.
- **Pickers.** Every `<select>` is wrapped by `picker.js` (`enhanceSelect`, `enhanceAll`): a button that opens a list. Searchable account picker (`acctpicker.js`), currency picker (`curpicker.js`, `openCurrencyPicker`), date picker (`datepicker.js`), calculator window (`calcwin.js`, `calc.js`: no `eval`).
- **Components** (`components.js`): `button`, `seg`, `toggle`, `segChoice`, `field`, `textField`, `areaField`, `selectField`, `tabs`, `card` (designs flat / raised / tint / hero, `CARD_KINDS`), `statTile(s)`, `listRow`, `sectionBlock`, `sectionTitle`, `rowHtml`, `areaSwitch`. They return HTML strings that use classes from `styles.css`.
- **Data-driven styles** (a bar width, a category colour) go through `dyn.js`, not inline strings spread across files.
- **Simple / Advanced mode.** `appMode(db)` (`settings.mode`). `body.simple` hides advanced pages and changes the paper colours. `tabhelp.js` adds beginner help in Simple mode.
- **Hidden features.** `features.js` `REMOVED_UI` (true when `localStorage['sukli.legacy']==='1'`) switches the removed Settings sections back on; see `docs/REMOVED-FEATURES.md`.

## 6. Data layer (`js/core.js`)

### 6.1 Shape

```
db = {
  v: 1,
  settings: { base:'PHP', home:<display currency>, rates:{}, live:..., mode, curDec, excludeGroups,
              cloud:{url,key,email,auto}, binDays:30, deviceId, ... },
  accounts:   [ { id, name, cur, type, exchange?, wallet?, openDate?, ... } ],
  categories: [ { id, group, name, kind } ],
  txs:        [ { id, kind:'expense'|'income'|'transfer', date, acct, toAcct?, amount, toAmount?,
                  cur, fx, cat, name, tags, items?, fee?, memo?, deleted?, updatedAt ... } ],
  budgets: [], goals: []        // other collections (people, merchants, trips picks...) live in settings or on records
}
```

- **Every record** has `id` (`uid()`, UUID) and `updatedAt` (ms). Deletes are soft (`deleted: true`; the bin lists them; `live(arr)` filters them out). Merging two devices keeps the newer `updatedAt` per id.
- **Currencies.** `BASE` ('PHP') is the ledger currency: each entry stores `fx` as ledger-per-unit at the time, so history never changes. `HOME` (`settings.home`) is the currency totals are shown in. Crypto amounts are stored with 9 decimals (`qtyR`, `toRaw` / `fromRaw` for exact integer maths, `unitDec`).
- **Balances** are derived, never stored: `deltaFor(tx, accountId)` is the one rule for what an entry does to an account (a `memo` entry, such as realised trading profit, counts in reports but never in a balance). `finance.js` builds history, net worth, interest and credit-card logic from it.
- **Entry items.** A split entry carries `items[]` (`n`, `amt`, `cat`, optional `wd` whole-bill discount, `tax`, and for shop-price entries `sp` the shop-currency line and `so` the inputs, so editing restores the typed ¥ prices). Parts are shared with `allocateProportional` (`basics.js`, largest remainder) so they add up exactly to the posted amount.

### 6.2 Reading and writing

- `get()` returns the live object. `commit(mutator)` runs the mutator, repairs route names, recomputes `HOME`, schedules a write 150 ms later, records an undo step and notifies subscribers (which redraw). `commitQuiet` does the same without redrawing (text boxes). `flush()` forces the write. `replaceAll(next)` swaps the whole database (restore, import).
- **Persistence.** IndexedDB database `sukli`, store `kv`, key `db`; a copy in `localStorage` is used only if IndexedDB fails. Undo history is saved under its own key (`undoLoad`).
- **Undo / redo.** Snapshot-based (`undoPartsOf`), merged when changes come within 800 ms; `undoui.js` has the menu and window.

## 7. Module map (`js/`, 143 files)

| Area | Modules |
|---|---|
| Shell and UI kit | `app, ui, components, picker, acctpicker, curpicker, datepicker, calc, calcwin, morph, dyn, gestures, feedback, icstyle, appearance, palette, caticons, pictures, picsettings, platicons, welcome, tabhelp, glossary, styleguide` |
| Data and maths (pure) | `core, basics, time, config, taxrates, stats, interestmath, interest, finance, debtplan, loancalc, tradecalc, tradefacts, realizedpnl, spotpnl, reimbkeep, paymath, safe, safety, goaltx, goalcheck, textnorm, simgraph` |
| Entry | `entry` (add / edit sheet, category picker, add-many), `entryview` (read-only view), `splitbill` (shared bills as one bill with linked shares), `label`, `tags`, `merchants, merchantpick, merchantset, pasmomerch`, `people`, `paycompare` (card conversion check), `fxview, rates, ratecompare` |
| Screens | `screens` (Home, Transactions, Review, Accounts, Reports, Settings), `views` (menu, Calendar, Budget, Cash flow, Categories), `accpage, acctset, analytics, insights, glance, quick, worth, notify, bin, inputlog, bulkedit, catorg, catsuggest, budgetsetup, undoui, backup, backupfolder` |
| Debts and savings | `debts, loans, loanwizard, owed, reimburse, borrowing, savings, earnedsofar` |
| Investments | `invest, invnav, investdetail, market, platform, tokens, tokenperf, trades, tradereview, internal, futures, earn, earnui, cryptoloan, cryptoloanui, xferview` |
| Receipts and Japan | `receipt` (text to merchant, date, total, items), `scan` (photo to text), `receiptimg`, `itemcat, jpgloss` (Japanese item names to romaji and English), `walletscan, walletparse, daytrip, stations, route` (Pasmo / Suica), `geo, loc, mappick` (optional location) |
| Learning and statistics | `predict` (category guesser), `catsolve, spendgroups` (Spending by group), `habits, trips, dailyneeds, yearly` (Trips and Events), `unusual, worth, mlkit, modelslab, modelguide, modeldocs, prob, probview, rolling, itemsolve` |
| Sync and import / export | `cloud` (Supabase), `drive` (Google Drive), `importer` (Bluecoins CSV), `sukliCsv` (Sukli's own CSV), `features` |
| Meta | `version`, `timezone` |

`modeldocs.js` documents each model (purpose, formulas, parameters, limits) and is shown in Help; its entries are written from an audit of the code.

## 8. Learning and estimation models

All run locally and are suggestions only; none changes a saved entry, category or budget.

| Model | Files | Screen |
|---|---|---|
| Category guesser (words learned from your history) | `predict.js` | New Entry |
| Category guess by meaning, basket and name hints (word list, history first) | `semcat.js` | New Entry |
| Category spending estimate (counts by group plus totals, bootstrap ranges) | `catsolve.js`, `spendgroups.js` | Count by Group (13.20), Spending by group |
| Habit learning (home currency, daily baseline, trip and event windows) | `habits.js`, `trips.js`, `dailyneeds.js` | Trips and Events (13.23), Daily Needs on Budget, Home usual |
| Unusual spending, Worth Knowing, Quick Question | `unusual.js`, `worth.js`, `quick.js` | Home, bell |
| Forecast models, statistics kit | `mlkit.js`, `stats.js`, `rolling.js`, `prob.js` | Outlook, Models Lab |
| **Item price solver** | `itemsolve.js` | **None.** Maths and tests only. Only its `parseQty` is imported (by `spendgroups.js`); `solveShop` is not called by any screen (checked in 16.33 and again in 16.98) |

## 9. Folder structure

```
/                         index.html, styles.css, design.css, sw.js, manifest.webmanifest, config.js,
                          supabase.sql, run-all-tests.sh, README.md, ARCHITECTURE.md, CHANGELOG.md, LICENSE-font.txt, LICENSE-nunito.txt
js/                       143 ES modules (section 7)
fonts/                    Schibsted Grotesk, Nunito (woff2)
icons/                    PWA icons
vendor/                   leaflet/ (maps), ocr/ (Tesseract.js, English and Japanese data), coins/ (token SVGs)
docs/                     DESIGN_AUDIT.md, DESIGN_AUDIT_ARCHIVE.md, REMOVED-FEATURES.md
tests/                    per-feature tests (section 10)
qa/                       whole-app QA suite (section 11)
tools/bump_version.py     raises js/version.js `change` and renames the sw.js cache to match
STATUS.md, sukli-prototype-notes.md, CHANGES-v12.txt, "Sukli Plan Item Prices.md"   historical notes and plans
```

`vendor/` is in the GitHub repo (the sandbox copy is synced from it); without it the app still runs but has no maps, OCR or coin icons.

**Styles.** `design.css` holds the tokens (`:root` colours, sizes, card tokens, light / dark through `:root[data-theme]`, Simple and Advanced paper colours); `styles.css` uses them for every component. Raw hex colours outside `:root` are ratcheted to zero. `qa/style_snapshot.py` saves and compares hashes of computed styles to prove a CSS clean-up changed nothing (same-day only, because some values depend on the date).

**Offline cache.** `sw.js` lists every file in `FILES` and installs them one at a time (one missing file does not stop the rest). Fetches are network-first with a cache fallback after 2.5 s (0.4 s on a bad connection). A new module must be added to `FILES`; `qa/system/sys_static.mjs` fails if one is missing, or if the version and cache name disagree.

## 10. Test setup (`tests/`)

- **Pure-logic node tests** (`tests/*-test.mjs`, 29 files): run with `node tests/<name>.mjs [Transactions.csv]`. They import modules directly; `nodeenv.mjs` stubs `document` / `window` so modules that pull in `ui.js` load. Examples: `alloc-test` (proportional allocation), `catsolve-test`, `habits-test`, `itemsolve-test`, `interest-test`, `loan-test`, `tax-test`, `trade-test`, `export-compat-test`, `receipt-test`, `time-ratchet-test` (no raw `864e5`-style time literals outside `time.js`).
- **Browser tests** (`tests/ui_test*.py`, 226 files): Playwright (Chromium, Python). Each starts its own browser against `http://localhost:8123/` (service workers blocked), imports `Transactions.csv` or builds accounts with `core.js` in the page, drives the real screens, prints `PASS` / `FAIL` lines and a final `SUMMARY n / n`. Named by feature or version (`ui_test_v16_98.py` is the shop-price discount save bug). Run with `PYTHONPATH=tests:.` so `pkhelp` can be imported.
- **`tests/pkhelp.py`**: `patch()` makes `page.select_option` work on selects hidden behind the shared picker; `choose`, `open_menu`, `open_all` helpers. `invnavhelp.py` and `hover_sweep.py` help the Investments and hover checks.
- **Guard-rail tests.** `ui_test_component_rules.py` counts hand-written `<button`, `<label class="field`, hex colours and card-like rules against baselines that may only go down, and checks every `var(--x)` used in CSS is defined.
- **Fixtures.** `tests/fixtures/*.json`, `tests/receipts/` (receipt photos). Retired tests that no longer apply are kept in `tests/retired/` with the reason in its README.
- **Data.** The sample file is the author's Bluecoins export, default path `/home/claude/Transactions.csv` (not in the repo). Tests that need it are skipped by `run-all-tests.sh` when it is absent.
- **Known soft spots.** `glance-test.mjs` and `ui_test_v15_50_glance.py` depend on today's date and can fail without a real bug; under heavy parallel load a few browser tests time out and pass when re-run alone.

How to run:

```
./run-all-tests.sh [csv]                          all node tests, then every ui_test*.py, one SUMMARY line
python3 -m http.server 8123 &                     needed for any single ui_test
PYTHONPATH=tests:. python3 tests/ui_test_v16_98.py
node tests/alloc-test.mjs
```

## 11. QA procedures (`qa/`)

`python3 qa/run_qa.py [suite] [--quick] [--full] [--update-golden] [--csv path]` starts a server on 8123 if none runs, executes each script (a failing one is re-run once; a pass on the second go is reported as *flaky*), and writes `qa/reports/latest.md` plus a dated `.md` and `.json`. Exit code 1 means a failure.

| Suite | Script | Checks |
|---|---|---|
| integration | `ledger_integrity.mjs`, `roundtrip_and_trades.mjs`, `interest_audit.mjs`, `summary_audit.mjs`, `idempotency.mjs`, `semcat.mjs` | Every balance, history and net worth re-derived with plain loops; money conserved by transfers; export / import round trips; seeded random buy / sell sequences obey average-cost identities; interest recomputed independently |
| system | `sys_static.mjs`, `sys_every_screen.py` | Imports resolve and are exported; cache lists every module; version and cache name agree; every screen opens in Theme 1 / dark / Legacy / 320 px with biggest text / Simple / tablet / empty app, with no script errors, 404s, `NaN` / `undefined` text or sideways scroll |
| e2e | `e2e_money_workflows.py`, `e2e_idempotency.py` | Add / edit / delete / restore / undo with balances checked by hand; buy and sell through the Trade form; wipe and restore a backup; CSV export into a fresh app |
| regression | `golden_numbers.mjs` + `golden.json` | Key figures from the sample CSV; `--full` also re-runs all of `tests/`; `--update-golden` after you have verified a change |
| performance | `perf_node.mjs`, `perf_browser.py`, `perf_budget.json` | Heavy calculations at 3,000 and 20,000 entries; cold load, import, screen draw, scroll freezes, memory. Budgets are about 10x the sandbox measurements |
| selftest | `run_qa.py selftest` | Breaks a temporary copy of the app on purpose to prove the checks can fail |

Idempotency (`idempotency.mjs`, frozen clock, 31 checks; `e2e_idempotency.py`, 10 checks) proves that doing a migration, repair, import, merge, restore, restart or Save twice has the same effect as doing it once.

QA does not cover real-device behaviour (iOS keyboard, camera, location, notifications, Google sign-in, live rates, map tiles) or whether a number is right for real money beyond what is re-derived. Use it now and then and before a big release; use `tests/` while building.

## 12. Integrations and privacy

| Service | Used for | When |
|---|---|---|
| Supabase (`cloud.js`, `supabase.sql`) | Optional sync: one row per record in `records(user_id, coll, id, data jsonb, updated_at)` with row-level security; newer `updatedAt` wins | Only after you sign in |
| Google Drive `drive.appdata` (`drive.js`) | Optional daily backup, 14 snapshots | Only after you set a client ID |
| open.er-api.com, CoinGecko (`rates.js`) | Live exchange rates and coin prices | When live rates are on |
| OpenStreetMap Nominatim and tiles (`geo.js`, `mappick.js`) | Address of a saved point; map pictures | Only when you use location or open the map |
| Tesseract.js in `vendor/ocr` (`scan.js`) | Receipt photo to text, in the browser | On scan; nothing is uploaded |

## 13. Release procedure used in this repository

1. Change code; add or update a test (`tests/ui_test_v16_N.py` for UI fixes).
2. `python3 tools/bump_version.py` (or edit `js/version.js` and the `sw.js` cache name together).
3. Add the entry to `CHANGELOG.md` (and the "Latest changes" list in `README.md` if it is one of the newest).
4. Run the node tests and the browser tests (`./run-all-tests.sh`); re-run any flaky failure alone.
5. Zip only the files changed since the previous zip, keeping paths; copy the same files into the GitHub clone, commit `v16.N`, push to `main`.
