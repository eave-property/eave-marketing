#!/usr/bin/env bash
# Internal link check. Exits 1 on any internal href in served HTML that has no
# matching index.html (or file, or redirect source in vercel.json), and on any
# link to app.eavehome.app (the app lives at app.eaveproperty.com).
set -u
cd "$(dirname "$0")/.."
python3 - <<'PY'
import glob, json, os, posixpath, re, sys
from urllib.parse import unquote, urlsplit

OWN_HOSTS = {'eaveproperty.com', 'www.eaveproperty.com'}

def served_html():
    for f in sorted(glob.glob('**/*.html', recursive=True)):
        if f.startswith(('.claude/', 'docs/', 'scripts/', 'social-assets/', 'node_modules/')):
            continue
        yield f

redirects = set()
for r in json.load(open('vercel.json')).get('redirects', []):
    src = r.get('source', '')
    if ':' not in src and '(' not in src and '*' not in src:
        redirects.add(src.rstrip('/') or '/')

def resolves(path):
    p = unquote(path)
    key = p.rstrip('/') or '/'
    if key in redirects:
        return True
    rel = p.lstrip('/')
    if rel == '' or rel.endswith('/'):
        return os.path.isfile(rel + 'index.html')
    if os.path.isfile(rel):
        return True
    return os.path.isfile(rel + '/index.html')

fails = []
for f in served_html():
    s = open(f, encoding='utf-8').read()
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    s = re.sub(r'<script\b.*?</script>', '', s, flags=re.S | re.I)
    base = '/' + posixpath.dirname(f)
    if not base.endswith('/'):
        base += '/'
    for m in re.finditer(r'<a\b[^>]*?\bhref\s*=\s*("([^"]*)"|\'([^\']*)\')', s, re.I | re.S):
        href = (m.group(2) if m.group(2) is not None else m.group(3)).strip().replace('&amp;', '&')
        if 'app.eavehome.app' in href:
            fails.append(f'{f}: link to app.eavehome.app ({href})'); continue
        if not href or href.startswith(('#', 'mailto:', 'tel:', 'sms:', 'javascript:', 'data:')):
            continue
        u = urlsplit(href)
        if u.scheme or u.netloc:
            if u.netloc.lower() not in OWN_HOSTS:
                continue
            path = u.path or '/'
        else:
            path = u.path
            if not path:
                continue
            if not path.startswith('/'):
                path = posixpath.normpath(posixpath.join(base, path)) + ('/' if path.endswith('/') else '')
        if not resolves(path):
            fails.append(f'{f}: no page for {href}')

if fails:
    print('\n'.join(fails))
    print(f'FAIL: {len(fails)} broken internal links.')
    sys.exit(1)
print('OK: every internal link resolves.')
PY
