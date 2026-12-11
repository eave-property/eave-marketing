#!/usr/bin/env bash
# Store-link guard. Fails if:
#  - an App Store listing or Google Play listing URL appears in served HTML or llms.txt
#    (links go through /get/<store>, which vercel.json points at the listing only after approval).
#    Allowed: the MobileApplication JSON-LD "installUrl" lines added at each flip, and the
#    store subscription-management pages (apps.apple.com/account/subscriptions,
#    play.google.com/store/account/subscriptions).
#  - assets/stores.css shows a store live while vercel.json still points /get/<store> at the site,
#    or the other way round, or the store's official badge file is missing.
set -u
cd "$(dirname "$0")/.."
fail=0
served=$(git ls-files '*.html' | grep -v '^scripts/'; echo llms.txt)
hits=$(grep -n -E 'apps\.apple\.com/[a-z]{2}/app/|apps\.apple\.com/app/|id6824785848|play\.google\.com/store/apps/details' $served 2>/dev/null | grep -v '"installUrl"')
if [ -n "$hits" ]; then
  echo "STORE LISTING URL in served files (use /get/ios or /get/android):"; echo "$hits"; fail=1
fi
python3 - <<'PY' || fail=1
import json, re, sys, os
v = json.load(open('vercel.json'))
css = open('assets/stores.css').read()
css_live = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
bad = False
for store, host, badge in (('ios', 'apps.apple.com', 'assets/badges/app-store-badge.svg'),
                           ('android', 'play.google.com', 'assets/badges/google-play-badge.png')):
    dest = [r['destination'] for r in v.get('redirects', []) if r.get('source') in (f'/get/{store}', f'/get/{store}/') and not r.get('has')]
    if len(dest) != 2:
        print(f'vercel.json: expected /get/{store} and /get/{store}/ redirects, found {len(dest)}'); bad = True; continue
    every = [r['destination'] for r in v.get('redirects', []) if r.get('source') in (f'/get/{store}', f'/get/{store}/')]
    if len({host in d for d in every}) != 1:
        print(f'vercel.json: the /get/{store} rules (plain and per-channel) disagree; flip them all together'); bad = True; continue
    if to_store_all := all(host in d for d in every):
        if len({d.split('?')[0].split('&')[0] for d in every}) != 1:
            print(f'vercel.json: the /get/{store} rules point at different listings'); bad = True
    to_store = host in dest[0]
    css_on = f'[data-store="{store}"] .store-live' in css_live
    if to_store != css_on:
        print(f'{store}: vercel.json /get/{store} -> {dest[0]} but stores.css live rule is {"on" if css_on else "off"}. Flip both in one commit.'); bad = True
    if css_on and not os.path.exists(badge):
        print(f'{store}: flipped but {badge} is missing (Garrett downloads the official badge)'); bad = True
sys.exit(1 if bad else 0)
PY
if grep -q 'APPROVAL-DATE' sitemap.xml CLAIMS.md; then
  echo "sitemap.xml / CLAIMS.md: replace APPROVAL-DATE with the flip date (YYYY-MM-DD)"; fail=1
fi
[ $fail -eq 0 ] && echo "OK: no store listing links before approval; switch is consistent."
exit $fail
