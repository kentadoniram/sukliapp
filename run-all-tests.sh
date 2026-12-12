#!/bin/bash
# Runs every test and prints one summary. Needs: node, python3 + playwright, and (optionally) your Bluecoins CSV (default /home/claude/Transactions.csv).
# Tests that need the CSV are skipped when the file is missing. Run it from anywhere: it changes into its own folder.
cd "$(dirname "$0")"; CSV=${1:-/home/claude/Transactions.csv}; pass=0; fail=0; skip=0
OUT=$(mktemp)
run() { if "$@" >"$OUT" 2>&1 && ! grep -q "^FAIL" "$OUT"; then pass=$((pass+1)); echo "ok    $*"; else fail=$((fail+1)); echo "FAIL  $*"; tail -5 "$OUT"; fi; }
for f in tests/*-test.mjs; do
  if grep -q "process.argv\[2\]" "$f"; then
    if [ -f "$CSV" ]; then run node "$f" "$CSV"; else skip=$((skip+1)); echo "skip  $f (needs $CSV)"; fi
  else run node "$f"; fi
done
(python3 -m http.server 8123 >/dev/null 2>&1 & echo $! >/tmp/srv.pid); sleep 1
for f in tests/ui_test*.py; do PYTHONPATH=tests/ci:tests:. run python3 "$f"; done
kill $(cat /tmp/srv.pid) 2>/dev/null; rm -f "$OUT"
echo "SUMMARY: $pass passed, $fail failed, $skip skipped"; [ $fail -eq 0 ]
