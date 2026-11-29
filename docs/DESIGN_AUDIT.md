# Sukli design and quality audit (updated 16.55)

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
| Selectors defined in both `styles.css` and `design.css` | 34 | **77** by the same kind of count (not touched; more rules now share a selector because the shared row and bar definitions sit in `design.css`) | none yet |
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
2. **Merge `design.css` and `styles.css`.** 77 selectors exist in both; `design.css` loads first, so the later file wins. Keep one definition each. This is what makes the `!important` count (59) go down.
3. **Fold the 28 "v16.N" blocks** at the end of `design.css` into the sections they belong to.
4. **Padding** can go lower only by redesigning spacing per component (card, row, tile) rather than snapping numbers.
5. **Tests by role, not by selector** (`aria-label`, role), so a restyle does not break them.

## 6. Has quality degraded?
In structure, not in function. The specificity race and duplicated components (five row layouts, three segment styles, two form themes) were real. 16.55 reduces the duplication in sizes, spacing, radii and bars; the override layers (section 5, items 2 and 3) are the main thing left. No speed problem was found: the performance suite and the 20,000-entry test pass.
