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

def check_css(where, css):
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
print(f'OK: {len(pages)} pages in the Day look: shared style block, one token file, '
      f'no variables defined in {len(sheets)} other stylesheets or in any page.')
PY
exit $status
