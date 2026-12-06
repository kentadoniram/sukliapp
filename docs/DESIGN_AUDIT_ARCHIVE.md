# Sukli design and quality audit: full record up to 16.74 (archive)

> This is the complete, unedited text of `DESIGN_AUDIT.md` as it stood after 16.74, kept so no earlier record is lost. The working file is `DESIGN_AUDIT.md` (open items first, finished work summarised); it points here for the detail. Section numbers below are the ones the summary cites.

# (original title: Sukli design and quality audit, updated 16.65)

History: first measured on the 16.50 code (audit written in 16.51), cleaned up in 16.55, bottom action bars unified in 16.55. Numbers come from `tests/ui_test_component_rules.py` (the ratchets) and a quick count script run on `design.css` + `styles.css` + `js/*.js`.

## 1. Scoreboard

| What | 16.50 (found) | 16.55 (now) | Ratchet (can only go down) |
|---|---|---|---|
| Distinct `font-size` values | 80 | **16** (scale: 10, 11, 12, 13, 14, 16, 18, 20, 24, 30, 40, 46, plus `inherit`, the iOS-zoom guard and two `clamp()` headings) | 20 |
| Class names in the CSS that nothing uses | about 70 | **0** (21 names look unused but are built in JS at run time: `nf-*`, `pvf-*`, `pkh0-2`, `ui-card--*`; they are exempt) | 0 |
| Inline `style="..."` in `js/*.js` | 126 | **32**, all data-driven (bar widths, category colours, marker positions); one helper module `js/dyn.js` builds them | 34 |
| Distinct `padding` values | 146 | **101**, written with the `--sp-0` to `--sp-10` scale | 105 |
| Hand-made label-and-figure `space-between` rules | 79 | **11** (two shared definitions; what is left are button-reset rows and grid layouts that need their own rule) | 12 |
| Raw `px` `border-radius` values | 110 values (45 distinct) | **0**, all use `--r-xxs` to `--r-pill` | 0 |
| `!important` | 59 | 59 (not touched) | 59 |
| Selectors defined in both `styles.css` and `design.css` | 34 | **10** (16.57: was 77 after 16.55) | 10 |
| Selectors written more than once in the same file | not counted (171 in `styles.css`) | **90** (16.57; the rest have another rule between them that changes the same property, so merging would change the look) | 92 |
| Hard-coded px in margin, gap, padding | many | **0**, all `--sp-N` | 0 |
| Hard-coded 1px/2px border widths | 140+ | **0**, `--bw` / `--bw-2` | 0 |
| Distinct hard-coded shadow values (box-shadow, text-shadow, drop-shadow) outside the token blocks | 56 | **0** (v16.59: all are tokens: `--sh-*`, `--ring-1..4` with `--ring-c`, `--ic-sh-*`, `--fx-*`) | `ui_test_component_rules.py` |
| "v16.N" override blocks appended to `design.css` | 19 | 28 | none yet |
| Hand-written buttons, field labels, raw hex colours | 0 | 0 | 0 |

## 2. What changed in 16.55
* **Fonts.** Every `font-size` is one of the `--fz-N` tokens. Odd steps (12.5, 13.5, 15, 17, 19, 22, 26, 32, 34) were folded into their nearest step, so a few headings are 1 to 2 px smaller (the Home title is 24 px, was 26 px). Unused tokens were deleted.
* **Dead CSS.** 48 unused class names deleted together with their rules. Each of the 21 that remain was checked: JS builds the name (`nf-${kind}`, `pvf-${v}`, `pkh${depth}`, `ui-card--${design}`). The test now fails if a new unused class appears.
* **Inline styles.** Static ones became classes (`.bg-line`, `.bg-in`, `.bg-bad`, `.stop-gink`, `.my-2`, `.panY`). Data-driven ones go through `bgStyle`, `wStyle`, `hStyle`, `leftStyle`, `pcStyle`, `colorStyle`, `selStyle` in `js/dyn.js`, so the rule "no static styling in JS" is in one place.
* **Padding.** Every pixel value was snapped to the spacing scale. Equivalent shorthands were merged (`a b a b` is `a b`). The rest are real one-off combinations.
* **Label-and-figure rows.** One definition for rows with the label on the left and the figure on the right (aligned on the text baseline) and one for headings with an action on the right (centred). Individual rules only add what is special about them.
* **Radii.** All raw values mapped to the scale (3, 6, 8, 10, 12, 14, 16, 18, 22, pill). Corner shapes such as "top only" keep their shape.

