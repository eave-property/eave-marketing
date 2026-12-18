// Contract test for the wave 2 search pages and the guides index.
// Usage:
//   NODE_PATH=<qa dir>/node_modules node scripts/qa/search-pages.test.mjs [--base http://localhost:3456]
// Needs puppeteer-core (found through NODE_PATH), a local Chrome, and the
// static server running from the repo root.
//
// What it checks:
//   1. Each search page has a <main data-door> and Start free in the bar and
//      the phone menu opens that door, the same one as the body buttons.
//   2. Every sign-up button on the three pages reads at 4.5:1 or better.
//   3. Seasonal checklist filter: a task with data-sys shows while any of its
//      systems is ticked; a task with data-sys-all drops off when any one of
//      them is unticked.
//   4. "Clear my ticks" moves focus to the count, and the season badge is
//      separated from the season's name by a space.
//   5. Inspection report checklist: every row is 44 px tall or more, no row
//      has a link inside its label, ticks survive a reload and can be cleared.
//   6. With JavaScript off both checklists are plain lists with every task.
//   7. /guides: the hub links are 44 px tall on a phone and a desktop, and the
//      inspection report guide sits under Owning.
//   8. At 390 wide no breadcrumb line on the two door-template pages starts
//      with a bare slash, and neither page scrolls sideways.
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

const HM = '/guides/home-maintenance-checklist/';
const GPT = '/guides/cant-i-just-use-chatgpt/';
const IR = '/guides/home-inspection-to-upkeep-plan/';
const PAGES = [[HM, '/welcome/settled'], [GPT, '/welcome/settled'], [IR, '/welcome/moved-in']];

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n      ${detail}` : ''}`);
}

async function open(browser, path, width, height, js = true) {
  const page = await browser.newPage();
  await page.setJavaScriptEnabled(js);
  await page.setViewport({ width, height });
  await page.goto(new URL(path, base).href, { waitUntil: 'networkidle0' });
  return page;
}

