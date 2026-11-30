# Sukli design and quality audit (updated 16.59)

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