## 3. Bottom action bars: compact floating pills (16.55)
Before, some bars were a full-width block (a filled strip with a top line across the screen): the pop-up footer ("Remove items" and "Done"), the wallet-scan bar, the new-category bar. Others were already floating pills. Now **one rule** in `design.css` draws every bottom bar the same way: the bar itself is invisible (no fill, no line, no shadow, pointer events off) and only the buttons are drawn, auto width, pill shaped, with the float shadow. It covers `#btns` and the last button row of a form, `.newcat`, the date-picker bar, `.wsstick` and `.popfoot`. The old full-bar rules were deleted, so no second design is left to come back. Equal-width button rows (`.btnrow.oneline`, the platform actions) are pills of their own width too. `.btn.wide` was already forced to auto width in 16.5x.

Not changed on purpose: pickers and list rows that fill the width (`.acctbtn`, `.picbtn`, `.whenbtn`, list rows with an arrow). They are fields and rows, not action buttons.

## 4. Keeping the reader's place (16.55)
Cause: every change in the "Split into items" box (add item, quantity, discount, tax, Done) and in the Shared Bill window rebuilt the whole HTML of the box, and the scrolling area of the pop-up went back to the top. On a phone it also happened when the keyboard closed. Fix: `keepScroll()` in `js/ui.js` remembers the scroll position of the window and of any pop-up body, redraws, and puts the position back immediately, on the next frame, and again when the keyboard has gone. "+ Add item" scrolls the new row into view instead. Covered by `ui_test_v16_55_scroll_pills.py`.

## 5. Why screens still drift, and what is left
Root cause in one line: new features were added as new classes and new CSS blocks, not as instances of a shared row, tile or section component. Still open:
1. **Stat tile and section block** as shared components (`.facts`, `.nwcard`, analytics tiles). The row is done (`.kvrow` / `rowHtml()`).
2. **Finish merging.** 10 selectors still exist in both files and 90 are written twice in one file, each because another rule sits between them. Resolving those means deciding which of the two looks is the intended one, screen by screen. That is also what makes the `!important` count (59) go down.
3. **Fold the 28 "v16.N" blocks** at the end of `design.css` into the sections they belong to.
4. **Padding** can go lower only by redesigning spacing per component (card, row, tile) rather than snapping numbers.
5. **Tests by role, not by selector** (`aria-label`, role), so a restyle does not break them.

## 6. Has quality degraded?
In structure, not in function. The specificity race and duplicated components (five row layouts, three segment styles, two form themes) were real. 16.55 reduces the duplication in sizes, spacing, radii and bars; the override layers (section 5, items 2 and 3) are the main thing left. No speed problem was found: the performance suite and the 20,000-entry test pass.

## 7. 16.57 standardisation
Method for merging: for every selector written more than once, the rules were combined into the last one (the one that already wins), and only when no rule in between sets the same property on a selector that can match the same element, including rules inside `@media`. 153 rules were merged this way; 102 pairs were skipped. Spacing: every `margin`, `gap` and `padding` pixel value was snapped to the `--sp-0` to `--sp-10` scale (so some gaps moved by 1 to 2 px). Borders: `--bw` and `--bw-2`. Shadows: simple one-colour shadows were mapped to the `--sh-xs`, `--sh-soft`, `--sh-float`, `--sh-pop` and `--sh-panel` steps by blur size. Still hard-coded on purpose: icon and avatar sizes, grid column widths, focus rings and the multi-layer button shadows of the themed styles. A pre-existing quirk noticed in passing: with no spending in the last 7 days, the Home 'Spent Each Day' card overlaps the card below it; not changed in this release.