// Runs in the page: contrast of an element's text against the nearest solid
// background behind it.
function contrastOf(el) {
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  let bg = null;
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const c = rgb(getComputedStyle(n).backgroundColor);
    if (c.length === 3 || (c.length === 4 && c[3] === 1)) { bg = c; break; }
  }
  if (!bg) bg = [255, 255, 255];
  const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
});
let crashed = false;
try {
  // ── 1 and 2: doors and button contrast ───────────────────────────────────
  for (const [path, door] of PAGES) {
    const page = await open(browser, path, 1280, 900);
    const d = await page.evaluate((contrastSrc) => {
      const contrast = new Function(`return (${contrastSrc})`)();
      const main = document.querySelector('main');
      const next = (a) => { try { return new URL(a.href).searchParams.get('next'); } catch { return null; } };
      const signups = main ? [...main.querySelectorAll('a[href*="login?mode=signup"]')] : [];
      return {
        main: !!main && main.id === 'content',
        door: main ? main.getAttribute('data-door') : null,
        nav: [...document.querySelectorAll('a.nav-cta')].map(next),
        body: signups.map(next),
        contrast: signups.map((a) => Math.round(contrast(a) * 100) / 100),
      };
    }, contrastOf.toString());
    check(`${path} has a main landmark that names ${door}`, d.main && d.door === door, JSON.stringify(d));
    check(`${path} Start free in the bar and the phone menu opens ${door}`,
      d.nav.length === 2 && d.nav.every((n) => n === door), JSON.stringify(d.nav));
    check(`${path} body sign-up buttons open the same door`,
      d.body.length > 0 && d.body.every((n) => n === door), JSON.stringify(d.body));
    check(`${path} sign-up buttons read at 4.5:1 or better`,
      d.contrast.length > 0 && d.contrast.every((c) => c >= 4.5), JSON.stringify(d.contrast));
    await page.close();
  }

  // ── 3 and 4: the seasonal checklist ──────────────────────────────────────
  {
    const page = await open(browser, HM, 1280, 900);
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle0' });
    const hidden = (id) => page.$eval(`li[data-task="${id}"]`, (li) => li.hidden);
    const toggle = (sys) => page.click(`input[name="sys"][value="${sys}"]`);

    check('filter change shows with every system ticked', !(await hidden('fall-filter')), '');
    await toggle('ac');
    check('any-of: filter change still shows with central air unticked and a furnace ticked', !(await hidden('fall-filter')), '');
    await toggle('heat');
    check('any-of: filter change drops off with both unticked', await hidden('fall-filter'), '');
    await toggle('ac'); await toggle('heat');

    check('sprinkler blow-out shows with sprinklers and freezing winters ticked', !(await hidden('fall-sprinklers-blow')), '');
    await toggle('sprinklers');
    check('all-of: sprinkler blow-out drops off with the sprinkler system unticked', await hidden('fall-sprinklers-blow'), '');
    await toggle('sprinklers'); await toggle('freeze');
    check('all-of: sprinkler blow-out drops off with freezing winters unticked', await hidden('fall-sprinklers-blow'), '');
    await toggle('freeze');
    check('sprinkler blow-out comes back with both ticked again', !(await hidden('fall-sprinklers-blow')), '');

    await page.click('li[data-task="spring-roof"] input');
    await page.click('[data-checklist-reset]');
    const after = await page.evaluate(() => ({
      focusOnStatus: document.activeElement === document.querySelector('[data-checklist-status]'),
      status: document.querySelector('[data-checklist-status]').textContent,
      ticked: document.querySelectorAll('.hm-task input:checked').length,
    }));
    check('Clear my ticks clears them and moves focus to the count',
      after.focusOnStatus && after.ticked === 0 && /^0 of \d+ done$/.test(after.status), JSON.stringify(after));
    const badge = await page.evaluate(() => {
      const tag = document.querySelector('.hm-now');
      return tag ? tag.parentNode.textContent : null;
    });
    check('season badge is separated from the season name', badge !== null && / This season$/.test(badge), String(badge));
    await page.close();
  }

  // ── 5: the inspection report checklist ───────────────────────────────────
  {
    const page = await open(browser, IR, 1280, 900);
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle0' });
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-checklist="inspection-report"] .hm-task')].map((l) => ({
      h: Math.round(l.getBoundingClientRect().height), link: !!l.querySelector('a'),
    })));
    check('inspection checklist has 11 tick rows, each 44 px tall or more',
      rows.length === 11 && rows.every((r) => r.h >= 44), JSON.stringify(rows.map((r) => r.h)));
    check('no inspection checklist label holds a link', rows.every((r) => !r.link), '');
    await page.click('li[data-task="ir-3"] input');
    await page.reload({ waitUntil: 'networkidle0' });
    const kept = await page.$eval('li[data-task="ir-3"] input', (i) => i.checked);
    const resetOn = await page.$eval('[data-checklist-reset]', (b) => !b.disabled && b.getBoundingClientRect().height >= 44);
    check('an inspection tick survives a reload and the clear button is live', kept && resetOn, `${kept} ${resetOn}`);
    await page.click('[data-checklist-reset]');
    const cleared = await page.$eval('li[data-task="ir-3"] input', (i) => !i.checked);
    check('Clear my ticks clears the inspection checklist', cleared, '');
    await page.close();
  }

  // ── 6: JavaScript off ────────────────────────────────────────────────────
  for (const [path, count] of [[HM, 47], [IR, 11]]) {
    const page = await open(browser, path, 390, 844, false);
    const d = await page.evaluate(() => {
      const root = document.querySelector('[data-checklist]');
      const items = [...root.querySelectorAll('li[data-task]')];
      return {
        items: items.length,
        seen: items.filter((li) => li.getBoundingClientRect().height > 0).length,
        tools: root.querySelector('[data-checklist-tools]').getBoundingClientRect().height,
      };
    });
    check(`${path} with JavaScript off lists all ${count} tasks and hides the tools`,
      d.items === count && d.seen === count && d.tools === 0, JSON.stringify(d));
    await page.close();
  }

  // ── 7: the guides index ──────────────────────────────────────────────────
  for (const width of [390, 1280]) {
    const page = await open(browser, '/guides/', width, 900);
    const d = await page.evaluate(() => ({
      hubs: [...document.querySelectorAll('.hub-up a')].map((a) => ({ href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height) })),
      owning: !!document.querySelector('#owning a.topic-card[href="/guides/home-inspection-to-upkeep-plan"]'),
      buying: !!document.querySelector('#buying a.topic-card[href="/guides/home-inspection-to-upkeep-plan"]'),
    }));
    check(`/guides at ${width}: four hub links, each 44 px tall or more`,
      d.hubs.length === 4 && d.hubs.every((x) => x.h >= 44), JSON.stringify(d.hubs));
    if (width === 1280) check('/guides lists the inspection report guide under Owning only', d.owning && !d.buying, JSON.stringify(d));
    await page.close();
  }

  // ── 8: phone breadcrumb and sideways scroll ──────────────────────────────
  for (const path of [HM, GPT]) {
    const page = await open(browser, path, 390, 844);
    const d = await page.evaluate(() => {
      const lis = [...document.querySelectorAll('.hm-crumb li')];
      const left = Math.min(...lis.map((li) => li.getBoundingClientRect().left));
      // A line starts with a slash when a separator is the first thing on it.
      const bare = lis.some((li) => {
        const before = getComputedStyle(li, '::before').content;
        return before && before !== 'none' && Math.abs(li.getBoundingClientRect().left - left) < 1;
      });
      const links = [...document.querySelectorAll('.hm-crumb a')].map((a) => Math.round(a.getBoundingClientRect().height));
      return { bare, links, overflow: document.documentElement.scrollWidth > window.innerWidth };
    });
    check(`${path} at 390: no breadcrumb line starts with a slash, links are 44 px tall`,
      !d.bare && d.links.every((h) => h >= 44), JSON.stringify(d));
    check(`${path} at 390 does not scroll sideways`, !d.overflow, '');
    await page.close();
  }
} catch (err) {
  crashed = true;
  console.error(`ERROR ${err.stack || err.message}`);
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed${crashed ? ', run did not finish' : ''}`);
process.exit(failed || crashed ? 1 : 0);
