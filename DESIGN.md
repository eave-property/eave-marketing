# Eave design system

This is a stub. The impeccable documenter fills it in at the end of run 2.

Until then the source of truth is the code:

- `assets/eave.css` holds the tokens, materials and components of the Dec 2026 look (the night control panel). Each section opens with a comment that shows the markup it expects.
- `docs/design/components.html` shows every component on one page. It is local to the run worktree (`../eave-marketing-run`): `docs/` is gitignored, so the file is not in the repo and never deploys. Open it from a local server there (`python3 -m http.server 3456`, then `/docs/design/components.html`).
- `scripts/nav.html` is the one copy of the top nav and the phone menu. `python3 scripts/nav.py --write` puts it into every page between `<!-- nav:start -->` and `<!-- nav:end -->`; `bash scripts/check-nav.sh` fails if a page has drifted or the block has picked up an inline style or handler.
- The Products and Features menus are wide (`.nav-wide`): columns (`.nav-col`, `.nav-col-title`) of labelled lists (`.nav-group`, `.nav-list`), with `.nav-wide-foot` under them. The column and group labels are plain text that name their lists (`aria-labelledby`), not links or headings. Their layout and their light look are in `assets/a11y.css`, the one stylesheet every page loads, so the pages with inline styles need no copy; the night look is in `assets/eave.css`. The panel hangs from `.nav-inner`, so it is never wider than the bar. The phone menu shows the same sections (`.mobile-menu-label`) and groups (`.mobile-menu-group`).
- `assets/tokens.css` names the colours, type roles and shapes for every page in the Day look (every page that does not link `assets/eave.css`). It is the only file that may define a variable. `scripts/styles.html` is the one copy of the lines that load the fonts and that file; `python3 scripts/styles.py --write` puts it into each of those pages between `<!-- styles:start -->` and `<!-- styles:end -->`, and `bash scripts/check-styles.sh` fails if a page has drifted, defines its own variable or loads a font by itself.
- `assets/base.css` holds what every Day page shares: the two buttons (`.btn-jade` is the filled navy main button, `.btn-outline` the quiet one; `.btn-lg` and `.btn-block` size them), fields, the one navy footer and the 44 px targets. It is linked second, after the token file, through the same shared block. A navy band carries `class="on-navy"`, which flips the buttons and the focus ring to cream. The focus ring is ink on light grounds and cream on navy; `assets/a11y.css` reads its colour from the token file and falls back to the night value on the homepage.
- Product cues: a product page sets one class on `<body>`: `cue-home` (Residential, new homeowners, landlords), `cue-buildings` (Commercial; it also squares the buttons to 8 px) or `cue-partners` (Partners, Buyers, Sellers). The class sets `--cue` in `assets/tokens.css`; labels read it, and the page's first label carries `.cue-mark`, the product's marker (round, square, diamond), so the cue is never colour alone. Every other page keeps ink. Only the pattern library's three cue sets exist.
- Ruled entries: link tiles (`.topic-card`, `.xlink-card`, `.eng-grid a`, `.cap-mini a`), figures (`.stat-card`, `.stat-chip`), explainer cards (`.ed-card`, `.bnode`, `.flow-step`, `.moment-col`, `.value`) and question lists have no box. Each sits under a 2 px ink rule on the section's own ground, and a link tile's rule and title turn blue under the pointer. Pricing plans, screenshot cards and frames, forms, callouts and tables keep their boxes.
- Day type: four roles, set in `assets/tokens.css`. `--font-headline` (Space Grotesk 700) for h1 and any heading of 28 px or more; `--font-display` (Barlow Semi Condensed 600) for smaller headings and figures; `--font-label` (Barlow Condensed 600) for small labels; `--font-text` (Barlow 400, 500, 600) for everything else. A rule names a role, never a font. Running text is 16 px and held to `--measure` (about 70 characters a line); nothing is under 12 px. IBM Plex is retired on these pages.
- `assets/nav.js` is the nav's behaviour, loaded from that block: `aria-expanded` on the three menu buttons and the hamburger, Escape to close, the phone menu. The menus still open on hover and keyboard focus without it; the phone menu does not.
- `assets/vendor/gsap/` holds GSAP and ScrollTrigger for the homepage journey, with a licence notice in `LICENSE.txt`.

## What is settled

- Colours: night `#0E1C2B`, navy `#1F3A52`, blue `#6FA8C9`, amber `#F2B45A`, steel `#C9CED3`. Jade `#2E6464` is retired.
- Type: Archivo for everything (display at `font-stretch: 125%`), Michroma for small silkscreen labels, Sacramento for the wordmark only.
- Pages opt in with `<body class="e-page">`. Pages still on `assets/support.css` keep the old look and share only the nav markup.
- The aim is 4.5:1 for every text and surface pair and 44 px for every link and button. The components page was measured against both on 18 Dec 2026, including a readout nested in a steel panel and a heading set on steel. A new nesting of surfaces needs its own check: a dark surface inside a light one has to restore its colours by hand, as `.e-panel .e-readout` does.
- Blur is never animated. `[data-e-focus]` switches at once and is for small things; scene images use `.e-focus`, which fades between a sharp copy and a blurred copy.
- The nav shows the hamburger at 960 px and below. The rail, pill and door layouts change at 900 px.

## Classes other work relies on

`.e-nav` (hooks `.nav-cta`, `.nav-signin`, `.nav-all`; states `.is-open`, `.is-dismissed`), `.e-btn` / `.e-btn--primary`, `.e-nameplate` (`__label`, `__entry`), `.e-price` (`__product`, `__readout`, `__link`), `.e-caption` (`__kicker`, `__exit`), `.e-rail` (`__item[aria-current="step"]`), `.e-pill`, `.e-door` (`__hook`, `__screen`, `__proof`, `__price`, `__faq`, `__start`), `.e-slot` (`data-code`), `.e-focus` (`__sharp`, `__soft`, `.is-soft`).
