// Contract test for the journey homepage.
// Usage:
//   NODE_PATH=<qa dir>/node_modules node scripts/qa/journey.test.mjs [--base http://localhost:3456]
// Needs puppeteer-core (found through NODE_PATH), a local Chrome, and the
// static server running from the repo root.
//
// What it checks:
//   1. Nine .j-chapter sections, in order 1 to 9.
//   2. Each chapter has one h2 and one .e-caption__exit with an allowed href.
//   3. The first focusable element after the nav is "Skip the tour" -> #ch-9.
//   4. Reduced motion: nothing fixed or sticky inside a chapter, nine captions visible.
//   5. 390 wide: document height is at most 12 viewport heights.
//   6. 1440 wide: the pinned scroll length is 18 to 22 viewport heights.
//   7. The served HTML holds every storyboard caption line.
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
const url = new URL('/', base).href;

const CHAPTERS = 9;
const EXITS = ['/for/new-homeowners', '/residential', '/for/landlords', '/features/diy-or-pro',
  '/commercial', '/partners', '/sellers', '/buyers', '/pricing'];
// The storyboard's line for each chapter, 1 to 9.
const CAPTIONS = [
  'Drop in the closing folder. Eave works out what you have and what\'s due.',
  'Start with the one thing that\'s been nagging you.',
  'Every property you own, in one place.',
  'Every job planned both ways, do it yourself or hire it out, with the exact part.',
  'The building\'s memory, for the people who run buildings.',
  'A closing gift your client keeps using.',
  'Hand the next owner the manual you never got.',
  'See what the listing doesn\'t say, for every home you\'re considering.',
  'Your property\'s memory.',
];
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${detail}` : ''}`);
};

// Plain text of an HTML string: tags out, entities decoded, quotes straightened.
const plain = (s) => s
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, '')
  .replace(/&(rsquo|lsquo|apos|#39|#x27|#8217|#8216);/gi, '\'')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/[\u2018\u2019]/g, '\'')
  .replace(/\s+/g, ' ');

const executablePath = process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await puppeteer.launch({ executablePath, headless: true,
  args: ['--hide-scrollbars', '--no-first-run'] });

async function open({ width, height }, { reduced = false } = {}) {
  const mobile = width < 768;
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile, hasTouch: mobile });
  if (reduced) {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  }
  const res = await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
  if (!res || !res.ok()) throw new Error(`${url}: HTTP ${res ? res.status() : 'no response'}`);
  await page.evaluate(() => document.fonts && document.fonts.ready);
  // Give the scroll script a moment to measure and lay out its pins.
  await new Promise((r) => setTimeout(r, 500));
  return page;
}

