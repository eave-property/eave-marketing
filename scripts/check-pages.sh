#!/usr/bin/env bash
# Page inventory check: no page is dropped. scripts/pages.txt lists every live
# path, one per line. Fails if a listed path has neither <path>/index.html nor
# a redirect source in vercel.json, or if a served index.html is missing from
# the list or from sitemap.xml (/get is the one page kept out of the sitemap).
# Also fails if a sitemap address is not a served page, or if an address that
# vercel.json always redirects away is still in the sitemap or still has an
# index.html (the redirect wins, so the page can never be reached).
set -u
cd "$(dirname "$0")/.."
python3 - <<'PY'
import glob, json, os, re, sys

def norm(p):
    p = p.strip()
    return p.rstrip('/') or '/'

listed = [norm(l) for l in open('scripts/pages.txt', encoding='utf-8')
          if l.strip() and not l.lstrip().startswith('#')]
rules = json.load(open('vercel.json')).get('redirects', [])
redirects = {norm(r['source']) for r in rules}
# Redirects that fire for every visitor: no host or query condition, no pattern.
always = {norm(r['source']) for r in rules
          if not r.get('has') and not r.get('missing') and not re.search(r'[:*(]', r['source'])}
sitemap = {norm(re.sub(r'^https?://[^/]+', '', u)) for u in
           re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', open('sitemap.xml', encoding='utf-8').read())}
served = set()
for f in glob.glob('**/index.html', recursive=True):
    if f.startswith(('.claude/', 'docs/', 'scripts/', 'social-assets/', 'node_modules/')):
        continue
    served.add(norm('/' + f[:-len('index.html')]))

NOT_IN_SITEMAP = {'/get'}
fails = []
seen = set()
for p in listed:
    if p in seen:
        fails.append(f'{p}: listed twice in scripts/pages.txt')
    seen.add(p)
    if p not in served and p not in redirects:
        fails.append(f'{p}: listed, but no index.html and no redirect in vercel.json')
for p in sorted(served):
    if p not in seen:
        fails.append(f'{p}: served, but missing from scripts/pages.txt')
    if p not in sitemap and p not in NOT_IN_SITEMAP:
        fails.append(f'{p}: served, but missing from sitemap.xml')
    if p in always:
        fails.append(f'{p}: has an index.html, but vercel.json always redirects this address away')
for p in sorted(sitemap):
    if p in always:
        fails.append(f'{p}: in sitemap.xml, but vercel.json redirects this address away')
    elif p not in served:
        fails.append(f'{p}: in sitemap.xml, but no index.html is served there')

if fails:
    print('\n'.join(fails))
    print(f'FAIL: {len(fails)} page inventory problems.')
    sys.exit(1)
print(f'OK: {len(listed)} listed paths all exist; {len(served)} served pages all listed.')
PY
