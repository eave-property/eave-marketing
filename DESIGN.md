# Eave design system

This is a stub. The impeccable documenter fills it in at the end of run 2.

Until then the source of truth is the code:

- `assets/eave.css` holds the tokens, materials and components of the Dec 2026 look (the night control panel). Each section opens with a comment that shows the markup it expects.
- `docs/design/components.html` shows every component on one page. Open it from a local server (`python3 -m http.server 3456`, then `/docs/design/components.html`). It never deploys.
- `scripts/nav.html` is the one copy of the top nav and the phone menu. `python3 scripts/nav.py --write` puts it into every page between `<!-- nav:start -->` and `<!-- nav:end -->`; `--check` fails if a page has drifted.
- `assets/vendor/gsap/` holds GSAP and ScrollTrigger for the homepage journey.

## What is settled

- Colours: night `#0E1C2B`, navy `#1F3A52`, blue `#6FA8C9`, amber `#F2B45A`, steel `#C9CED3`. Jade `#2E6464` is retired.
- Type: Archivo for everything (display at `font-stretch: 125%`), Michroma for small silkscreen labels, Sacramento for the wordmark only.
- Pages opt in with `<body class="e-page">`. Pages still on `assets/support.css` keep the old look and share only the nav markup.
- Every text and surface pair in `assets/eave.css` meets 4.5:1, and every link and button is at least 44 px tall.

## Classes other work relies on

`.e-nav`, `.e-btn` / `.e-btn--primary`, `.e-nameplate` (`__label`, `__entry`), `.e-price` (`__product`, `__readout`, `__link`), `.e-caption` (`__kicker`, `__exit`), `.e-rail` (`__item[aria-current="step"]`), `.e-pill`, `.e-door` (`__hook`, `__screen`, `__proof`, `__price`, `__faq`, `__start`), `.e-slot` (`data-code`).
