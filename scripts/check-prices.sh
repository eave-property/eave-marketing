#!/usr/bin/env bash
# Fails if any retired price/copy string remains in served HTML or llms.txt.
set -u
cd "$(dirname "$0")/.."
PATTERNS=(
  '/property/mo'
  '/property/month'
  '/property/yr'
  '/property/year'
  'not an Intelligence add-on'
  'about ten months'
  'pricing is on the way'
  'pricing on the way'
  'Pricing is on the way'
  'comes off their monthly bill'
  'escrow is covered while'
  '<dd>soon</dd>'
  '$10.99/mo'
  '$10.99 a month'
  '$10.99 in escrow'
  '$10.99/mo in escrow'
  '$79.99'
  '$6.99 a month'
  '$6.99/mo'
  'twelve months, close included'
  'from \$2\.99'
  '\$49 for a lifetime'
  '\$49 once'
  'Lifetime \$49'
  'lifetime license'
  'intelligence_lifetime'
  '\$7\.99'
  'roughly 3x'
  '14 days ahead'
  '\$499'
  'Audit + Guardian'
  # Commercial shows no price anywhere: "By invitation" and the interest form.
  '/location/mo'
  '/door/mo'
  '\$79<span'
  '\$79/mo'
  '\$79 floor'
  '\$149'
  'up to 100% off'
)
# NOTE: $2.99/mo and $24/yr are CURRENT Intelligence prices (Garrett 2026-07-12)
# and stay on the site — only the "from $2.99" hero framing and the sold
# lifetime option are retired.
fail=0
for p in "${PATTERNS[@]}"; do
  hits=$(grep -rln "$p" --include='*.html' . 2>/dev/null | grep -v '\.claude/'; grep -l "$p" llms.txt 2>/dev/null)
  if [ -n "$hits" ]; then
    echo "RETIRED STRING '$p' still present in:"; echo "$hits"; fail=1
  fi
done
[ $fail -eq 0 ] && echo "OK: no retired pricing strings found."
exit $fail
