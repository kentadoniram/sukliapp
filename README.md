# Sukli (working title)

A private money tracker that runs entirely in the browser. Your data stays on your device (IndexedDB), with optional sync through your own Supabase project or a backup to a hidden Google Drive folder. No server of our own, no subscription, no AI service: the category guesser is a small model that learns from your own entries and runs on the phone.

Plain HTML, CSS and ES modules. No build step, no framework, no dependencies to install.

**Current version:** 16.136 (see `js/version.js`). Home currency is set in Settings (ledger currency PHP).

## Documents

| File | What it is |
|---|---|
| `README.md` | This page: what Sukli does, how to host and use it |
| `ARCHITECTURE.md` | Technical specification: modules, data model, entry points, folders, tests, QA |
| `CHANGELOG.md` | Every version, newest first (the full history that used to live here) |
| `docs/DESIGN_AUDIT.md` | Open design / quality items, scoreboard, completed audit work (`DESIGN_AUDIT_ARCHIVE.md` holds older rounds) |
| `docs/REMOVED-FEATURES.md` | Features hidden from the screens (code kept) and how to bring them back |
| `qa/README.md` | The whole-app QA suite |
| `STATUS.md`, `sukli-prototype-notes.md`, `CHANGES-v12.txt` | Early notes (v5 to v12), kept for history |
| `Sukli Plan Item Prices.md` | Plan for spending estimates without item entry (what is built and what is not) |

## What it does

Open the menu (top left) for every window. Simple mode hides the advanced pages.

- **Home**: cash inflow, outflow and net income, spendable now, plain observations, pace against last month, where it went and came from, last 6 months, savings goals, Quick Glance. Sections fold away and can be hidden.
- **Transactions**: search and filter (Expense, Income, Transfer); typing a shop name suggests recent matches and the usual account; bulk edit; input history (undo an edit, restore deleted entries).
- **New Entry**: expense, income, transfer; receipt-style *Split into items* (per-item and whole-bill discount and tax); *Shop Price* in another currency than the one paid; *Paid for others* and *Split the bill* with people; *Count by group*; tags; location; reimbursable; Pasmo / Suica screenshot reader.
- **Calendar**, **Budget** (groups, categories, Need / Want / Luxury, warnings), **Cash Flow**, **Reports**, **Outlook** (forecast), **Analytics**.
- **Accounts**: cash, bank, e-wallet, credit card (limit, statement and due day), loans and debts with interest, opening balances with dates, per-account history.
- **Investments**: platforms, wallets (Spot, Margin, Futures, Earn...), trades with average-cost profit, Earn APR history, per-token performance, crypto loans.
- **Trips and Events**, **Spending by group**: learned from your own entries (details in `ARCHITECTURE.md`, section 12).
- **Exchange rates** work both ways (type the rate, or what the bill says in the other currency).
- **Eye button** hides every amount. **Theme 1** and Legacy looks, dark mode; five text sizes.
- **Undo / redo**, bin (30 days), CSV / JSON export and restore, Bluecoins CSV import and export.

## Put it online (free)

1. Unzip this folder.
2. Drag the whole folder onto https://app.netlify.com/drop (or upload it to GitHub Pages or Cloudflare Pages: any static host works). Turn off the "Powered by Netlify" badge under Project configuration, General.
3. Open the address on your phone.
   - iPhone: Safari, Share, Add to Home Screen. **Do this before importing**: the Home Screen app keeps its own storage, separate from Safari tabs.
   - Android: browser menu, Install app.

Service workers need HTTPS (or `localhost`). Locally: `python3 -m http.server 8123` in this folder, then open `http://localhost:8123`.

## First run

Choose **Import my Bluecoins export (CSV)** (accounts, balances, categories and entries come across; importing the same file twice skips entries already there) or **Start: add my first account**. A sheet then asks which accounts count toward "Spendable now".

## Sync and backup (optional)

Both are hidden from Settings by default (see `docs/REMOVED-FEATURES.md`); `localStorage.setItem('sukli.legacy','1')` and a reload brings them back. Anyone who set them up earlier keeps working.

- **Supabase sync** (recommended): create a free project, run `supabase.sql` in its SQL Editor, put the project URL and the *anon public* key in `config.js` (or paste them in Settings, Cloud sync), then sign in with email or Google on each device. Each entry is one row only you can read; only changed rows are sent. **Import the CSV on one device only**, then sign in on the others. Free projects pause after a week unused (press Restore); entries also live on each device.
- **Google Drive backup**: Settings, *How to get a client ID*. The app asks only for its own hidden folder (`drive.appdata`) and keeps one snapshot per day for 14 days.

