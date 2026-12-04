# Sukli QA report

- App version: **16.74**  ·  run: 2026-12-03 21:54  ·  took 132 s
- Sample data: `/home/claude/Transactions.csv`  ·  mode: quick

## Result: ❌ **FAILED** — 1 check(s) need attention (83 passed, 0 findings to read)

| Suite | Scripts | Checks passed | Failed | Findings | Flaky | |
|---|---|---|---|---|---|---|
| integration | 4 | 42 | 0 | 0 | 0 | ✅ pass |
| system | 2 | 12 | 0 | 0 | 0 | ✅ pass |
| e2e | 1 | 3 | 1 | 0 | 0 | ❌ FAIL |
| regression | 1 | 11 | 0 | 0 | 0 | ✅ pass |
| performance | 1 | 15 | 0 | 0 | 0 | ✅ pass |

## Failures

**qa/e2e/e2e_money_workflows.py** (failed twice)
- ❌ script crashed:
```
       - element is visible, enabled and stable
       - scrolling into view if needed
       - done scrolling
       - <strong>Time to back up</strong> from <div class="nudge" role="status" id="backupnudge">…</div> subtree intercepts pointer events
     - retrying click action
       - waiting 500ms
```
  Re-run alone: `python3 qa/e2e/e2e_money_workflows.py`

## Performance numbers

```
import_csv_3k=43.4ms (budget 400)
balances_3k=1.5ms (budget 30)
net_worth_3k=1.7ms (budget 50)
balance_trail_3k=4.5ms (budget 100)
balances_20k=14.4ms (budget 150)
net_worth_20k=26.2ms (budget 300)
balance_trail_20k=21.2ms (budget 400)
trade_book_20k=0.6ms (budget 100)
account_history_20k=3.4ms (budget 300)
monthly_series_20k=14.0ms (budget 300)
forecast_20k=93.1ms (budget 1000)
export_csv_20k=74.0ms (budget 800)
import_csv_20k=743.8ms (budget 3000)
```

## Notes

- 3 same-currency transfers carry a different "arrived" amount (ATM or bank charges kept by the importer)
