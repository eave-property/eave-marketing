# Release checklist (marketing site)

Before a product release is called done:

1. Open `CLAIMS.md`. For every row the release touches: re-verify it in the running app today and update the date, **or** update the page, **or** soften the claim to "coming soon".
2. Run `bash scripts/check-claims.sh`, `bash scripts/check-prices.sh` and `bash scripts/check-store-links.sh`. All three must print OK.
   - **Store flip:** only after that store's approval email. Change `/get/<store>` in `vercel.json` and uncomment the matching rules in `assets/stores.css` in one commit (the official badge must already be in `assets/badges/`). Run `scripts/check-store-links.sh`. After deploy, open eaveproperty.com/get/<store> on a phone.
3. Any new or retired feature name goes into `llms.txt` and, if a page changed, `sitemap.xml` `<lastmod>` in the same commit.
4. Re-capture any screenshot whose screen changed (`images/UI/` originals → `images/opt/` WebP; scan for PII first).
5. Open a PR; nothing lands on `main` without review.

## Every check and test

Run all of these before any merge into `staging` or `main`. Each prints `OK` or a pass count, and exits 1 on a failure.

| Command | What it guards |
|---|---|
| `bash scripts/check-nav.sh` | Every page carries the menu block from `scripts/nav.html`, with no inline style or handler. Fix drift with `python3 scripts/nav.py --write`. |
| `bash scripts/check-links.sh` | Every internal link and `#fragment` resolves. Warns on a link that goes through a redirect to another page of this site. |
| `bash scripts/check-meta.sh` | Title and description lengths, one `<h1>`, a canonical link that names the page itself, no `noindex` tag (except `/get`), a share image, clean JSON-LD. |
| `bash scripts/check-pages.sh` | `scripts/pages.txt`, the served pages and `sitemap.xml` agree. No sitemap address is redirected away or missing. |
| `bash scripts/check-claims.sh` | No retired product claim is on a page. |
| `bash scripts/check-prices.sh` | No retired price is on a page. |
| `bash scripts/check-store-links.sh` | Store links go through `/get/<store>`, and the store switch is consistent. |
| `bash scripts/check-styles.sh` | Every page in the Day look carries the shared style block from `scripts/styles.html`; `assets/tokens.css` is the only place a colour or size variable is defined; fonts load only through the block; every `font-family` names a type role; nothing is set under 12 px; no variable is read that the token file does not define. Fix drift with `python3 scripts/styles.py --write`. |
| `node scripts/qa/doors.test.mjs` | The product pages' sign-up doors and store links. |
| `node scripts/qa/search-pages.test.mjs` | The search pages (guides and checklists). |
| `node scripts/qa/journey.test.mjs` | The homepage journey. |

The three `scripts/qa` tests need a local server and `puppeteer-core`: `NODE_PATH=<qa dir>/node_modules node scripts/qa/<name>.test.mjs --base http://localhost:<port>`. `scripts/qa/shoot.mjs` takes full-page captures for a before and after comparison. Use `--reduced-motion`, or sections that fade in come out blank.