## 8. 16.58 switches
Two switch designs remain, on purpose: the sliding `.t1seg` (Theme 1) and the pill-style `.segm` / `.segi` (everything that used to be a plain `.seg`, built by `seg()` in `js/components.js`). The plain `.seg` switch and its size variants were removed (60 CSS rules). The entry form hides empty rows (`#entry > :empty`) so a hidden row can no longer push the form down on Transfer.


## 9. 16.59 shadows
Shadow tokens live in `design.css`. Those that read a per-element colour (`--ring-c`, `--c`) are declared on `*` so each element works out its own value; the rest are on `:root`. To change a shadow, change the token. A new test fails if a rule outside the token blocks writes its own shadow.


## 10. 16.62 re-measure (Crypto Loan added, 16.60 to 16.62)
Measured on 16.62 with `tests/ui_test_component_rules.py` and a count script over `design.css` (1,247 lines), `styles.css` (4,634 lines) and `js/*.js`. Everything the ratchets guard is unchanged: font sizes 16, padding values 99, `!important` 59, inline `style=` 32, space-between rules 12, selectors written twice 89 (both files 10), and 0 for hard-coded px in margin/gap/padding, 1px/2px borders, shadows, radii, raw hex in CSS and unused class names. The Crypto Loan screens (`.cloan`, `.clrow`, `.ltvchip`, `.clcoll`) use only tokens (`--sp-N`, `--bw`, `--r-card`, `--bad`, `--fz-N`, `--h-chip`); the one ratchet they touched (space-between rules 13 to 12) was fixed by sharing one rule.

What the ratchets do **not** cover yet, measured now:

| Still hard-coded | Count (16.62) | Where | Comment |
|---|---|---|---|
| `width` / `height` / `min-` / `max-` in px | 334 uses, 92 distinct values | `styles.css` | Mostly icon, avatar and badge boxes (22, 18, 40, 24, 44 px) and `max-width: 360px` cards. The biggest remaining hard-coded group. |
| Hex colours in `js/*.js` | 257 uses, 199 distinct | `appearance.js` 165 (theme and colour presets), `platicons.js` 50 (exchange brand colours), `invest.js` 17, `core.js` 12, `trades.js` 9, `screens.js` 4 | Theme presets and brand colours are data, but they are not in one table; `#FFFFFF` alone appears 28 times. |
| `rgb()` / `rgba()` outside token blocks | 15 | `styles.css` (scrims, mode-switch animation, a few fallbacks) | Scrims and white overlays can be `--scrim`, `--on-dark-1..3` tokens. |
| `top` / `left` / `right` / `bottom` / `inset` in px | 57 | `styles.css` | Mostly badge dots and sticky offsets. |
| `z-index` | 37 uses, 15 distinct values | both files | There is no layer scale; 50 and 60 (scrims, drawer) and a handful of 1, 2, 5 and 40. |
| `transition` / `animation` durations | 62 uses, 26 distinct | `styles.css` | Same few timings written 26 ways. |
| `font-size` / `line-height` in px | 8 and 6 | `styles.css` | Left over from before the `--fz-N` scale. |
| Hand-made override blocks `v16.N` in `design.css` | 29 (28 in 16.59) | `design.css` | Each is a layer that wins by order or `!important`. |
| `!important` | 59 | both | Not touched since 16.50. |
| Selectors written in both files | 10 | both | Same as 16.57. |

