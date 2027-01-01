#!/usr/bin/env python3
"""Shared style head: one block, written into every page in the Day look.

scripts/styles.html is the single source for the lines that load the fonts and
the design tokens (assets/tokens.css). Every page in the Day look carries a
copy in its <head>, before its own stylesheets, between these two markers:

    <!-- styles:start -->
    ...
    <!-- styles:end -->

Pages that link assets/eave.css (the homepage and the guides on the night
template) carry their own tokens and fonts; they are skipped.

Usage:
    python3 scripts/styles.py --check   exit 1 if any page's block differs from scripts/styles.html
    python3 scripts/styles.py --write   rewrite the block in every page
    python3 scripts/styles.py --list    print the pages that carry the block

On a page with no markers yet, --write finds the font lines (from the first
fonts.googleapis.com preconnect to the Google Fonts stylesheet link), replaces
them and adds the markers. A page with neither is reported and left alone.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
START = '<!-- styles:start -->'
END = '<!-- styles:end -->'
SKIP = ('.claude/', 'docs/', 'scripts/', 'social-assets/', 'node_modules/', 'og/', 'assets/')
MARKED = re.compile(r'[ \t]*' + re.escape(START) + r'.*?' + re.escape(END), re.S)
FONT_LINK = r'<link\b[^>]*href="https://fonts\.googleapis\.com/css2[^"]*"[^>]*>'
LEGACY = re.compile(r'[ \t]*<link rel="preconnect" href="https://fonts\.googleapis\.com">.*?' + FONT_LINK, re.S)
OWN_TOKENS = re.compile(r'<link\b[^>]*href="/assets/eave\.css"')


def pages():
    """Served pages in the Day look."""
    for f in sorted(glob.glob('**/*.html', recursive=True)):
        if f.startswith(SKIP):
            continue
        if OWN_TOKENS.search(open(f, encoding='utf-8').read()):
            continue
        yield f


def block(src):
    return f'  {START}\n{src.rstrip()}\n  {END}'


def main(argv):
    if len(argv) != 2 or argv[1] not in ('--check', '--write', '--list'):
        print(__doc__.strip())
        return 2
    os.chdir(ROOT)
    if argv[1] == '--list':
        print('\n'.join(pages()))
        return 0
    write = argv[1] == '--write'
    want = block(open('scripts/styles.html', encoding='utf-8').read())
    bad, changed, total = [], 0, 0
    for f in pages():
        total += 1
        s = open(f, encoding='utf-8').read()
        head = s[:s.find('</head>')]
        found = MARKED.findall(s)
        if len(found) > 1:
            bad.append(f'{f}: {len(found)} style blocks, expected one')
            continue
        if found and found[0] not in head:
            bad.append(f'{f}: the style block is not in <head>')
            continue
        if found:
            if found[0] == want:
                continue
            if not write:
                bad.append(f'{f}: style block differs from scripts/styles.html')
                continue
            new = MARKED.sub(lambda _: want, s, count=1)
        else:
            if not write:
                bad.append(f'{f}: no style markers')
                continue
            m = LEGACY.search(head)
            if not m:
                bad.append(f'{f}: no font lines found, left alone')
                continue
            # Anything between the font lines that is not one of them (an image preload) is kept, after the block.
            inner = m.group(0)
            keep = [l for l in inner.split('\n')
                    if l.strip() and 'fonts.googleapis.com' not in l and 'fonts.gstatic.com' not in l]
            new = s[:m.start()] + want + ''.join('\n' + l for l in keep) + s[m.end():]
        open(f, 'w', encoding='utf-8').write(new)
        changed += 1
    if bad:
        print('\n'.join(bad))
        print(f'FAIL: {len(bad)} of {total} pages.')
        return 1
    if write:
        print(f'OK: {total} pages carry the shared style block ({changed} rewritten).')
    else:
        print(f'OK: {total} pages match scripts/styles.html.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
