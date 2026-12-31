#!/usr/bin/env bash
# Internal link check. Exits 1 on any internal href in served HTML that has no
# matching index.html (or file, or redirect source in vercel.json), on any
# #fragment that matches no id (or <a name>) on the page it points at, and on
# any link to app.eavehome.app (the app lives at app.eaveproperty.com).
# Warns, without failing, on a link to an address that vercel.json redirects to
# another page of this site: the link works, but it should name the page itself.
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
moved = {}   # always-on redirects to another page of this site: source -> destination
for r in json.load(open('vercel.json')).get('redirects', []):
    src = r.get('source', '')
    if ':' not in src and '(' not in src and '*' not in src:
        redirects.add(src.rstrip('/') or '/')
        dest = r.get('destination', '')
        if not r.get('has') and not r.get('missing') and dest.startswith('/') and not dest.startswith('/get/'):
            moved[src.rstrip('/') or '/'] = dest

def target(path):
    """The file a path is served from, True for a redirect, None if nothing."""
    p = unquote(path)
    key = p.rstrip('/') or '/'
    rel = p.lstrip('/')
    if rel == '' or rel.endswith('/'):
        cands = [rel + 'index.html']
    else:
        cands = [rel, rel + '/index.html']
    for c in cands:
        if os.path.isfile(c):
            return c
    return True if key in redirects else None

_ids = {}
def ids_of(f):
    """Every id and <a name> in a file. Script bodies are left in: an id that
    a page's own script writes still counts."""
    if f not in _ids:
        t = open(f, encoding='utf-8', errors='replace').read()
        t = re.sub(r'<!--.*?-->', '', t, flags=re.S)
        found = set(re.findall(r'\bid\s*=\s*["\']([^"\']+)["\']', t))
        found |= set(re.findall(r'<a\b[^>]*\bname\s*=\s*["\']([^"\']+)["\']', t, re.I))
        _ids[f] = found
    return _ids[f]

def fragment_ok(f, frag):
    frag = unquote(frag)
    if not frag or frag == 'top' or frag.startswith(':~:'):
        return True
    if not f.endswith('.html'):
        return True
    return frag in ids_of(f)

fails = []
warns = []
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
        if not href or href.startswith(('mailto:', 'tel:', 'sms:', 'javascript:', 'data:')):
            continue
        if href.startswith('#'):
            if not fragment_ok(f, href[1:]):
                fails.append(f'{f}: no id for {href} on this page')
            continue
        u = urlsplit(href)
        if u.scheme or u.netloc:
            if u.netloc.lower() not in OWN_HOSTS:
                continue
            path = u.path or '/'
        else:
            path = u.path
            if not path:
                if u.fragment and not fragment_ok(f, u.fragment):
                    fails.append(f'{f}: no id for {href} on this page')
                continue
            if not path.startswith('/'):
                path = posixpath.normpath(posixpath.join(base, path)) + ('/' if path.endswith('/') else '')
        t = target(path)
        key = unquote(path).rstrip('/') or '/'
        if t is True and key in moved:
            warns.append(f'{f}: {href} is redirected to {moved[key]}; link to that page instead')
        if t is None:
            fails.append(f'{f}: no page for {href}')
        elif t is not True and u.fragment and not fragment_ok(t, u.fragment):
            fails.append(f'{f}: no id for #{u.fragment} in {t} ({href})')

for w in warns:
    print('WARN ' + w)
if fails:
    print('\n'.join(fails))
    print(f'FAIL: {len(fails)} broken internal links.')
    sys.exit(1)
print('OK: every internal link and fragment resolves.'
      + (f' {len(warns)} links go through a redirect (listed above).' if warns else ''))
PY