## Known limits

- Interest is approximate and only posts when the app is opened (it catches up on missed days).
- Appearance, exchange rates and hide style are per device and do not sync.
- Cloud sync, Google backup and Google sign-in were only tested against simulated servers, not the real services.
- Real-device behaviour (iOS keyboard, camera, location, notifications, live rates, map tiles) is not covered by the automated tests.
- Crypto balances are shown as money moved in and out unless a price is known.
- The Item Price Solver (`js/itemsolve.js`) has no screen yet.

## How to check the app

```
./run-all-tests.sh [path/to/Transactions.csv]   every test in tests/, one SUMMARY line
python3 qa/run_qa.py [--quick]                  whole-app QA, report in qa/reports/latest.md
```

Needs node and python3 with Playwright (Chromium). Details are in `ARCHITECTURE.md` (sections 9 to 11).

## Latest changes

- **16.107**: Trade, one entry for a whole limit order: enter the limit price once, then each fill needs only its quantity or its amount (the other follows from the price). Totals, average price, fees and the unfilled rest are worked out; later fills are added to the same entry; the realized profit and loss follows the combined sale.
- **16.108**: The phone's back swipe (from the left edge) no longer opens the menu; the floating menu button still does. The menu button is a little smaller, and the Account, When and Category rows in a new entry are slimmer.
- **16.109**: Settings > Name Map redesigned so it is useful: four counts (names, groups, mixed groups, to review), a map that starts at the best-linked name and moves when you tap any name on it, a ringed name when it is usually filed under a different category, and "Try a name" that says which category a new name would get, how sure Sukli is and why. Each link shows its strength and a Decide button (Same, Related or Different) that redraws the map. Groups list their entries and categories and flag the ones that mix categories.
- **16.110**: A new date and time picker: the date and time are shown at the top, the Today, Yesterday and A week ago buttons and the "hours ago" shortcuts each sit in one row, the time is a 12-hour clock with AM and PM side by side in one row, and the calendar days are shorter. In Review, the Edit button is now a tile the same size as the category pictures and lines up with them; 0% guesses are hidden. The backup reminder is a slim banner at the top of the page (it no longer floats over buttons). The Name Map is easier to read: thinner lines that stop at each circle, names outside the circles, and the link strength next to each line.
- **16.188**: Savings redesigned (summary with still-to-save and monthly need, cleaner goal cards, compact goal form); currency lists run home currency, then money A to Z, then crypto; the account to follow is grouped by currency with balances, and loans and cards are left out.
- **16.187**: in Quick Glance, Another one on the last card closes it instead of starting over.
- **16.186**: Summary Report filters are small boxes in two fixed columns whose lists float over the page. The Merchant and Branch pickers in an entry always offer "none" and can delete a saved merchant or branch.
- **16.185**: new Summary Report page (menu, or add it to the bottom bar in Settings): income, spending, net, buying and selling, and totals by category, month, platform, account, currency and merchant, with filters for date, type, category, platform, account, currency, merchant and tag.
- **16.184**: every coin, currency and holding conversion records gain or loss, including past ones (details only; amounts unchanged). The Transfer choice is gone for buys, sales and conversions. New Currency Exchange report (Investments) with weighted average rates by year. Accounts for things that lose value can have a Yearly Value Loss % for an estimated resale value.
- **16.183**: The buy/sell question is one row of choices (Transfer, Convert or Card, P2P) with a P2P explanation, and shows the estimated gain or loss against your average purchase price. Moving a coin between your own places now keeps its purchase cost. A credit card can pay for a buy.
- **16.182**: Sending a coin to your bank from the Investments tab now asks whether it is a sale too. The list filters are more compact, with Show and Platform in one row.
- **16.181**: A transfer between your bank, e-wallet or cash and a coin (any crypto account, including wallets), a share, fund or bond, or a property asks whether it is a buy or sell (MP2 stays a deposit). Fees and taxes count in cost, gain and ROI; a tax or later fee can be added from the trade. Properties show Gain and ROI. The Investments filter is a dropdown that takes several kinds.
- **16.180**: a crypto loan follows its payment entries: deleting, editing, undoing or restoring a payment recalculates the balance, collateral and closed state.
- **16.179**: transaction rows put the amount beside the name; investment transactions show only name, date and amount, with a Loan filter; repaying a crypto loan records what you actually paid.
- **16.178**: platform filter is one dropdown of the platforms in the list; a bank and exchange transfer asks if it is a P2P buy or sell.
- **16.177**: every swap button is the same height, corners and border as the boxes next to it.
- **16.176**: a transfer outside Investments can convert between currencies and coins again; in Investments it only moves the same asset; P2P picks its accounts with From, swap and To.
- **16.175**: P2P buy and sell from a bank or e-wallet; platform, P2P and Transfer filters and hide-interest in Investments; no rate asked when the same asset moves between places; form alignment.
- **16.174**: Investments: the + button on a platform page is about that platform; account lists drop the platform name under its heading; Transfer/Move out of an exchange keeps the same coin (changing it is Trade).
- **16.173**: Lists show each entry as name, one detail line and amount, so more fit on a screen; tap one to see what it did and the balances before and after.
- **16.172**: Statistics now explain themselves: a plain-language Significance Report (which patterns are likely real and what to do), plus PACF, chi-square, ANOVA and Pareto/ABC analysis.
- **16.171**: on Android-width phones the bell and eye sit on the title row, and the Home graph is a clear, taller line.
- **16.170**: the Simple Home graph is a smooth shaded line like the Advanced card, the amount is centred, and Latest shows two entries.
- **16.169**: month names are short (Oct 2026), the 7-day chart is now tappable bars, and each row's detail and amount sit on one line.
- **16.168**: the Simple Home card is lighter and holds the 7-day chart, the hide-amounts eye and the day of the month with days left.
- **16.167**: Simple mode has a new Home: one spending card with shortcuts, the latest entries as cards, a 7-day line and top spending. Look and Feel settings no longer show long paragraphs in Simple mode.
- **16.166**: two-line account and entry rows now put the amount on the right of the second line, under and opposite the name.
- **16.165**: accounts and entries are two-line rows, so names are no longer cut and lists have more room to breathe.
- **16.164**: Category tiles line up, names are centred under their icons and long names such as "Reimbursement" stay on one line.
- **16.163**: Simple mode is minimalist. Home is this month's spending and the latest entries; the bar is Home, Add and Transactions; rows show only name and amount; a new entry asks only for type, name, amount, account and date. "More options" and Advanced mode bring the rest back.
- **16.162**: Backup Reminder labels sit above their boxes so "At" no longer runs into "Every day"; the folder button has its own line.
- **16.161**: the New entry form sits tighter: less space between fields, shorter text links and closer category rows.
- **16.160**: Transactions filters fold behind one "Filters" button beside search, so recent entries show at the top; active filters appear as chips you can tap off.
- **16.159**: Simple mode asks for no category (it is guessed quietly, and entries are not marked to check; More options still shows it) and its two save buttons share a row; on the Budget page a group's buttons share the last category's row.
- **16.158**: Entries has "Hide transfers". Simple mode is simpler: a new entry shows only type, name, amount, account, date and category (the rest is under "More options", including Debt and Lent), text is larger, and Entries drops the quick date ranges.
- **16.157**: United Stables (U) shows its logo. Long account names in the account picker wrap instead of running into the amount. New "What was it?" box: a category icon, larger type and two-line suggestions. Initials badges skip brackets.
- **16.156**: People who owe you nothing now wait behind "Show more" (Owed to You and Accounts). United Stables (U) has its own purple badge. The bottom bar no longer covers the last lines of a page.
- **16.155**: In a trade, the price is quoted in the stablecoin whichever side pays (USDT for stablecoin pairs), for example "USDT per USDG". A backdated crypto loan repayment or update now uses what was owed on that date, not today.
- **16.154**: Mode, skewness, kurtosis, CAGR and autocorrelation, each with a plain reading and only where there is enough data. Statistics now appear in Cash Flow, Analytics, entry lists, Budgets, Accounts (net worth and each account) and investment prices.
- **16.153**: Model Computation Guide: the missing statistics are now implemented (minimum and maximum summary, month on month, exponential moving average, weighted average, confidence interval, covariance, t-test) and every technique is marked implemented or not yet. Both Safe to Spend figures use one rule. Compare Rates can add, edit and delete rows. New Item Prices page in Settings.
- **16.152**: Cashback is its own income, permanently linked to the purchase, with a separate crediting date, pending cashback and navigation between the two.
- **16.151**: Cash Flow has a Statistics view: variance and standard deviation, budget variance, frequency distribution, seasonal decomposition and year on year.
- **16.150**: Transactions has a "Hide interest and crypto earned" checkbox (off by default, remembered). Cash Flow is rebuilt: headline numbers with change against the last comparable period, What Stands Out, a money-in-to-kept bridge, an in/out trend with running net, and tables by group for month, quarter, year and custom ranges.
- **16.149**: Investments: only the open bottom tab is lit. The second card now shows a pie of where your money is (tap it to enlarge). Tickers and Prices says which prices need you, with an Update button, and what your holding is worth.
- **16.148**: Tap any pie (Where It Went, Spending vs Expected Income, Budget, Where Your Money Is) to enlarge it, then tap a part: it is highlighted and its value, share and breakdown appear below the pie (beside it on wide screens). The separate "Enlarge the pie" button is gone.
- **16.147**: A new entry is suggested the next time, even when you type its whole name. A card or loan you paid stops being reminded in At a Glance and notifications. Help chevrons float again; close them with the chevron or a tap outside.
- **16.146**: A bill you paid no longer stays overdue: recording it under the same name clears it, a card paid in full is not flagged for a rounding leftover, and an early loan payment counts. Help chevrons now open in place instead of floating over the form.
- **16.145**: Budget: tapping a pie slice marks it and opens a short window below, without moving the page. Paid for Others: Split Equally rows are filled by the name and show each share. The category list under a budget group is laid out properly again.
- **16.144**: New entry: bigger Expense / Income / Transfer buttons, smaller Debt and Lent, category groups in one scrolling row, and less space around the quick picks.
- **16.143**: On a phone, tapping a Transfer suggestion such as "BDO → Maribank" now switches the entry to Transfer and fills it from history, even if an expense has the same name. The account list filters by category (Crypto, Banks, E-wallets, Credit cards…) instead of by platform.
- **16.142**: One-letter tickers are accepted (for example `F`, `T` or `U`), and U (United Stables) is known as a stablecoin with its live price.
- **16.141**: Add an Asset: the ticker and platform now accept full-width letters from a Japanese keyboard, the form names the missing field and focuses it, and typing no longer fights the keyboard's composition.
- **16.140**: New Entry no longer switches the type by itself while you type; the type changes only when you tap a suggestion (for example the Income one). At a Glance buttons (Got it, Another one, Open) sit in one row. Tricycle icon redrawn (roof over a sidecar cabin and the bike) and a new Shinkansen icon with a long streamlined nose; names and merchants with shinkansen, bullet train or tricycle pick them automatically. Categories: a search box for expense and income categories and groups, Collapse all, Expand all, and Names only (hides the tile pictures and counts). Each group still folds on its own.
- **16.139**: Fixed a freeze when typing a name such as BDO in a new entry: two suggestions that each pointed at the other made the form switch type back and forth forever. It now switches at most once per typed name. Field help chevrons now act as soon as the finger lifts (like the suggestion rows) and scroll into view if the note would sit behind the Save bar. Home pies (Where It Went, Spending vs Expected Income) have an Enlarge button: a big pie whose slices, percentages and list rows are all tappable, and the percentages around the small pies and the Invest pie are tappable too.
- **16.138**: New Category form: suggested categories for the chosen group appear as dashed chips next to your own (tap to fill; nothing is created until you add), suggested groups are dashed too, and the chip rows line up with the boxes. New, clearer Motorbike (solid body, tank and seat) and Tricycle (cabin beside the bike) pictures. Owed to You action buttons sit in one row (Add currency moved into Change); group actions in Categories and the Investments action bar stay on one line. Warnings, Tips and Rewards use a wider, friendlier vocabulary: the wording changes by month but the facts and amounts do not.
- **16.137**: Loan Planner shows where the money goes: a column chart of interest against principal in every payment, a line chart of what you owe against the interest you have paid, a split bar of the whole repayment, plain sentences (for example "in your first payment 88% goes to interest", "principal passes interest at payment 242", "half of all interest is paid by payment 129") and a year-by-year table. The same charts are on a loan account page, with the payments you have already made marked. Field help is now a chevron that opens a floating note, so labels stay on one line and the boxes in a row always line up. The account Closing Date from 16.135 is unchanged.
- **16.136**: Receipt scanning now uses PaddleOCR (PP-OCRv6) running fully offline in the browser, with the old Tesseract reader kept as an automatic fallback. About 42 MB of model files are downloaded once on first scan and kept in their own cache.
- **16.135**: Accounts: a Closing Date. Closing (archiving) an account now records the date it was closed, as an event like the opening: the edit form has "Account closed" with a Closing Date, Archive in Accounts settings asks for the date (not before the opening date, not in the future), the Archived tab shows "Closed <date>", and the account's history shows an "Account closed" row in date order plus a "Closed on" line. Entries before and after the date, balances and reports are unchanged. Reopen clears the date.
- **16.134**: Error Log report improved: newest first with local times, a one-line summary, your device (Android or iOS version, browser, cores, memory, screen, theme, network), how much data you hold, repeats merged with the worst and average time, and a "right before" line naming the tap or screen that came just before a freeze or failure. The sample pages (Style Guide, Model Guide) no longer log "nothing happened". Speed: the month's money movements and the home outlook notes are worked out once per change of data, and Models Lab and Model Guide draw a short Calculating card first so the tap answers at once.
- **16.133**: Accounts: Archive (close) an account without losing anything; Accounts settings opens on Active, with Archived, Assets, Liabilities and All tabs; Reopen brings an account back; deleting an account that has entries offers Archive instead; archived accounts stay out of lists and new entries but all history, balances and reports are unchanged. New outline icons for Grab, foodpanda, Lalamove and Shopee (Delivery & Online group; chosen from names too; Grab Pay and Shopee Pay stay wallets). Map picker: the pin you tap or drag is reverse-geocoded on its own, shown in the picker, and used by the entry instead of the old address (a saved address belonged to a ~1 km square, so a second tap nearby used to show the first address).
- **16.132**: New entry: Debt and Lent buttons and their sub-choices sit on the plain sheet colour (white / dark) with a coloured outline and stacked labels, so they stay readable. The entry type follows your history: a name you always enter as income (e.g. JFE) switches to Income while you type, and picking a "BDO to GCash" suggestion makes it a Transfer. A type you chose yourself is never changed. Replaces v16.129's switch on picking an account.
- **16.131**: Spendable card: the "This month: best and worst case" button spans the whole card, and its detail sheet puts each note under its label with roomier Worst/Best cards. Budget alert redesigned: one card per category with a progress bar, percentage, what is left or over, and a short suggestion.
- **16.130**: Split into items: typing an item name no longer closes the keyboard when the list has several rows (the automatic category pick used to redraw every row below the one you were typing in).
- **16.129**: New entry: the Debt and Lent buttons are white with a coloured outline and dark text, so they are readable whichever kind is selected; the sheet stays plain white and only the selected button carries its colour. Typing the name of one of your accounts (BDO, GCash…) and then picking an account switches the entry to Transfer.
- **16.128**: Entry details show everything that was entered: cashback with its amount and basis, tax and discount with their rates, each item's own category, discount and tax, the goal, fee category and when it was added. The form remembers what a purchase usually comes with (red cake always gives ₱5 back) and offers it as a one-tap suggestion for cashback, tax and discount. The Quick Glance charts are redrawn with a legend of real amounts, labels at both ends, a dashed average or usual line and a highlighted today.
- **16.127**: The Error Log also records card taps and swipes that did nothing, slow responses (a tap over 400 ms, a frozen screen over 250 ms) and transitions or animations that never finish. A crawl that tapped up to 30 buttons or cards on each of 25 screens, with and without investment and loan data, found no script errors.
- **16.126**: Error Log (Settings > Help > Error Log). Kept only on the phone for 30 days: script errors with file and line, buttons whose handler failed, taps that did nothing, and numbers that came out as NaN or Infinity (in a total or on screen). Copy it to send, or clear it.
- **16.125**: The "Something went wrong" message now names the file and line that raised the error, so a bug that only shows on a phone can be traced. The Add Asset form no longer assumes the market field is text.
- **16.124**: Add Asset, round three. Every way into the Add Asset form (Add to Investments menu, platform settings "+ Asset", Trade's add platform/asset rows, the Investments entry menu) now opens the form first and closes the old window after it, so a slow or busy phone can no longer close the new form along with the old one. The form's helper lists (platform chips, currencies) can no longer stop it from opening.
- **16.123**: Add Asset hardening: the platform-settings "+ Asset" button, Trade's add platform/asset rows and the Investments entry menu now wait for the closing sheet to finish before opening the form. An unexpected script error now shows a short message instead of a button that silently does nothing.
- **16.122**: The Spendable sheet opens with This Month's Net Income: income received and expenses so far (both actual), net income, cards/loans/bills owed, repeating bills to come, usual daily needs, what is left from this month's own money, money carried over, and available now. Projected income stays separate. Saved entries show a collapsed Item details section (names, unit prices, quantities, shop prices and currencies, converted amounts) when opened from Transaction History.
- **16.121**: In an itemised entry, a collapsed Item details section lists each item with its price, quantity, shop currency and converted amount. Cash Flow can be viewed by Month, Quarter, Year or a Custom date range, with total income, total expenses, net income, breakdowns and a trend. Spendable gets a This Month view: what you can really spend now, kept apart from income that has not arrived, compared under a best case and a worst case.
- **16.120**: Add Asset on a platform page opens reliably and knows the platform. Switching tabs is smoother: the tab bar stays put, Home paints first and fills its heavier cards a moment later. In a Trade you can search any coin and tap Add New Asset: it is added to that platform and picked for the trade. The "One payment, several purposes" chip now sits under the amount and only shows for Income and Paid back. New in Transfer › Lent: "They paid in advance" (a temporary loan, not income) and "I settled an advance"; Split Payment can include an Advance part. Advances show under Owed to You › Advances You Hold.
- **16.119**: Entry card colours are stronger and checked for readability in light and dark mode. Debt and Lent now have their own colours (amber and teal): the buttons are tinted, the selected one is filled, and the whole card takes the colour. Transfer rows are evenly spaced, the From and To boxes are the same height with the swap button centred, and the blank gap under the usual routes is gone.
- **16.118**: Split payments. One real deposit can now cover several purposes: from the Income form or the Lent > Paid back form, tap "One payment, several purposes? Split it", enter the total that hit the bank, then add parts (debt repaid, a share of a shared bill, or other income) and Sukli works out what is left. Saving is blocked until the parts add up to the deposit, and a person can't repay more than they owe. The bank shows one deposit; each part lowers what the person owes you or counts as income, so nothing is counted twice. The Transactions list shows the deposit once with an expandable list of its parts; editing or deleting it works on the whole payment.
- **16.117**: New entry suggestions now look across Income, Expense and Transfer: typing "bdo" on Income can offer the Transfer you repeat from BDO to GCash, and picking it switches the type and fills the name, accounts, category and amount. The entry card itself now takes the type colour while the Expense / Income / Transfer buttons keep one look. The backup pop-up buttons sit in one centered row, equal in size.
- **16.116**: The Budget page now starts with a Budget Management card (totals, a collapsible group tree, group and category budgets with Allocated / Unassigned and a warning when categories add up to more than the group) and a Budget Suggestions card below it. Suggestions come from a new behavior-based predictor (recent changes, trends, fixed bills, seasonality with enough history, how steady each category is, occasional spending spread across months) and are never applied without a tap. Budget Setup has collapsible groups with counts and subtotals, expand/collapse all, remembered state and a whole-group amount. The backup pop-up buttons are stacked full width.
- **16.115**: Outlook warnings, tips and rewards are smarter and use your own history: bills that outrun your cash, how long your cash lasts against the next payday, regular payments and what they cost a year, a group on pace to run well above its own usual month, many small purchases that add up, one big purchase that shaped the month, days with nothing spent, your saving rate against the 3 months before, and how many months your cash would cover. The platform and currency filters sit in one row in account pickers (Trade From/To). 44 new category, income and wallet pictures with name rules and a Wallets & Payments group. Interest Limits in the Philippines is now three clear cards.
- **16.114**: The backup reminder is a pop-up over the page (Download or Not now), so it no longer pushes cards or buttons down. Not now, or a tap outside, snoozes it and a Backup item waits in Notifications until you download. Settings > Merchants is a short grid: two tiles per row, the busiest eight first, a search box that looks through all of them, and Show all / Show fewer.
- **16.113**: New Entry > Tags shows an applied note and a Done button after you pick or add a tag (Done folds the suggestions, Edit tags reopens them). Undo history tabs use the standard segmented pill. Date and time picker: the time at the top right is 24-hour, the clock button is a proper icon, and AM/PM is the standard pill. Pasmo reading: rows are grouped by day (newest day first) and run earliest first inside a day, and approximate times keep the order of the screenshot.
- **16.112**: Pasmo/Suica reader: purchase categories are now predicted from several clues added together (what you chose for the place, past purchases at the same merchant with newer, similar-amount and similar-time ones counting more, the learned name/amount/hour model, the kind of place, and the amount), with a short reason and a Likely / Possible / Best guess label. Identical rows on one day are all kept, numbered ("1 of 2 identical"), counted in a read summary, and any row can be doubled with Add the same again. Home > Last 6 Months: paired outflow/inflow bars with value labels, an average line and the chosen month marked.
- **16.111**: Investments header: the title, eye, Update price and currency now stay on one row, even on a small iPhone. On a phone, Update price shows as a refresh icon (it keeps its name for screen readers).
- **16.106**: Pie charts: every slice of 1.2% or more is labelled, with a dot on the slice edge joined by a line to its label, labels spaced so none overlap or get clipped. Tags are lighter. Outlook: a head card with the forecast, a low-high range meter and a one-line verdict, the working folded away, and warnings/tips as tinted cards with icons.
- **16.105**: Entry view: a Tags / Add Tag button beside Delete and Edit, to tag a finished entry at once. Item summaries read "Milk (2), Cup noodles (3)". Partial fills: each new fill starts from the last price and "Fill the rest" adds what is still unfilled.
- **16.104**: Trade: a limit order filled in parts is one entry ("Filled in parts?") with every fill's quantity, price and fee, the total, weighted average price and fees, and what is still unfilled until it is completed or cancelled. What was it? can stay blank: split items give it a short summary ("Milk, Eggs, Bread +2 more"), and entry rows show what was bought.
- **16.103**: Trade and Transfer/Move offer Spot wallets only (no Futures, Options, Margin, Other), so there are fewer choices and no move that cannot happen. The Investment entries list on the calendar starts on the month shown and combines with the account choice and the kind tabs; Clear shows every date.
- **16.102**: The Investment button on the Home calendar opens the Investments calendar (it went to Overview). Folded Performance and Profit and Loss on a platform sit close together. Recent Transactions has From and To date pickers. Investment entries on the Investments calendar is a button: it opens the same list as Recent Transactions (filters, dates, rows) for the month shown, with the account choice on top.
- **16.101**: Paid for Others uses person dropdowns again (with Add a new person) in every mode. Smarter category guess: besides your history, a built-in English word list (things, dishes, shops, brands, bills) is matched to your own categories and the time of day picks Lunch or Dinner for a plain meal; on names never seen before the right category went from 26 % to 46 % in the test on the sample data. "What is it?": a list such as milk, eggs, bread offers to become separate items, a supermarket offers the Items window, and typing a few letters suggests common names.
- **16.100**: Earn no longer rewrites the account on every minute tick (less cloud-sync churn); double-tapping Save makes one entry, not two; new idempotency tests (running a migration, repair, import, merge, restore or restart twice equals once); style guide previews lose their inline font sizes.
- **16.99**: more coin logos (84 added) and a tidier ticker badge for coins without one; Home to Investments keeps the tab (Calendar to Calendar, Accounts to Accounts); Recent transactions filter is now a row of tabs with counts; less space under the Update price row; Trips and Events are separate cards under year headings; Nunito licence added.
- **16.98**: fixed "Unable to Save Entry" when a shop-price split into items had a whole-bill Discount or Tax.
- **16.97**: Entry polish: all-tags browser, full currency picker for Shop Price, Discount and Tax on one row, chip person selector for Split Equally, Count by Group window, Amount label with Hide Amount.
- **16.96**: design audit: duplicated CSS rules merged (override layers).
- **16.95**: amount and currency back on one row; Platforms and Overview polish.
- **16.94**: Shop Price split into items, shared tax and colour constants.

Older versions: `CHANGELOG.md`.

## Licences

Fonts: Schibsted Grotesk (SIL Open Font License, `LICENSE-font.txt`); Nunito (SIL Open Font License, `LICENSE-nunito.txt`). Token logos: web3icons (MIT) and cryptocurrency-icons (CC0), see `vendor/coins/README.txt`; OCR: Tesseract.js (Apache 2.0), see `vendor/ocr/NOTICE.txt`. Maps: Leaflet (`vendor/leaflet`). Coin icons: `vendor/coins`.
