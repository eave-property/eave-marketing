#!/usr/bin/env bash
# Commit B only (after Apple's approval email): add the Smart App Banner meta to every served page head.
# Idempotent. Inserts right after the viewport meta.
set -eu
cd "$(dirname "$0")/.."
META='<meta name="apple-itunes-app" content="app-id=6824785848">'
n=0
for f in $(git ls-files '*.html' | grep -v '^scripts/'); do
  grep -q 'name="apple-itunes-app"' "$f" && continue
  grep -q '<meta name="viewport"' "$f" || { echo "no viewport meta: $f" >&2; exit 1; }
  sed -i '' -e "/<meta name=\"viewport\"/a\\
  $META
" "$f"
  n=$((n+1))
done
echo "added apple-itunes-app to $n pages"