## 11. Plan to reduce hard-coding (in order of payoff)
1. **Size tokens for boxes (biggest group, 334 uses).** Add `--box-xs`, `--box-sm`, `--box-md`, `--box-lg` (18, 22, 24, 40, 44 px collapse to four icon/avatar/badge sizes) and `--maxw-card`, `--maxw-sheet`. Replace width/height pairs that are really "an icon box" with one `--box-*`. Then add a ratchet "hard-coded px in width/height" starting at the current 334 and lowering it each release. Expect 334 to fall to about 100 (the real exceptions: chart sizes, map and receipt images).
2. **One colour table for JavaScript.** Move the 199 hex values in `appearance.js` and `platicons.js` into a single `js/palette.js` (named presets, brand colours, `WHITE`, `INK`) and have the other files import from it. Then a ratchet "hex literals outside `palette.js`" (now 257 minus the 215 in those two files) goes to 0 for the other four files first.
3. **Scrim and overlay tokens.** `--scrim`, `--on-dark-1`, `--on-dark-2`, `--on-dark-3` in `design.css` for the 15 `rgba()` uses; add them to the existing "no raw colour outside tokens" rule.
4. **Layer scale.** `--z-raised`, `--z-sticky`, `--z-sheet`, `--z-drawer`, `--z-toast` replace the 15 distinct `z-index` values; ratchet "z-index number outside tokens".
5. **Motion tokens.** `--t-fast`, `--t-base`, `--t-slow` and `--ease` for the 26 distinct durations; ratchet likewise.
6. **Position offsets (57) and last px font sizes (14).** Snap to `--sp-N` and `--fz-N` in one pass; add both to the existing spacing and font ratchets.
7. **Fold the 29 `v16.N` blocks** into the sections they belong to, one block per release, checking each screen visually. This is what lowers `!important` (59) and the 10 selectors that exist in both files; every merge needs a screenshot comparison because it changes which look wins.
8. **Shared stat tile and section block** (section 5, item 1), so new features such as Crypto Loan reuse a component instead of adding `.cloan`-style classes. Crypto Loan is the newest example of the drift: it adds 14 new rules that a shared "list card with a status chip" would have covered.

Rule for new work, effective now: a new feature may add no new hard-coded px size, colour, z-index or duration; if the token does not exist yet, add the token first. Steps 1 to 5 each take one release and one new ratchet; after step 5 the scoreboard has no unguarded hard-coded category left except icon artwork and chart geometry.


## 12. 16.63: steps 1 and 2 of the plan done
| What | 16.62 | 16.63 | Guard |
|---|---|---|---|
| Hard-coded px in `width` / `height` / `min-` / `max-` | 334 uses, 92 distinct | **30** (one-off sizes; 50 `--box-N` tokens now cover the rest, 1px and 2px use `--bw` / `--bw-2`) | ratchet, limit 30, lower each release |
| Hex colours in `core.js`, `invest.js`, `trades.js`, `screens.js` | 42 | **0** (moved to `js/palette.js`; `screens.js` uses `var(--ok)`, `var(--accent)`, `var(--muted)`, `var(--warn)`) | ratchet: no hex outside `palette.js` |
| Hex colours in `receiptimg.js`, `scan.js`, `styleguide.js` | 6 | **0** (`CANVAS_WHITE`, `CANVAS_GREY`, `PREVIEW_DARK` in `palette.js`) | same ratchet |
| Hex colours still allowed | | `appearance.js` 165, `platicons.js` 51 | per-file allowance, to be moved into `palette.js` |

Method for sizes: for each integer px value that appears twice or more in a size property, one token `--box-N: Npx` was added to `design.css` and the rule now says `var(--box-N)`; values that appear once stay literal (they are the 30). Nothing was rounded, so the look is unchanged: the width, height, min and max of every element on four screens was compared before and after, with 0 differences, and screenshots of ten screens were identical apart from a timing toast. Next in the plan: step 3 (scrim and overlay tokens), then z-index scale, motion tokens, position offsets, then moving `appearance.js` and `platicons.js` into `palette.js`.