let crashed = false;
try {
  // ── 1 and 2: chapter markup ────────────────────────────────────────────
  const desktop = await open(DESKTOP);
  const chapters = await desktop.evaluate(() =>
    [...document.querySelectorAll('.j-chapter')].map((el) => ({
      id: el.id,
      chapter: el.dataset.chapter || '',
      h2: el.querySelectorAll('h2').length,
      exits: [...el.querySelectorAll('.e-caption__exit')].map((a) => a.getAttribute('href') || ''),
    })));

  check(`nine .j-chapter elements`, chapters.length === CHAPTERS, `found ${chapters.length}`);
  const order = chapters.map((c) => c.chapter).join(',');
  const wanted = Array.from({ length: CHAPTERS }, (_, i) => String(i + 1)).join(',');
  check('chapters run 1 to 9 in order', order === wanted && chapters.every((c) => c.id === `ch-${c.chapter}`),
    `data-chapter order: ${order || '(none)'}`);

  const badH2 = chapters.filter((c) => c.h2 !== 1).map((c) => `${c.id || '?'} has ${c.h2}`);
  check('each chapter has one h2', chapters.length === CHAPTERS && !badH2.length,
    badH2.join('; ') || (chapters.length ? '' : 'no chapters to check'));

  const badExit = chapters.filter((c) => c.exits.length !== 1 || !EXITS.includes(c.exits[0]))
    .map((c) => `${c.id || '?'}: ${c.exits.length ? c.exits.join(' ') : 'no exit link'}`);
  check('each chapter has one .e-caption__exit with an allowed href',
    chapters.length === CHAPTERS && !badExit.length,
    badExit.join('; ') || (chapters.length ? '' : 'no chapters to check'));

  // ── 3: keyboard path ───────────────────────────────────────────────────
  const first = await desktop.evaluate(() => {
    const nav = document.querySelector('nav.e-nav');
    if (!nav) return { error: 'no nav.e-nav' };
    const shown = (el) => {
      if (!el.getClientRects().length) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none';
    };
    const focusable = [...document.querySelectorAll(
      'a[href], button, input, select, textarea, summary, [tabindex]')]
      .filter((el) => !el.disabled && el.tabIndex >= 0 && shown(el));
    const next = focusable.find((el) => !nav.contains(el) &&
      (nav.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING));
    if (!next) return { error: 'nothing focusable after the nav' };
    return { tag: next.tagName.toLowerCase(), text: next.textContent.trim().replace(/\s+/g, ' '),
      href: next.getAttribute('href') || '' };
  });
  check('first focusable element after the nav is "Skip the tour" pointing at #ch-9',
    !first.error && first.tag === 'a' && /^skip the tour$/i.test(first.text) && first.href === '#ch-9',
    first.error || `found <${first.tag}> "${first.text.slice(0, 60)}" href="${first.href}"`);

  // ── 6: desktop pinned scroll length ────────────────────────────────────
  // Measured as the laid-out extent of the tour at scroll 0, from the top of
  // chapter 1 to the bottom of chapter 9, counting any pin spacers the scroll
  // script wraps round a chapter.
  const pinned = await desktop.evaluate(() => {
    const list = [...document.querySelectorAll('.j-chapter')];
    if (!list.length) return null;
    const outer = (el) => {
      let node = el;
      while (node.parentElement && node.parentElement.classList.contains('pin-spacer')) {
        node = node.parentElement;
      }
      return node;
    };
    window.scrollTo(0, 0);
    const top = outer(list[0]).getBoundingClientRect().top;
    const bottom = outer(list[list.length - 1]).getBoundingClientRect().bottom;
    return (bottom - top) / window.innerHeight;
  });
  check('at 1440 the pinned scroll length is 18 to 22 viewport heights',
    pinned !== null && pinned >= 18 && pinned <= 22,
    pinned === null ? 'no chapters to measure' : `measured ${pinned.toFixed(1)} viewport heights`);
  await desktop.close();

  // ── 4: reduced motion ──────────────────────────────────────────────────
  for (const size of [DESKTOP, PHONE]) {
    const page = await open(size, { reduced: true });
    const rm = await page.evaluate(() => {
      const pinnedEls = [];
      for (const ch of document.querySelectorAll('.j-chapter')) {
        for (const el of [ch, ...ch.querySelectorAll('*')]) {
          const pos = getComputedStyle(el).position;
          if (pos === 'fixed' || pos === 'sticky') {
            pinnedEls.push(`${ch.id} ${el.tagName.toLowerCase()}.${[...el.classList].join('.')} (${pos})`);
          }
        }
      }
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return false;
        for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
        }
        return true;
      };
      const captions = [...document.querySelectorAll('.j-chapter .e-caption')];
      return { chapters: document.querySelectorAll('.j-chapter').length, pinnedEls,
        captions: captions.length, visible: captions.filter(visible).length };
    });
    check(`reduced motion at ${size.width}: nothing fixed or sticky inside a chapter`,
      rm.chapters === CHAPTERS && !rm.pinnedEls.length,
      rm.chapters !== CHAPTERS ? `found ${rm.chapters} chapters` : rm.pinnedEls.slice(0, 5).join('; '));
    check(`reduced motion at ${size.width}: all nine captions visible`,
      rm.visible === CHAPTERS, `${rm.visible} of ${rm.captions} captions visible`);
    await page.close();
  }

  // ── 5: phone scroll length ─────────────────────────────────────────────
  const phone = await open(PHONE);
  const phoneLen = await phone.evaluate(() => ({
    chapters: document.querySelectorAll('.j-chapter').length,
    screens: document.documentElement.scrollHeight / window.innerHeight,
  }));
  check('at 390 wide the document is at most 12 viewport heights tall',
    phoneLen.chapters === CHAPTERS && phoneLen.screens <= 12,
    `measured ${phoneLen.screens.toFixed(1)} viewport heights with ${phoneLen.chapters} chapters`);
  await phone.close();

  // ── 7: served HTML, as a crawler gets it ───────────────────────────────
  const res = await fetch(url);
  const text = plain(await res.text());
  const missing = CAPTIONS.map((line, i) => ({ line, n: i + 1 })).filter(({ line }) => !text.includes(line));
  check('served HTML contains every caption line', res.ok && !missing.length,
    missing.map(({ n, line }) => `ch ${n}: "${line}"`).join('\n      '));
} catch (err) {
  crashed = true;
  console.error(`ERROR ${err.stack || err.message}`);
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed${crashed ? ', run did not finish' : ''}`);
process.exit(failed || crashed ? 1 : 0);
