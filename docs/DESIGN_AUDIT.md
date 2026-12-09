# Sukli design and quality audit (updated 16.94, 2026-12-08)

How this file is organised: **A. Open items** (everything unfinished, most useful first), **B. Scoreboard** (the numbers the tests guard, measured now), **C. Completed work** (newest first, summarised), **D. Removed or replaced** (what was taken out, and why). Nothing from earlier versions was deleted: the full original text up to 16.74 is kept word for word in `DESIGN_AUDIT_ARCHIVE.md` (the "§" numbers below point to its sections).

## A. Open items and pending tasks

| # | Item | Where it stands (16.85) | Next step | Source |
|---|---|---|---|---|
| 1 | **Shared constants for time and compounding.** `864e5` is still written 55 times in `js/`; `/ 365` and `3600e3` are spread over many files; interest is compounded in six places with slightly different formulas | Done in 16.89 | `js/time.js` holds the constants; `compound` lives in the pure `js/interestmath.js` (re-exported by `interest.js`, so it has no import cycle); all six compounding sites call it. `tests/ui_test_component_rules.py`-style ratchet `tests/time-ratchet-test.mjs` blocks raw `864e5`, `36e5`, `3600e3`, `86400000`, `6e4` | §14 |
| 2 | **Shared helpers instead of copies.** `const num =` is copied in 18 files, `const sum =` in 18, plus `money`, `addDays` (4 different versions), `r8`, `r2`, `pct`, `round` | Done in 16.92 (except `pct`, `round`) | `js/basics.js` (`num`, `numNaN`, `sum`, `r2`, `r8`, `clamp`), `addDays` in `time.js`, `money`/`moneyR` in `core.js`; ratchet `tests/shared-helpers-test.mjs`. `pct` has 6 different meanings (percent text, a 0 to 100 number, a percentile) and `round` is used once, so they were left; renaming them (`pctText`, `percentile`) is the next step if wanted | §14 |
| 3 | **Tax constants.** Japan consumption tax 0.08 / 0.1 is typed twice in `receipt.js`; Crypto Loan limits (80 / 92 % LTV, 2 %, 3 days) live in `cryptoloan.js` | Done in 16.94 | `js/taxrates.js` (`TAX`, `TAX_PCT`) is read by `receipt.js`, `itemsolve.js` and the tax chips in `entry.js`; the loan limits (`LIMIT`, `LIQ_LTV`, `PENALTY_PCT`, `TERM_DEFAULT`) stay in `cryptoloan.js`, their one home, and the guide text reads them (`tests/alloc-test.mjs`, `ui_test_v16_94.py`) | §14 |
| 4 | **Theme and brand colours.** `appearance.js` (theme and colour presets) and `platicons.js` (exchange brand colours) still hold their own hex values; all other files already read `palette.js` | Done in 16.94 | `ACCENTS`, `THEME_COLOR` and `EXCHANGE_BRANDS` now live in `palette.js`; `appearance.js` and `platicons.js` hold no hex, and the "no hex outside `palette.js`" limit has no exceptions | §13, §14 |
| 5 | **Override layers.** Was: about 27 `v16.N` comment blocks in `styles.css` and 28 in `design.css`, `!important` 59, 91 selectors written twice in one file, 10 defined in both files | **Mostly done in 16.96.** 95 duplicated rules were folded by script into one block each (the later block's values win, exactly as the cascade had them), the 9 selectors defined in both files now live once in `styles.css`, and every `v16.N` tag was removed from the comments (the README keeps the history). Now: 14 selectors written twice in `styles.css`, 2 in `design.css` (the `:root` token layers), 1 in both files (`.coll`). `!important` is unchanged at 59 | Left on purpose: `.coll`, `.collrow`, `.collhead`, `.pierow .chev`, `.pielegend button` and the category tiles, where the order of the two blocks really changes the look. `!important` is tied to the action bar and `html.kb` rules and needs a visual test of every sheet | `qa/style_snapshot.py` takes the computed style of every element on 124 screens (4 looks x 31: every route, 6 Investments sections, 2 entry sheets) and `diff` proved the merge changed nothing visible. Run `save` before a CSS clean-up and `diff` after | §5, §13 |
| 6 | **Stat tile and section block on older screens.** `statTiles`, `listRow`, `sectionBlock` exist and Crypto Loan uses them; Earn, Debts and the Accounts rows still use their own classes. The Trade picker (16.83 / 16.84) and the new Performance card (`.perfsum`) added their own small rules in the same way | Partly done | Move Earn, Debts, Accounts rows and the Performance summary onto the shared components | §5.1, §13 step 8 |
| 7 | **Hover and focus check as a routine.** In 16.85 a sweep (`tests/hover_sweep.py`) found the drawer Scan button turning white on hover in light mode; it is fixed, and the sweep finds nothing else in light or dark, Theme 1 or legacy, on 12 screens. Only the drawer and the Scan menu are in the test suite so far | New in 16.85 | Add more screens to `ui_test_v16_85.py` (Settings, Calendar, entry form); run the sweep after any change to hover rules | 16.85 |
| 8 | **Tests by role, not by selector** (`aria-label`, role) so a restyle does not break them. 16.83 and 16.84 each broke 3 to 4 older tests that looked for `.tr-psec`, "YOU BUY" or "starts fully collapsed" | Not started | Prefer `data-` hooks and roles in new tests; convert the Trade and picker tests first | §5.5 |
| 9 | **Padding scale.** 101 distinct padding values (limit 105) | Low priority | Only by redesigning spacing per component (card, row, tile), not by snapping numbers | §5.4 |
| 10 | **Small leftovers, not re-checked since 16.66:** 3 inline `style="font-size:..."` in `styleguide.js`; 3 raw `<button` strings (against 769 `button()` calls); Home "Spent Each Day" card overlapping the card below it when there is no spending in the last 7 days | Unknown | Re-check each; fix or remove from this list | §7, §14 |
| 11 | **Speed.** Analytics at 20,000 rows draws in about 1.1 s (limit 2 s). Four tests are flaky under load and pass on rerun: `ui_test_v15_50_glance`, `ui_test_outlook_forecast`, `ui_test_v16_2_review_calendar_spend`, `ui_test_fee_asset_interest_dest_item_tax` (and now and then `ui_test_v15_38_invest`, `ui_test_v16_79_trade_futures`) | Watching | Make the waits in the flaky tests depend on the page, not on fixed timeouts | §14 |
| 12 | **Contrast as a routine.** 16.91 found text on the Market value card using a stray grey (`--ink2`) instead of the card's own subtitle token (3.2 to 1 in dark). The cause was a missing rule, not a bad token; the check was done by script over all 28 colours | New in 16.91 | Fold the screenshot-based contrast scan (text colour against the real pixels behind it) into `tests/hover_sweep.py` and run it on Home, Platform and Accounts cards |

## B. Scoreboard (measured on 16.85 with `tests/ui_test_component_rules.py`)

| What | Found (16.50) | Now | Limit (can only go down) |
|---|---|---|---|
| Distinct `font-size` values | 80 | **17** | 20 |
| Unused class names in the CSS | about 70 | **0** | 0 |
| Inline `style="..."` in `js/*.js` | 126 | **32** (all data-driven, built in `js/dyn.js`) | 34 |
| Distinct `padding` values | 146 | **101** | 105 |
| Hand-made label-and-figure `space-between` rules | 79 | **12** | 12 |
| `!important` | 59 | **59** | 59 |
| Selectors in both CSS files | 34 | **10** | 10 |
| Selectors written more than once in one file | 171 | **91** | 92 |
| Hard-coded px in margin, gap, padding | many | **0** | 0 |
| Hard-coded px in width / height / min / max | 334 | **0** | 0 |
| Hard-coded border widths, outlines, letter-spacing, grid, translate, blur, font shorthand, shadows, `rgba()`, z-index, durations, easing, offsets, px fonts | hundreds | **0 in every group** | 0 |
| Raw `border-radius` px | 110 | **0** | 0 |
| Hex colours outside `palette.js` (JS) and outside `:root` (CSS) | 257 / many | CSS **0**; JS only `appearance.js` and `platicons.js` (item A4) | allowance for those two |
| Hand-written buttons, field labels | 0 | **0** | 0 |

Everything else in the suite: 216 UI test scripts, `qa/run_qa.py --quick` 98 checks, `sys_static` 7/7.

## C. Completed work (newest first)

| Release | What was done | Detail |
|---|---|---|
| **16.85** | **Add Investment row:** "Home" and "Add investment" (and every other button in the Investments action rows) are one height (32 px, tokens `--h-32`) and centred on one line; the Home pill was 36 px and the button 28 px. **Hover:** the drawer's Scan button no longer turns white in light mode (the generic drawer link hover was winning over its fill; it now skips `.dscanbtn`). New `tests/hover_sweep.py` finds buttons whose contrast drops on hover | `ui_test_v16_85.py` |
| 16.84 | Trade: "You pay with" and "You buy into" are two rows; tiles, badges and picker rows smaller; picker has a collapsible section for this platform and a tree for other platforms. Subscript has no parentheses (`0.0₄1`). Performance card redesigned (Paid / Worth now / Gain, one row and one bar per asset) | `ui_test_v16_84.py` |
| 16.83 | Trade: Buy and Sell share one layout; "You pay with" is the same platform-first picker as the coin; every tree picker opens the levels that lead to its current choice | `ui_test_v16_83_trade_layout.py` |
| 16.82 | Pasmo and Suica reader fixes (Bus rows, "Transit" without "From", "…", overlapping screenshots) | not a design item |
| 16.81 | Add Asset redesigned to use the standard sections; platform switch rows show asset count and total; compact tiny-number format | `ui_test_v16_81.py` |
| 16.80 | Global two-decimal display (Settings toggle for full precision); platform switch blends with the background and has a larger chevron | `ui_test_v16_80_display.py` |
| 16.78 | Calendar selector in the same row as the platform selector; platform switch contrast fixed; Overall PnL clickable | `ui_test_v16_78_*.py` |
| 16.75 to 16.77 | Investments tweaks (Update price, no flashing on Home, Overview without a Record button) | README |
| 16.74 | **Step 1 of the design plan finished:** every remaining typed number in the design became a token (border and outline widths, focus offsets, letter-spacing, grid and flex sizes, translate, blur, font shorthand, inline px). Six screens compared before and after, light and dark, at 320 and 402 px: pixel-identical except one clock digit | archive §15 |
| 16.66 | Full audit of formulas and repeated code (produced items A1 to A3 and A10) | archive §14 |
| 16.65 | Steps 3 to 8: overlay, layer, motion and offset tokens; px fonts to `--fz-N`; shared `statTile`, `listRow`, `sectionBlock`; Crypto Loan rebuilt on them; one `v16.N` block folded | archive §13 |
| 16.63 | Steps 1 and 2: 50 `--box-N` size tokens (334 to 30 hard-coded sizes); hex in `core`, `invest`, `trades`, `screens`, `receiptimg`, `scan`, `styleguide` moved to `palette.js` | archive §12 |
| 16.62 | Re-measure after Crypto Loan; the plan to remove hard-coding written (8 steps, in order of payoff) | archive §10, §11 |
| 16.59 | Shadows are tokens (`--sh-*`, `--ring-*`); a test fails if a rule writes its own shadow | archive §9 |
| 16.58 | One plain switch design removed (60 rules); two remain on purpose: sliding `.t1seg` and pill `.segm` | archive §8 |
| 16.57 | Standardisation: 153 duplicate rules merged (102 skipped on purpose), spacing, borders and shadows snapped to tokens | archive §7 |
| 16.55 | Font sizes 80 to 16 values; 48 dead classes deleted; static inline styles became classes and the rest go through `dyn.js`; padding snapped to the scale; radii to the scale; one rule for label-and-figure rows; **bottom action bars** unified as floating pills; **scroll position** kept when a pop-up redraws (`keepScroll()`) | archive §2 to §4 |
| 16.51 | First audit (measured on the 16.50 code), written to this file | archive §1, §5, §6 |

## D. Removed or replaced

* 16.58: the plain `.seg` switch and its size variants (60 CSS rules).
* 16.57: 153 duplicate CSS rules merged into the rule that already won.
* 16.55: 48 unused class names and their rules; full-width bottom bars (replaced by floating pills); odd font steps (12.5, 13.5, 15, 17, 19, 22, 26, 32, 34) folded into the nearest step, so a few headings became 1 to 2 px smaller.
* 16.65: the v16.37 Tax / Discount row flex rules (all overridden by later grid rules).
* 16.85: the generic hover on the drawer's Scan button (now excluded); no other rule removed.
* Roadmap entries that moved: "Fold the v16.N blocks" (old plan step 7) and "shared stat tile" (old step 8) are now items A5 and A6; "box sizes", "scrim tokens", "layer scale", "motion tokens", "position offsets" (old steps 1, 3 to 6) are finished and listed in C.
