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
//   8. Pinned tour: every exit and price link on screen takes the click, at
//      30%, 60% and 85% of each chapter; a real click on one navigates.
//   9. Pinned tour: every screen and price callout is fully opaque for about
//      300 px of scroll or more.
//  10. Rail buttons jump, move focus to the chapter's h2 and set the door. The
//      rail hides past the last chapter, over the FAQ and footer.
//  11. No layout shift on load at 1440, and the opening text holds 4.5:1 over
//      the first plate at 1100, 1440 and 1920 wide (sampled from pixels).
//  12. The tour runs from 1024x560 up: at laptop window sizes it is pinned,
//      nothing in a chapter is cut off, the chapter list, copy and panel stay
//      apart and every link takes the click. Below that the page is stacked,
//      with the pill and no rail. Late libraries still start the tour.
//  13. Phones, with and without reduced motion: the pill opens, jumps, closes
//      and moves focus; Start free is on screen in every chapter with that
//      chapter's door; GA4 gets a journey_chapter event per chapter.
//  14. JavaScript off: nine captions and exits visible, nothing pinned, the
//      pill is the chapter menu.
//
// python3 -m http.server sometimes resets a connection on a cold start. A page
// load with a failed same-origin request is retried, and the run stops with a
// clear message if it keeps failing, so no check runs against a half-loaded page.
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

const origin = new URL(url).origin;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open({ width, height }, { reduced = false, js = true, scale } = {}) {
  const mobile = width < 768;
  let lastFailed = [];
  for (let attempt = 1; attempt <= 4; attempt++) {
    const page = await browser.newPage();
    const failed = [];
    page.on('requestfailed', (r) => {
      // With JavaScript off Chrome drops script requests, the preloads included.
      if (!js && r.resourceType() === 'script') return;
      if (r.url().startsWith(origin)) failed.push(r.url());
    });
    await page.setViewport({ width, height, deviceScaleFactor: scale || (mobile ? 2 : 1),
      isMobile: mobile, hasTouch: mobile });
    await page.setJavaScriptEnabled(js);
    if (reduced) {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    }
    // Layout shifts, from the first paint on.
    await page.evaluateOnNewDocument(() => {
      window.__cls = 0;
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
      } catch (e) { /* not supported */ }
    });
    const res = await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
    if (!res || !(res.ok() || res.status() === 304)) throw new Error(`${url}: HTTP ${res ? res.status() : 'no response'}`);
    if (failed.length) { lastFailed = failed; await page.close(); continue; }
    await page.evaluate(() => document.fonts && document.fonts.ready);
    if (js && !reduced) {
      // With motion allowed the scroll script must have built its timelines.
      try {
        await page.waitForFunction(() => document.documentElement.classList.contains('j-ready') &&
          !!window.ScrollTrigger, { timeout: 8000 });
      } catch {
        throw new Error(`${url} at ${width}x${height}: journey.js never became ready (html class "${
          await page.evaluate(() => document.documentElement.className)}")`);
      }
    }
    // Give the scroll script a moment to measure and lay out its pins.
    await sleep(500);
    return page;
  }
  throw new Error(`same-origin requests kept failing after 4 loads: ${lastFailed.join(', ')}.` +
    ' Restart the static server and run again.');
}

// Scroll the pinned tour to a point (0 to 1) in chapter n and let the scrub settle.
async function seek(page, n, at) {
  await page.evaluate((n, at) => {
    const r = document.querySelector(`#ch-${n} .j-track`).getBoundingClientRect();
    window.scrollTo(0, Math.round(r.top + window.pageYOffset + (r.height - window.innerHeight) * at));
  }, n, at);
  await sleep(650);
}

// Scroll the stacked layout so chapter n sits under the nav.
async function seekFlow(page, n) {
  await page.evaluate((n) => {
    const nav = document.querySelector('nav.e-nav');
    const top = document.getElementById(`ch-${n}`).getBoundingClientRect().top + window.pageYOffset;
    window.scrollTo(0, Math.max(0, Math.round(top - (nav ? nav.offsetHeight : 0) + 40)));
  }, n);
  await sleep(350);
}