## 13. 16.65: steps 3 to 8 of the plan
| Step | What changed | 16.63 | 16.65 | Guard |
|---|---|---|---|---|
| 3 | Overlay tokens: `--scrim`, `--grey-a08/12/18/25`, `--white-a08/16/22/28/70` | 15 `rgba()` | **0** (one `hsl(var(--gh) ...)` per-hue tint stays; it is computed) | ratchet |
| 4 | Layer scale: `--z-raised`, `--z-over`, `--z-pop`, `--z-sticky`, `--z-bar`, `--z-scrim`, `--z-sheet`, `--z-drawer`, `--z-top`, `--z-max` (+ `--z-3/4/6/8/9`) | 37 uses, 15 values | **0** numbers | ratchet |
| 5 | Motion: `--t-fast .12s`, `--t-base .15s`, `--t-mid .2s`, `--t-slow .3s`, `--t-slower .6s`, `--t-loop-1..4`; `--ease-std/emph/pop/out/inout` | 62 uses, 26 durations, 5 cubic-beziers | **0** | ratchet |
| 6 | Offsets: on-scale values use `--sp-N` (negative as `calc(var(--sp-N) * -1)`), the rest `--off-N` (3, 5, 7, 14, 17, 18, 30, 38, 46, 58, 60, 70, 72, 96); px fonts use `--fz-input` (the 16px no-zoom floor for fields), `--fz-N`; px line-heights use `--box-N` | 57 offsets, 14 px fonts/line-heights | **0** | ratchet |
| 7 | Fold: the v16.37 Tax / Discount row flex rules removed (all overridden by the later grid rules) | 29 blocks | **28** | screenshots before and after identical |
| 8 | Shared `statTile(s)`, `listRow`, `sectionBlock` in `components.js`; Crypto Loan rebuilt on them | 14 own CSS rules | **6** | dead-class ratchet |

Offsets were first snapped (3 to 4, 5 to 6, 14 to 16, 18 to 20); the pixel comparison showed the sliding switch pill and a badge moving by 1 to 2px, so off-scale values kept their exact size as `--off-N` tokens instead. Only the Investments status line moved (0.1px; font range 9 to 11.5px became 10 to 12px).

What is left: `appearance.js` (165 hex) and `platicons.js` (51) into `palette.js`; the remaining 28 `v16.N` blocks, one or two per release with before and after screenshots (the next easy ones: v16.32 tax check box, v16.52 Investments cards, v16.50 swap button, v16.54 inline-style classes; the v16.55 action bar and v16.50 checkbox are tangled with `!important` and `html.kb` rules in `styles.css`, so they need a visual test of every sheet); `!important` (59) goes down as those fold; the 30 one-off sizes left in `width` / `height`; migrating the older screens (Earn, Debts, Accounts rows) onto `listRow` / `statTiles`.

## 14. 16.66 audit: design, formulas and repeated code (2026-12-02)

**QA result.** Full suite 183 scripts, QA 117/117 pass, static 7/7, golden numbers 11/11, component rules all pass. Intermittent only under load (pass when re-run): `ui_test_v15_50_glance`, `ui_test_outlook_forecast`, `ui_test_v16_2_review_calendar_spend`, `ui_test_fee_asset_interest_dest_item_tax`. One performance note: analytics at 20k rows draws in about 1.1 s (limit 2 s).

**Design: clean at the ratchets.** 0 hard-coded px in margin/padding/gap, 0 rgba, 0 numeric z-index, 0 duration or easing literals, 0 px fonts, 0 hex in JS outside `palette.js`/`appearance.js`/`platicons.js`. What is left:

| Item | Count | Fix |
|---|---|---|
| px in width/height (ratchet limit 30; 8 are one-offs like `.row` 36px, `.fab`, switches 50/51px, inputs 64/74/104/130px) | 30 | `--box-N` for each, limit to 0 |
| `appearance.js` / `platicons.js` hex | 165 / 51 | move into `palette.js` |
| v16.N override blocks in `styles.css` | 22 | fold one per release |
| Selectors in both CSS files | 11 | remove the `styles.css` copy |
| `!important` | 25 (18 + 7) | falls with the folds |
| inline `style="font-size:12px;..."` in `styleguide.js` | 3 | tokens |

**Formulas and constants: the real remaining hard-coding.**

