#!/usr/bin/env bash
# Style check for the pages in the Day look (every page that does not link
# assets/eave.css). Exits 1 listing "file: reason".
#   1. Each page carries the shared style block from scripts/styles.html
#      (python3 scripts/styles.py --write fixes drift).
#   2. assets/tokens.css is the only place a colour or size variable is defined:
#      no page <style> block, style attribute or other stylesheet these pages
#      load may define a custom property (--name: value).
#   3. Fonts are loaded only through the shared block: no second Google Fonts
#      link and no @import in a page or stylesheet.
#   4. Every font-family names a type role (var(--font-headline|display|label|
#      text|wordmark)), never a font. assets/a11y.css and assets/stores.css also
#      load on the homepage, so there a role may carry a fallback.
#   5. No retired font (IBM Plex) is named on a Day page or in a stylesheet only
#      Day pages load.
#   6. No font-size under 12px.
#   7. Every variable that is read without a fallback is defined in tokens.css.
#   8. No rule capitalises text (text-transform: uppercase). Labels are sentence
#      case, typed that way in the page.
set -u
cd "$(dirname "$0")/.."
status=0
python3 scripts/styles.py --check || status=1
python3 - <<'PY' || status=1
import re, subprocess, sys

TOKENS = 'assets/tokens.css'
pages = subprocess.run([sys.executable, 'scripts/styles.py', '--list'],
                       capture_output=True, text=True).stdout.split()
fails = []
sheets = set()

def strip_comments(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)

SHARED = {'assets/a11y.css', 'assets/stores.css'}   # the homepage loads these too
defined = set(re.findall(r'(--[A-Za-z][\w-]*)\s*:', strip_comments(open(TOKENS, encoding='utf-8').read())))

def check_type(where, css, shared=False):
    css = strip_comments(css)
    for v in re.findall(r'font-family\s*:\s*([^;}"]+)', css):
        v = v.strip()
        ok = re.fullmatch(r'var\(--font-(headline|display|label|text|wordmark)\)', v) or \
            (shared and re.fullmatch(r'var\(--font-(headline|display|label|text|wordmark),.*\)', v)) or v == 'inherit'
        if not ok:
            fails.append(f'{where}: font-family "{v[:40]}" names a font; use a type role from {TOKENS}')
    if not shared and re.search(r'IBM Plex', css):
        fails.append(f'{where}: names the retired IBM Plex')
    for v in re.findall(r'font-size\s*:\s*([^;}"]+)', css):
        if shared and v.strip().startswith('var('):
            continue
        for px in re.findall(r'(?<![\w.-])(\d*\.?\d+)px', v):
            if float(px) < 12:
                fails.append(f'{where}: font-size {v.strip()[:30]} is under 12px')
    if not shared and re.search(r'text-transform\s*:\s*uppercase', css):
        fails.append(f'{where}: text-transform: uppercase; labels are sentence case, typed that way')
    for name in sorted(set(re.findall(r'var\(\s*(--[A-Za-z][\w-]*)\s*\)', css))):
        if name not in defined:
            fails.append(f'{where}: reads {name}, which {TOKENS} does not define')

def check_css(where, css):
    check_type(where, css, where in SHARED)
    css = strip_comments(css)
    for name in sorted(set(re.findall(r'(?:^|[{;\s])(--[A-Za-z][\w-]*)\s*:', css))):
        fails.append(f'{where}: defines {name}; variables belong in {TOKENS}')
    if re.search(r'@import\b', css):
        fails.append(f'{where}: @import; fonts and styles load through scripts/styles.html')

for f in pages:
    s = open(f, encoding='utf-8').read()
    body = re.sub(r'<!-- styles:start -->.*?<!-- styles:end -->', '', s, flags=re.S)
    if 'fonts.googleapis.com' in body or 'fonts.gstatic.com' in body:
        fails.append(f'{f}: loads fonts outside the shared style block')
    if len(re.findall(r'href="/assets/tokens\.css"', s)) != 1:
        fails.append(f'{f}: must link {TOKENS} exactly once (through the shared block)')
    for href in re.findall(r'<link\b[^>]*rel="stylesheet"[^>]*href="(/assets/[^"?#]+\.css)"', s):
        sheets.add(href.lstrip('/'))
    for i, block in enumerate(re.findall(r'<style[^>]*>(.*?)</style>', s, re.S), 1):
        check_css(f'{f} (style block {i})', block)
    for attr in re.findall(r'\sstyle="([^"]*)"', s):
        if re.search(r'(?:^|;)\s*--[A-Za-z]', attr):
            fails.append(f'{f}: a style attribute defines a variable ({attr[:50]})')
        check_type(f'{f} (style attribute)', attr)

sheets.discard(TOKENS)
for f in sorted(sheets):
    check_css(f, open(f, encoding='utf-8').read())

src = open('scripts/styles.html', encoding='utf-8').read()
if re.search(r'\sstyle=|<style', src):
    fails.append('scripts/styles.html: carries an inline style; put rules in a stylesheet')

if fails:
    print('\n'.join(fails))
    print(f'FAIL: {len(fails)} style problems.')
    sys.exit(1)
print(f'OK: {len(pages)} pages in the Day look: shared style block, one token file, every font a type role, '
      f'nothing under 12px, no variable defined or left undefined in {len(sheets)} other stylesheets or in any page.')
PY
exit $status
