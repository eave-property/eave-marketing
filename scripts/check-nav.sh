#!/usr/bin/env bash
# Shared nav check. Exits 1 if any served page's nav block differs from
# scripts/nav.html, or if the block has picked up an inline style or handler.
# Fix drift with: python3 scripts/nav.py --write
set -u
cd "$(dirname "$0")/.."
status=0
python3 scripts/nav.py --check || status=1
if grep -nE '\sstyle=|\son[a-z]+=' scripts/nav.html; then
  echo 'FAIL: scripts/nav.html carries an inline style or handler. Use a class and assets/nav.js.'
  status=1
fi
if [ ! -f assets/nav.js ]; then
  echo 'FAIL: assets/nav.js is missing.'
  status=1
fi
exit $status
