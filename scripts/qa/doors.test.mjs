// Contract test for the seven product pages.
// Usage:
//   NODE_PATH=<qa dir>/node_modules node scripts/qa/doors.test.mjs [--base http://localhost:3456]
// Needs puppeteer-core (found through NODE_PATH), a local Chrome, and the
// static server running from the repo root.
//
// These seven pages were short "front door" pages on one template (eave.css,
// <main data-door>) from 18 to 31 Dec 2026. On 31 Dec 2026 the full live pages
// were restored on staging, so the cases that tested the door template no
// longer have anything to test. They are listed under RETIRED below and
// printed on every run, so nobody takes their absence for a pass. Bring them
// back, from this file's history, when the pages are rebuilt with app doors.
//
// What it checks now, on each of the seven pages:
//   1. Start free in the bar and in the phone menu is a sign-up link to the
//      app, and no link on the page points at an old app address.
//   2. Store links: every page links both stores; on /partners and
//      /commercial the store links carry the page's campaign.
//   3. An ad visit (utm_source=google&utm_medium=cpc&utm_campaign=spring)
//      keeps its own source, medium and campaign on every store link; a
//      page's own campaign moves to utm_content.
// And once:
//   4. /commercial shows no dollar figure, no percent off and no free months,
//      and says By invitation; /pricing#commercial shows no dollar figure.
//   5. /partners leads its console price with Start free.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let puppeteer;
try {
  puppeteer = require('puppeteer-core');
} catch {
  console.error('puppeteer-core not found. Set NODE_PATH to the QA folder\'s node_modules.');
  process.exit(2);
}

const args = process.argv.slice(2);
let base = process.env.QA_BASE || 'http://localhost:3456';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--base') base = args[++i];
  else { console.error(`Unknown argument: ${args[i]}`); process.exit(2); }
}

// path, and the campaign its store links carry (null: plain store links)
const PAGES = [
  ['/for/new-homeowners/', null],
  ['/residential/', null],
  ['/buyers/', null],
  ['/sellers/', null],
  ['/for/landlords/', null],
  ['/partners/', 'partners'],
  ['/commercial/', 'commercial'],
];
const AD = 'utm_source=google&utm_medium=cpc&utm_campaign=spring';

// Cases that tested the short door template, retired 31 Dec 2026 with the pages.
const RETIRED = [
  '<main data-door> names the page\'s app door and Start free opens that door (on /commercial, the interest form)',
  'every sign-up link in the page body carries a door (next=...)',
  'one pair of door badges tagged with the door on the five owner pages, none on /partners or /commercial',
  'at 1440 no door screen is drawn wider than its image',
  'at 390 every door screen is a phone capture or a crop',
  '/buyers links the Under contract door from its escrow stage',
];

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n      ${detail}` : ''}`);
}

async function open(browser, path, width, height) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    const lost = [];
    page.on('requestfailed', (r) => { if (r.url().startsWith(base)) lost.push(r.url()); });
    await page.goto(new URL(path, base).href, { waitUntil: 'networkidle0' });
    if (!lost.length) return page;
    await page.close();
    if (attempt === 3) throw new Error(`${path}: same-origin requests kept failing: ${lost.join(', ')}`);
  }
  return null;
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
});
let crashed = false;
try {
  for (const [path, campaign] of PAGES) {
    // ── 1 and 2: links ───────────────────────────────────────────────────
    const page = await open(browser, path, 1440, 900);
    const d = await page.evaluate(() => ({
      nav: [...document.querySelectorAll('a.nav-cta')].map((a) => a.getAttribute('href')),
      old: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => /eavehome\.app|eavehomeupkeep\.com/.test(h) && !/instagram|facebook|linkedin/.test(h)),
      stores: [...document.querySelectorAll('a[href^="/get/"]')].map((a) => a.getAttribute('href')),
    }));
    check(`${path} Start free in the bar and the phone menu is a sign-up link to the app`,
      d.nav.length === 2 && d.nav.every((h) => h.startsWith('https://app.eaveproperty.com/login?mode=signup')), JSON.stringify(d.nav));
    check(`${path} no link points at an old app address`, d.old.length === 0, JSON.stringify(d.old));
    const ios = d.stores.filter((h) => h.startsWith('/get/ios'));
    const android = d.stores.filter((h) => h.startsWith('/get/android'));
    check(`${path} links both stores`, ios.length > 0 && android.length > 0, JSON.stringify(d.stores));
    if (campaign) {
      check(`${path} store links carry the ${campaign} campaign`,
        d.stores.length > 0 && d.stores.every((h) => h.includes(`utm_source=site&utm_medium=door&utm_campaign=${campaign}`)),
        JSON.stringify(d.stores));
    }
    await page.close();

    // ── 3: an ad visit keeps its own campaign on the store links ──────────
    const ad = await open(browser, `${path}?${AD}`, 1440, 900);
    const links = await ad.evaluate(() => [...document.querySelectorAll('a[href^="/get/"]')].map((a) => a.getAttribute('href')));
    const bad = links.filter((h) => {
      const q = new URLSearchParams(h.split('?')[1] || '');
      return q.get('utm_source') !== 'google' || q.get('utm_medium') !== 'cpc' || q.get('utm_campaign') !== 'spring';
    });
    const kept = !campaign || links.every((h) => h.includes(`utm_content=${campaign}`));
    check(`${path} an ad visit keeps its source, medium and campaign on every store link`,
      links.length >= 2 && !bad.length && kept, `links: ${JSON.stringify(links)}`);
    await ad.close();
  }

  // ── 4: Commercial shows no price ───────────────────────────────────────
  const plain = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
  const com = await (await fetch(new URL('/commercial/', base))).text();
  const comBody = plain(com.slice(com.indexOf('id="content"'), com.indexOf('<footer')));
  check('/commercial shows no dollar figure and says By invitation',
    comBody.length > 2000 && !/\$\s?\d/.test(comBody) && comBody.includes('By invitation'), (comBody.match(/.{0,30}\$\s?\d.{0,20}/) || [''])[0]);
  check('/commercial offers no percent off and no free months',
    !/\d\s?%\s?off|months? free/i.test(comBody), (comBody.match(/.{0,30}(\d\s?%\s?off|months? free).{0,20}/i) || [''])[0]);
  const pr = await (await fetch(new URL('/pricing/', base))).text();
  const a = pr.indexOf('id="commercial"');
  const block = plain(pr.slice(a, pr.indexOf('<div class="pr-group" id="transactions"', a)));
  check('/pricing#commercial shows no dollar figure and says By invitation',
    a > 0 && !/\$\s?\d/.test(block) && block.includes('By invitation'), (block.match(/.{0,30}\$\s?\d.{0,20}/) || [''])[0]);

  // ── 5: the Partners console leads with Start free ──────────────────────
  const par = await (await fetch(new URL('/partners/', base))).text();
  const tier = par.slice(par.indexOf('THE CONSOLE'), par.indexOf('WHAT YOU PAY FOR'));
  check('/partners leads its console price with Start free',
    tier.length > 100 && plain(tier).includes('Start free') && !/\$\s?0\b|Console free|no per-person charge/.test(plain(tier)), plain(tier).replace(/\s+/g, ' ').slice(0, 160));
} catch (err) {
  crashed = true;
  console.error(`ERROR ${err.stack || err.message}`);
} finally {
  await browser.close();
}

for (const r of RETIRED) console.log(`RETIRED  ${r}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed${crashed ? ', run did not finish' : ''}`);
process.exit(failed || crashed ? 1 : 0);