| Item | Where | Fix |
|---|---|---|
| Day, hour length `864e5` (58 uses in 30 files), `3600e3` (14 in 10 files), `/ 365` (13 in 7 files) | everywhere | one `time.js`: `DAY_MS`, `HOUR_MS`, `DAYS_PER_YEAR` |
| Compounding written four ways: `cryptoloan.js` (hourly, daily), `interest.js` (`compInterest`, `PER_YEAR`), `debtplan.js` (`monthlyRate`), `loancalc.js` and `debts.js` (`/12`), `accpage.js` (`/100/365`) | 6 files | one `compound(rate, periodsPerYear, n)` in `interest.js`; others call it |
| Tolerances `1e-9`, `1e-12`, `1e-6`, written 41 times | 12 files | `EPS` constants in one file (`mlkit.js` keeps its own numeric ones) |
| Japan consumption tax `0.08 / 0.1` typed twice | `receipt.js` 288, 292 | `TAX_STD`, `TAX_REDUCED` in `config.js` |
| Rounding `Math.round(n * 100) / 100` | 16 uses, 12 files | `round(n, dp)` |
| Crypto Loan levels 80 / 92 / 2 % / 3 days | `cryptoloan.js` | already named constants; move to `config.js` with the other limits |

**Repeated instead of reusable.**

| Helper | Copies | Fix |
|---|---|---|
| `num` (identical parse-with-comma) | 9 identical, 17 total | export one `num` from `core.js` |
| `money = fmt(n, HOME[, {round}])` | 15 | `money(n)` / `moneyR(n)` from `screens.js` |
| `sum` | 9 identical, 12 total (`stats.js` already exports it) | import `sum` |
| `addDays` | 4 different implementations (UTC, local, noon) | one in `rolling.js` or `time.js`, tested on DST |
| `r8` | 3 | one in `core.js` |
| `r2`, `pct` | 3, 6 | shared |
| Raw `<button` strings | 3 (vs 769 `button()` calls) | convert |

**Order of payoff.** (1) `time.js` constants and `compound()` (one formula source for every interest model); (2) shared `num/sum/money/r8/round`; (3) tax constants; (4) the 30 box sizes to 0; (5) palette for `appearance.js`; (6) fold v16.N blocks. Each step gets a ratchet like the CSS ones (count of `864e5`, of `const num =`, of `const sum =`).

## 15. 16.74 audit, step 1: design literals (2026-12-03)

**Result.** Margin, padding and gap were already at 0 typed px. This step finished the rest of the design numbers. Measured before: 17 border widths (3, 4, 6, 2.5 px), 19 outline widths and offsets, 6 letter-spacings, 5 underline offsets, 65 px values in grid columns, flex basis, translate, blur, background size and position and font shorthand, and 30 px width/height values. After: 0 in every group, all through tokens in `design.css`.

| Group | Tokens | Ratchet (limit 0) |
|---|---|---|
| Border, outline, stroke widths | `--bw-3`, `--bw-4`, `--bw-6`, `--bw-dot` (with `--bw`, `--bw-2`) | border and outline widths and offsets |
| Focus ring and underline offsets | `--ring-off`, `--ring-off-in`, `--ring-off-out`, `--ring-off-neg`, `--ul-off` | same |
| Letter-spacing | `--ls-1`, `--ls-2`, `--ls-3` | letter-spacing |
| Grid columns/rows, flex basis, width/height | `--box-N` (22 new sizes) | grid and flex; width/height/min/max |
| Translate, background position, blur, perspective | `--off-N`, `--blur-5`, `--blur-7`, `--persp` | translate, blur, background |
| Font shorthand | `--fz-9`, `--fz-12`, `--fz-15` | font shorthand |
| Inline px in `js` style attributes | `--fz-N` | inline px in js |

**Check.** Six screens (Home, Calendar, Accounts, Investments, Analytics, Settings) rendered before and after, light and dark, at 320 and 402 px: pixel-identical, except a 6 x 8 px clock digit on Home.

**Still open from section 14:** `time.js` and `compound()`, shared `num/sum/money/r8/round`, tax constants, `appearance.js` and `platicons.js` hex, the v16.N override folds and `!important` count.
