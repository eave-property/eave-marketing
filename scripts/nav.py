#!/usr/bin/env python3
"""Shared nav: one block, written into every served page.

scripts/nav.html is the single source for the top nav and the phone menu.
Every served page carries a copy between these two marker comments:

    <!-- nav:start -->
    ...
    <!-- nav:end -->

Usage:
    python3 scripts/nav.py --check   exit 1 if any page's block differs from scripts/nav.html
    python3 scripts/nav.py --write   rewrite the block in every page

On a page with no markers yet, --write finds the first <nav>...</nav> and the
phone menu (<div class="mobile-menu" id="mobile-menu">...</div>) that follows it,
replaces both and adds the markers. A page with neither is reported and left
alone.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
START = '<!-- nav:start -->'
END = '<!-- nav:end -->'
SKIP = ('.claude/', 'docs/', 'scripts/', 'social-assets/', 'node_modules/', 'og/', 'assets/')
MARKED = re.compile(r'[ \t]*' + re.escape(START) + r'.*?' + re.escape(END), re.S)


# Not served, but it shows the nav in the new look, so it stays in step too.
EXTRA = ('docs/design/components.html',)


def pages():
    for f in sorted(glob.glob('**/*.html', recursive=True)):
        if not f.startswith(SKIP):
            yield f
    for f in EXTRA:
        if os.path.isfile(f):
            yield f


def block(nav):
    return f'  {START}\n{nav.rstrip()}\n  {END}'


def legacy_span(s):
    """(start, end) of the unmarked nav plus phone menu, or None."""
    m = re.search(r'[ \t]*<nav\b[^>]*>.*?</nav>', s, re.S)
    if not m:
        return None
    start, end = m.start(), m.end()
    after = re.match(r'\s*<div class="mobile-menu[^"]*" id="mobile-menu">', s[end:])
    if after:
        depth, i = 0, end + after.start()
        for t in re.finditer(r'<div\b|</div>', s[i:]):
            depth += 1 if t.group(0) != '</div>' else -1
            if depth == 0:
                end = i + t.end()
                break
    return start, end


def main(argv):
    if len(argv) != 2 or argv[1] not in ('--check', '--write'):
        print(__doc__.strip())
        return 2
    write = argv[1] == '--write'
    os.chdir(ROOT)
    want = block(open('scripts/nav.html', encoding='utf-8').read())
    bad, changed, total = [], 0, 0
    for f in pages():
        total += 1
        s = open(f, encoding='utf-8').read()
        found = MARKED.findall(s)
        if len(found) > 1:
            bad.append(f'{f}: {len(found)} nav blocks, expected one')
            continue
        if found:
            if found[0] == want:
                continue
            if not write:
                bad.append(f'{f}: nav differs from scripts/nav.html')
                continue
            new = MARKED.sub(lambda _: want, s, count=1)
        else:
            if not write:
                bad.append(f'{f}: no nav markers')
                continue
            span = legacy_span(s)
            if not span:
                bad.append(f'{f}: no <nav> found, left alone')
                continue
            new = s[:span[0]] + want + s[span[1]:]
        open(f, 'w', encoding='utf-8').write(new)
        changed += 1
    if bad:
        print('\n'.join(bad))
        print(f'FAIL: {len(bad)} of {total} pages.')
        return 1
    if write:
        print(f'OK: {total} pages carry the shared nav ({changed} rewritten).')
    else:
        print(f'OK: {total} pages match scripts/nav.html.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