// Start free in the bar: on screen, a full-size target, pointing at the chapter's door.
const startFree = (page, n) => page.evaluate((n) => {
  const a = document.querySelector('nav.e-nav a.nav-cta');
  if (!a) return { ok: false, why: 'no a.nav-cta in the bar' };
  const r = a.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return { ok: false, why: 'not displayed' };
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (!hit || !a.contains(hit)) return { ok: false, why: 'covered' };
  if (r.height < 44) return { ok: false, why: `only ${Math.round(r.height)}px tall` };
  const door = document.getElementById(`ch-${n}`).getAttribute('data-door') || '';
  const next = new URL(a.href).searchParams.get('next') || '';
  if (next !== door) return { ok: false, why: `door is "${next}", chapter wants "${door}"` };
  return { ok: true };
}, n);

// The pill on a stacked page: opens, jumps to chapter 5, closes, moves focus.
async function pillJump(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('.j-pill > summary');
  const opened = await page.evaluate(() => document.querySelector('.j-pill').open);
  await page.click('.j-pill a.e-pill__item[href="#ch-5"]');
  await sleep(500);
  return page.evaluate((opened) => ({
    opened,
    closed: !document.querySelector('.j-pill').open,
    focus: document.activeElement ? document.activeElement.id : '',
    top: Math.round(document.getElementById('ch-5').getBoundingClientRect().top),
    label: document.querySelector('.j-pill__now').textContent.trim(),
  }), opened);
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

  // ── 11a: no layout shift on load ───────────────────────────────────────
  const cls = await desktop.evaluate(() => window.__cls);
  check('at 1440 the load shifts the layout by less than 0.1', cls < 0.1, `layout shift ${cls.toFixed(3)}`);

  // ── 9: every screen and price callout holds for about 300 px ───────────
  const holds = await desktop.evaluate(() => {
    const out = [];
    const STEPS = 500;
    for (const ch of document.querySelectorAll('.j-chapter')) {
      const track = ch.querySelector('.j-track');
      const pin = ch.querySelector('.j-pin');
      const st = window.ScrollTrigger.getAll().find((t) => t.trigger === track);
      if (!st || !st.animation) { out.push({ id: ch.id, what: 'no timeline', px: 0 }); continue; }
      const tl = st.animation;
      const was = tl.progress();
      const len = st.end - st.start;
      const els = [...ch.querySelectorAll('.e-price, .j-focus')];
      const run = els.map(() => 0), best = els.map(() => 0);
      for (let i = 0; i <= STEPS; i++) {
        tl.progress(i / STEPS);
        els.forEach((el, k) => {
          let o = 1;
          for (let n = el; n && n !== pin; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
          run[k] = o > 0.995 ? run[k] + 1 : 0;
          best[k] = Math.max(best[k], run[k]);
        });
      }
      tl.progress(was);
      els.forEach((el, k) => out.push({ id: ch.id,
        what: el.matches('.e-price') ? `price "${el.getAttribute('aria-label')}"` :
          `screen "${(el.querySelector('.j-screen__title') || {}).textContent || el.querySelector('.j-shot img').alt}"`,
        px: Math.round(best[k] / STEPS * len) }));
    }
    window.ScrollTrigger.update();
    return out;
  });
  const brief = holds.filter((h) => h.px < 290);
  check('every screen and price callout is fully opaque for about 300 px of scroll',
    holds.length > 0 && !brief.length,
    brief.length ? brief.map((h) => `${h.id} ${h.what}: ${h.px}px`).join('; ')
      : `shortest: ${Math.min(...holds.map((h) => h.px))}px of ${holds.length} elements`);

  // ── 8: links on screen take the click ──────────────────────────────────
  const dead = [], unseen = [];
  const seenPrice = new Set(), allPrice = new Set();
  for (let n = 1; n <= CHAPTERS; n++) {
    for (const at of [0.3, 0.6, 0.85]) {
      await seek(desktop, n, at);
      const links = await desktop.evaluate((n) => {
        const ch = document.getElementById(`ch-${n}`);
        const pin = ch.querySelector('.j-pin');
        return [...ch.querySelectorAll('.e-caption__exit, .e-price__link')].map((a, i) => {
          const r = a.getBoundingClientRect();
          let o = 1;
          for (let el = a; el && el !== pin.parentElement; el = el.parentElement) o *= Number(getComputedStyle(el).opacity);
          const visible = o > 0.9 && r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
          const hit = visible ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
          return { key: `ch-${n} ${a.className.split(' ')[0]} ${i}`, exit: a.matches('.e-caption__exit'),
            text: a.textContent.trim(), visible, live: !!hit && a.contains(hit),
            got: hit ? `${hit.closest('.j-chapter') ? hit.closest('.j-chapter').id : ''} ${hit.tagName.toLowerCase()}.${hit.className}` : '' };
        });
      }, n);
      for (const l of links) {
        if (!l.exit) { allPrice.add(l.key); if (l.visible) seenPrice.add(l.key); }
        if (l.exit && !l.visible) unseen.push(`ch-${n} exit at ${at * 100}%`);
        if (l.visible && !l.live) dead.push(`ch-${n} "${l.text}" at ${at * 100}% (click lands on ${l.got})`);
      }
    }
  }
  for (const key of allPrice) if (!seenPrice.has(key)) unseen.push(`${key} never on screen`);
  check('pinned tour: each exit link is on screen at 30%, 60% and 85%, each price link at one of them',
    !unseen.length, unseen.slice(0, 8).join('; '));
  check('pinned tour: every exit and price link on screen takes the click', !dead.length,
    dead.slice(0, 8).join('; '));

  // ── 10: the rail ───────────────────────────────────────────────────────
  // The rail sits on the left and stays hidden under the opening, so click it
  // once chapter 1 is under way.
  await seek(desktop, 1, 0.2);
  await sleep(300);
  await desktop.click('.j-rail .e-rail__item[data-chapter="7"]');
  await sleep(700);
  const rail = await desktop.evaluate(() => {
    const ch = document.getElementById('ch-7');
    const cap = ch.querySelector('.e-caption');
    const a = document.querySelector('nav.e-nav a.nav-cta');
    return { focus: document.activeElement ? document.activeElement.id : '',
      hash: window.location.hash,
      current: (document.querySelector('.e-rail__item[aria-current="step"]') || { dataset: {} }).dataset.chapter || '',
      caption: Number(getComputedStyle(cap).opacity), hud: ch.classList.contains('is-hud'),
      next: new URL(a.href).searchParams.get('next') || '' };
  });
  check('rail: a chapter button jumps, moves focus to its h2 and sets the Start free door',
    rail.focus === 'ch-7-title' && rail.hash === '#ch-7' && rail.current === '7' && rail.caption > 0.99 &&
    rail.hud && rail.next === '/welcome/selling', JSON.stringify(rail));

  // The rail is fixed, so it has to leave before the FAQ and footer scroll under it.
  const railAt = () => desktop.evaluate(() => {
    const c = getComputedStyle(document.querySelector('.j-rail'));
    return { shown: c.visibility === 'visible' && Number(c.opacity) > 0.9,
      current: (document.querySelector('.e-rail__item[aria-current="step"]') || { dataset: {} }).dataset.chapter || '' };
  });
  await desktop.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await sleep(700);
  const atFoot = await railAt();
  await seek(desktop, 9, 0.75);
  await sleep(700);
  const atNine = await railAt();
  check('rail: gone at the footer with chapter 9 current, back when chapter 9 is on screen',
    !atFoot.shown && atFoot.current === '9' && atNine.shown && atNine.current === '9',
    JSON.stringify({ atFoot, atNine }));

  // A real click, where the next chapter's track used to sit over the link.
  await seek(desktop, 5, 0.7);
  const spot = await desktop.evaluate(() => {
    const r = document.querySelector('#ch-5 .e-caption__exit').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await Promise.all([
    desktop.waitForNavigation({ timeout: 8000 }).catch(() => null),
    desktop.mouse.click(spot.x, spot.y),
  ]);
  const landed = new URL(desktop.url()).pathname;
  check('pinned tour: a mouse click on the chapter 5 exit at 70% opens /commercial',
    landed.startsWith('/commercial'), `ended on ${landed}`);
  await desktop.close();

  // ── 11b: opening text over the first plate ─────────────────────────────
  for (const size of [{ width: 1100, height: 680 }, DESKTOP, { width: 1920, height: 1080 }]) {
    const page = await open(size);
    const texts = await page.evaluate(() => {
      window.scrollTo(0, 0);
      const pinned = document.documentElement.classList.contains('j-on');
      const els = [...document.querySelectorAll('.j-open .e-label, .j-open .e-display, .j-open .e-lede, .j-open__links a, .j-open .j-cue')]
        .filter((el) => el.getClientRects().length);
      return { pinned, items: els.map((el) => {
        const r = el.getBoundingClientRect();
        return { name: el.className || el.textContent.trim(), color: getComputedStyle(el).color,
          x: Math.floor(r.left), y: Math.floor(r.top), w: Math.ceil(r.width), h: Math.ceil(r.height) };
      }) };
    });
    await page.addStyleTag({ content: '.j-open, .j-open * { color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; }' });
    await sleep(100);
    const shot = await page.screenshot({ encoding: 'base64', type: 'png' });
    const worst = await page.evaluate(async (b64, items) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const lum = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
      return items.map((it) => {
        const [r, gg, b] = it.color.match(/[\d.]+/g).map(Number);
        const fg = lum(r, gg, b);
        const d = g.getImageData(it.x, it.y, Math.max(1, it.w), Math.max(1, it.h)).data;
        let min = Infinity;
        for (let i = 0; i < d.length; i += 4) {
          const bg = lum(d[i], d[i + 1], d[i + 2]);
          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < min) min = ratio;
        }
        return { name: it.name, ratio: min };
      });
    }, shot, texts.items);
    const low = worst.filter((w) => w.ratio < 4.5);
    check(`opening text holds 4.5:1 over the plate at ${size.width}x${size.height}`,
      texts.pinned && worst.length >= 4 && !low.length,
      !texts.pinned ? 'page is not in the pinned layout' :
        (low.length ? low : [worst.reduce((a, b) => (a.ratio < b.ratio ? a : b))])
          .map((w) => `${w.name}: ${w.ratio.toFixed(2)}:1`).join('; '));
    await page.close();
  }

  // ── 12: the rail belongs to the pinned tour ────────────────────────────
  for (const size of [{ width: 960, height: 950 }, { width: 1366, height: 540 }]) {
    const page = await open(size);
    const menu = await page.evaluate(() => ({
      pinned: document.documentElement.classList.contains('j-on'),
      rail: document.querySelector('.j-rail').getClientRects().length > 0,
      pill: document.querySelector('.j-pill').getClientRects().length > 0,
    }));
    check(`stacked at ${size.width}x${size.height}: the pill is the chapter menu and the rail is hidden`,
      !menu.pinned && !menu.rail && menu.pill, JSON.stringify(menu));
    await page.close();
  }

  // Ordinary laptop windows: a 1440x900 screen with browser bars, a 1366x768
  // laptop, 125% zoom, and the floor itself. Everything a chapter shows late in
  // its scroll is on screen, apart from its neighbours and clickable.
  for (const size of [{ width: 1366, height: 650 }, { width: 1280, height: 650 },
    { width: 1176, height: 593 }, { width: 1024, height: 560 }]) {
    const page = await open(size);
    const wrong = [];
    let links = 0;
    const pinned = await page.evaluate(() => document.documentElement.classList.contains('j-on') &&
      document.querySelector('.j-rail').getClientRects().length > 0);
    for (const [n, at] of pinned ? [[1, 0.85], [2, 0.85], [3, 0.85], [4, 0.85], [5, 0.85], [6, 0.85], [7, 0.85], [8, 0.85], [9, 0.3], [9, 0.85]] : []) {
      await seek(page, n, at);
      const got = await page.evaluate((n) => {
        const hud = document.querySelector(`#ch-${n} .j-hud`);
        const nav = document.querySelector('nav.e-nav').getBoundingClientRect().bottom;
        const box = (e) => e.getBoundingClientRect();
        const shown = (e) => {
          let o = 1;
          for (let x = e; x && x.nodeType === 1; x = x.parentElement) {
            const c = getComputedStyle(x);
            if (c.visibility === 'hidden' || c.display === 'none') return false;
            o *= Number(c.opacity);
          }
          const r = box(e);
          return o > 0.5 && r.width > 2 && r.height > 2;
        };
        const out = [];
        const name = (e) => (e.textContent || e.alt || e.className).trim().slice(0, 30);
        hud.querySelectorAll('h2, h3, p, a, li, img, figcaption').forEach((e) => {
          if (!shown(e) || e.closest('.e-caption__kicker')) return;
          const r = box(e);
          if (r.top < nav - 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) out.push(`cut off: ${name(e)}`);
        });
        const cap = box(hud.querySelector('.e-caption'));
        if (box(document.querySelector('.j-rail ol')).bottom > cap.top) out.push('chapter list over the copy');
        hud.querySelectorAll('.j-side, .j-devices, .j-chooser').forEach((e) => {
          if (shown(e) && !(e.matches('.j-side') && n === 9) && box(e).left < cap.right) out.push('panel over the copy');
        });
        let links = 0;
        hud.querySelectorAll('a').forEach((a) => {
          if (!shown(a)) return;
          const r = box(a);
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          links++;
          if (!hit || !a.contains(hit)) out.push(`not clickable: ${name(a)}`);
        });
        return { out, links };
      }, n);
      links += got.links;
      got.out.forEach((t) => wrong.push(`ch-${n}@${at} ${t}`));
    }
    check(`pinned tour at ${size.width}x${size.height}: nothing cut off or overlapping, every link takes the click`,
      pinned && links >= 20 && !wrong.length,
      pinned ? (wrong.join('; ') || `${links} links`) : 'page is not in the pinned layout');
    await page.close();
  }

  // Slow connection: the libraries arrive after the stacked page took over.
  for (const scrolled of [false, true]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 768 });
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      if (r.url().includes('/vendor/gsap/')) setTimeout(() => r.continue().catch(() => {}), 4500);
      else r.continue().catch(() => {});
    });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !document.documentElement.classList.contains('j-on'), { timeout: 15000 });
    if (scrolled) await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForFunction(() => window.gsap && window.ScrollTrigger, { timeout: 15000 });
    await sleep(500);
    const late = await page.evaluate(() => document.documentElement.classList.contains('j-on') &&
      document.documentElement.classList.contains('j-ready'));
    check(scrolled ? 'late libraries: a reader who has scrolled keeps the stacked page'
      : 'late libraries: the tour still starts for a reader at the top', late === !scrolled, `tour running: ${late}`);
    await page.close();
  }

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

  // ── 13: phones, with motion and with reduced motion ────────────────────
  for (const reduced of [false, true]) {
    const tag = `390 wide${reduced ? ', reduced motion' : ''}`;
    const page = await open(PHONE, { reduced });
    const pill = await pillJump(page);
    check(`${tag}: the pill opens, jumps to chapter 5, closes and moves focus to its h2`,
      pill.opened && pill.closed && pill.focus === 'ch-5-title' && pill.top >= 0 && pill.top <= 200 &&
      pill.label === 'Chapter 5 of 9', JSON.stringify(pill));
    const bad = [];
    for (let n = 1; n <= CHAPTERS; n++) {
      await seekFlow(page, n);
      const cta = await startFree(page, n);
      if (!cta.ok) bad.push(`ch-${n}: ${cta.why}`);
    }
    check(`${tag}: Start free is in the bar in every chapter, pointing at that chapter's door`,
      !bad.length, bad.join('; '));
    const events = await page.evaluate(() => {
      const seen = new Set();
      for (const e of window.dataLayer || []) {
        if (e && e[0] === 'event' && e[1] === 'journey_chapter' && e[2]) seen.add(e[2].chapter);
      }
      return [...seen].sort();
    });
    check(`${tag}: GA4 gets a journey_chapter event for each of the nine chapters`,
      events.length === CHAPTERS, `chapters seen: ${events.join(',') || 'none'}`);
    await page.close();
  }

  // ── 14: JavaScript off ─────────────────────────────────────────────────
  for (const size of [DESKTOP, PHONE]) {
    const page = await open(size, { js: false });
    const off = await page.evaluate(() => {
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return false;
        for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
        }
        return true;
      };
      let pinnedEls = 0;
      for (const el of document.querySelectorAll('.j-chapter, .j-chapter *')) {
        const pos = getComputedStyle(el).position;
        if (pos === 'fixed' || pos === 'sticky') pinnedEls++;
      }
      return { cls: document.documentElement.className,
        captions: [...document.querySelectorAll('.j-chapter .e-caption')].filter(visible).length,
        exits: [...document.querySelectorAll('.j-chapter .e-caption__exit')].filter(visible).length,
        screens: [...document.querySelectorAll('.j-chapter .j-focus')].filter(visible).length,
        pinnedEls, rail: visible(document.querySelector('.j-rail')),
        pill: visible(document.querySelector('.j-pill')) };
    });
    check(`JavaScript off at ${size.width}: nine captions and exits, screens in focus, nothing pinned, pill and no rail`,
      off.cls === '' && off.captions === CHAPTERS && off.exits === CHAPTERS && off.screens >= CHAPTERS - 1 &&
      !off.pinnedEls && !off.rail && off.pill, JSON.stringify(off));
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
