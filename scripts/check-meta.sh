#!/usr/bin/env bash
# Page metadata check. Usage: bash scripts/check-meta.sh [paths...]
# With no arguments it checks every served index.html (404.html is not one). Arguments are site paths (/pricing), folders
# or index.html files. Exits 1 listing "path: reason".
# Rules: title <= 60 characters, description 110-160 characters with no
# em-dash clause glue (" — "), exactly one <h1>, a rel="canonical" link that
# names the page's own address (a page that borrows another page's address
# hands its search listing to that page), no "noindex" robots tag (/get is the
# one page kept out of search on purpose), an
# og:image, and no HTML entities inside application/ld+json blocks (script
# blocks are not entity-decoded, so "&#x27;" or "&amp;" would reach a crawler
# as those literal characters).
# Title suffix, one rule: every inner page title ends in " — Eave"; the
# homepage and /about carry "Eave Property" instead.
set -u
cd "$(dirname "$0")/.."
python3 - "$@" <<'PY'
import glob, html, os, re, sys

SKIP = set()
SITE = 'https://eaveproperty.com'
NOINDEX_OK = {'/get'}

def served():
    out = []
    for f in sorted(glob.glob('**/index.html', recursive=True)):
        if f.startswith(('.claude/', 'docs/', 'scripts/', 'social-assets/', 'node_modules/')):
            continue
        if f in SKIP:
            continue
        out.append(f)
    return out

def to_file(arg):
    a = arg.strip()
    if a.endswith('.html'):
        return a.lstrip('./') if not a.startswith('/') else a.lstrip('/')
    a = a.strip('/')
    return (a + '/index.html') if a else 'index.html'

files = [to_file(a) for a in sys.argv[1:]] or served()

def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s))).strip()

def attr(tag, name):
    m = re.search(r'\b' + name + r'\s*=\s*("([^"]*)"|\'([^\']*)\')', tag, re.I)
    return None if not m else (m.group(2) if m.group(2) is not None else m.group(3))

fails = 0
for f in files:
    path = '/' + f[:-len('index.html')].rstrip('/')
    if not os.path.isfile(f):
        print(f'{path}: no index.html'); fails += 1; continue
    s = open(f, encoding='utf-8').read()
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    reasons = []
    m = re.search(r'<title[^>]*>(.*?)</title>', s, re.S | re.I)
    if not m:
        reasons.append('no <title>')
    else:
        t = text(m.group(1))
        if len(t) > 60:
            reasons.append(f'title is {len(t)} characters (max 60)')
        if not t:
            reasons.append('empty <title>')
        elif path in ('/', '/about'):
            if 'Eave Property' not in t:
                reasons.append('title needs "Eave Property"')
        elif not t.endswith(' — Eave'):
            reasons.append('title does not end in " — Eave"')
    desc = None
    for tag in re.findall(r'<meta\b[^>]*>', s, re.I):
        if (attr(tag, 'name') or '').lower() == 'description':
            desc = text(attr(tag, 'content') or '')
            break
    if desc is None:
        reasons.append('no meta description')
    else:
        if not 110 <= len(desc) <= 160:
            reasons.append(f'description is {len(desc)} characters (110-160)')
        if ' — ' in desc or ' – ' in desc:
            reasons.append('description joins clauses with a dash')
    for block in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', s, re.S | re.I):
        found = sorted(set(re.findall(r'&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);', block)))
        if found:
            reasons.append('HTML entities inside JSON-LD: ' + ' '.join(found))
    h1 = len(re.findall(r'<h1[\s>]', s, re.I))
    if h1 != 1:
        reasons.append(f'{h1} <h1> elements (need exactly 1)')
    canon = [attr(t, 'href') for t in re.findall(r'<link\b[^>]*>', s, re.I)
             if (attr(t, 'rel') or '').lower() == 'canonical' and attr(t, 'href')]
    if not canon:
        reasons.append('no rel="canonical"')
    else:
        own = SITE + (path or '/')
        for c in canon:
            if (c.rstrip('/') or SITE) != own.rstrip('/'):
                reasons.append(f'canonical is {c}, not this page ({own})')
    for tag in re.findall(r'<meta\b[^>]*>', s, re.I):
        if (attr(tag, 'name') or '').lower() in ('robots', 'googlebot') \
                and 'noindex' in (attr(tag, 'content') or '').lower() and (path or '/') not in NOINDEX_OK:
            reasons.append('carries a "noindex" robots tag')
    if not any((attr(t, 'property') or attr(t, 'name') or '').lower() == 'og:image' and attr(t, 'content')
               for t in re.findall(r'<meta\b[^>]*>', s, re.I)):
        reasons.append('no og:image')
    for r in reasons:
        print(f'{path}: {r}'); fails += 1

if fails:
    print(f'FAIL: {fails} metadata problems on {len(files)} pages checked.')
    sys.exit(1)
print(f'OK: metadata passes on {len(files)} pages.')
PY
