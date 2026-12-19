// Contract test for the front-door pages.
// Usage:
//   NODE_PATH=<qa dir>/node_modules node scripts/qa/doors.test.mjs [--base http://localhost:3456]
// Needs puppeteer-core (found through NODE_PATH), a local Chrome, and the
// static server running from the repo root.
//
// What it checks, on each of the seven door pages:
//   1. <main data-door> names the page's app door, and Start free in the bar
//      and in the phone menu opens that door (on /commercial, the interest
//      form on the page).
//   2. Every sign-up link in the page body carries a door (next=...).
//   3. Store badges: one pair tagged with the door on the five owner pages,
//      none on /partners or /commercial.
//   4. An ad visit (utm_source=google&utm_medium=cpc&utm_campaign=spring)
//      keeps its own source, medium and campaign on the door badges and the
//      footer store links; the door moves to utm_content.
//   5. At 390 wide the door's screen is a phone capture or a crop: the image
//      the browser picked is at most 700 px wide, so app text stays legible.
//   6. At 1440 wide no door screen is drawn wider than its image.
//   7. /commercial shows no dollar figure, and neither does /pricing#commercial.
//   8. /buyers links the Under contract door from its escrow stage.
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

// path, the app door, the badge campaign (null: no badges on the page)
const DOORS = [
  ['/for/new-homeowners/', '/welcome/moved-in', 'moved-in'],
  ['/residential/', '/welcome/settled', 'settled'],
  ['/buyers/', '/welcome/buying', 'buying'],
  ['/sellers/', '/welcome/selling', 'selling'],
  ['/for/landlords/', '/welcome/rental', 'landlords'],
  ['/partners/', '/welcome?entry=self&actor=agent', null],
  ['/commercial/', '#waitlist', null],
];
// Other doors a page may also link from its body.
const ALSO = { '/sellers/': ['/welcome/selling-and-buying'], '/buyers/': ['/welcome/under-contract?stage=under_contract'] };
const AD = 'utm_source=google&utm_medium=cpc&utm_campaign=spring';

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
  for (const [path, door, campaign] of DOORS) {
    // ── 1 to 3 and 6: desktop ────────────────────────────────────────────
    const page = await open(browser, path, 1440, 900);
    const d = await page.evaluate(() => {
      const main = document.querySelector('main');
      const next = (a) => { try { return new URL(a.href).searchParams.get('next'); } catch { return null; } };
      return {
        door: main.getAttribute('data-door'),
        nav: [...document.querySelectorAll('a.nav-cta')].map((a) => ({ href: a.getAttribute('href'), next: next(a) })),
        signups: [...main.querySelectorAll('a[href*="login?mode=signup"]')].map(next),
        badges: [...main.querySelectorAll('a.e-door__badge')].map((a) => a.getAttribute('href')),
        wide: [...main.querySelectorAll('.e-door__screen figure img')].map((img) => ({
          src: img.currentSrc.split('/').pop(), shown: Math.round(img.getBoundingClientRect().width), natural: img.naturalWidth,
        })),
      };
    });
    check(`${path} main names its door`, d.door === door, `data-door is ${d.door}`);
    const navOk = d.nav.length === 2 && d.nav.every((a) => (door.startsWith('#') ? a.href === door : a.next === door));
    check(`${path} Start free in the bar and the phone menu opens ${door}`, navOk, JSON.stringify(d.nav));
    const allowed = [door, ...(ALSO[path] || [])];
    check(`${path} every sign-up link in the body carries a door`,
      d.signups.every((n) => allowed.includes(n)) && (door.startsWith('#') ? d.signups.length === 0 : d.signups.length > 0),
      JSON.stringify(d.signups));
    if (campaign) {
      check(`${path} one pair of badges tagged ${campaign}`,
        d.badges.length === 2 && d.badges.every((h) => h.includes(`utm_source=site&utm_medium=door&utm_campaign=${campaign}`)),
        JSON.stringify(d.badges));
    } else {
      check(`${path} has no store badges`, d.badges.length === 0, JSON.stringify(d.badges));
    }
    check(`${path} at 1440 no door screen is drawn wider than its image`,
      d.wide.length > 0 && d.wide.every((i) => i.natural > 0 && i.shown <= i.natural), JSON.stringify(d.wide));
    await page.close();

    // ── 4: an ad visit keeps its own campaign on the badges ───────────────
    if (campaign) {
      const ad = await open(browser, `${path}?${AD}`, 1440, 900);
      const links = await ad.evaluate(() => [...document.querySelectorAll('a[href^="/get/"]')].map((a) => a.getAttribute('href')));
      const bad = links.filter((h) => {
        const q = new URLSearchParams(h.split('?')[1] || '');
        return q.get('utm_source') !== 'google' || q.get('utm_medium') !== 'cpc' || q.get('utm_campaign') !== 'spring';
      });
      const badge = links.find((h) => h.includes('utm_content='));
      check(`${path} an ad visit keeps its source, medium and campaign on every store link`,
        links.length >= 4 && !bad.length && !!badge && badge.includes(`utm_content=${campaign}`),
        `links: ${JSON.stringify(links)}`);
      await ad.close();
    }

    // ── 5: phone ─────────────────────────────────────────────────────────
    const phone = await open(browser, path, 390, 844);
    // Lazy images load only once they are near the screen: bring each one in.
    await phone.evaluate(async () => {
      for (const img of document.querySelectorAll('main .e-door__screen figure img, main .c-shots img')) {
        img.scrollIntoView({ block: 'center' });
        if (!img.complete || !img.naturalWidth) await new Promise((res) => { img.onload = res; img.onerror = res; setTimeout(res, 4000); });
      }
    });
    const p = await phone.evaluate(() => [...document.querySelectorAll('main .e-door__screen figure img, main .c-shots img')].map((img) => ({
      src: img.currentSrc.split('/').pop(), natural: img.naturalWidth, shown: Math.round(img.getBoundingClientRect().width),
    })));
    check(`${path} at 390 every door screen is a phone capture or a crop`,
      p.length > 0 && p.every((i) => i.natural > 0 && i.natural <= 700), JSON.stringify(p));
    await phone.close();
  }

  // ── 7: Commercial shows no price ───────────────────────────────────────
  const plain = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
  const com = await (await fetch(new URL('/commercial/', base))).text();
  const comMain = plain(com.slice(com.indexOf('<main'), com.indexOf('</main>')));
  check('/commercial shows no dollar figure and says By invitation',
    !/\$\s?\d/.test(comMain) && comMain.includes('By invitation'), (comMain.match(/.{0,30}\$\s?\d.{0,20}/) || [''])[0]);
  const pr = await (await fetch(new URL('/pricing/', base))).text();
  const a = pr.indexOf('id="commercial"');
  const block = plain(pr.slice(a, pr.indexOf('<div class="pr-group" id="transactions"', a)));
  check('/pricing#commercial shows no dollar figure and says By invitation',
    a > 0 && !/\$\s?\d/.test(block) && block.includes('By invitation'), (block.match(/.{0,30}\$\s?\d.{0,20}/) || [''])[0]);

  // ── 8: the Under contract door ─────────────────────────────────────────
  const buy = await (await fetch(new URL('/buyers/', base))).text();
  const esc = buy.slice(buy.indexOf('id="escrow"'), buy.indexOf('</li>', buy.indexOf('id="escrow"')));
  check('/buyers links the Under contract door from its escrow stage',
    esc.includes('next=%2Fwelcome%2Funder-contract%3Fstage%3Dunder_contract'), '');
} catch (err) {
  crashed = true;
  console.error(`ERROR ${err.stack || err.message}`);
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed${crashed ? ', run did not finish' : ''}`);
process.exit(failed || crashed ? 1 : 0);
