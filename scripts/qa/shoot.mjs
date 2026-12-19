// Full-page captures of local pages for QA.
// Usage:
//   NODE_PATH=<qa dir>/node_modules node scripts/qa/shoot.mjs \
//     --paths / /residential --out <dir> [--reduced-motion] [--width 390] \
//     [--height 844] [--base http://localhost:3456] [--no-js]
// Needs puppeteer-core (found through NODE_PATH) and a local Chrome.
// A page that lost a same-origin request is loaded again, and the capture fails
// with the URLs named if that keeps happening: a page without its script or
// stylesheet would otherwise be shot in the wrong layout.
// Sizes worth keeping in the homepage set: 1440x900 and 390 (with and without
// --reduced-motion), 1024x768 and 1366x650 (stacked, pill and no rail).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
let puppeteer;
try {
  puppeteer = require('puppeteer-core');
} catch {
  console.error('puppeteer-core not found. Set NODE_PATH to the QA folder\'s node_modules.');
  process.exit(2);
}

const args = process.argv.slice(2);
const opt = { paths: [], out: null, width: 1440, height: 900, reduced: false, js: true,
  base: process.env.QA_BASE || 'http://localhost:3456' };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--paths') { while (args[i + 1] && !args[i + 1].startsWith('--')) opt.paths.push(args[++i]); }
  else if (a === '--out') opt.out = args[++i];
  else if (a === '--width') opt.width = Number(args[++i]);
  else if (a === '--height') opt.height = Number(args[++i]);
  else if (a === '--base') opt.base = args[++i];
  else if (a === '--reduced-motion') opt.reduced = true;
  else if (a === '--no-js') opt.js = false;
  else { console.error(`Unknown argument: ${a}`); process.exit(2); }
}
if (!opt.paths.length || !opt.out || !Number.isFinite(opt.width) || !Number.isFinite(opt.height)) {
  console.error('Usage: node scripts/qa/shoot.mjs --paths / /residential --out <dir> [--reduced-motion] [--width 390] [--height 844] [--base URL] [--no-js]');
  process.exit(2);
}
const mobile = opt.width < 768;
if (mobile && !args.includes('--height')) opt.height = 844;

const out = resolve(opt.out);
mkdirSync(out, { recursive: true });
const executablePath = process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const browser = await puppeteer.launch({ executablePath, headless: true,
  args: ['--hide-scrollbars', '--no-first-run'] });
let failed = 0;
try {
  for (const p of opt.paths) {
    const page = await browser.newPage();
    await page.setViewport({ width: opt.width, height: opt.height,
      deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    await page.setJavaScriptEnabled(opt.js);
    const origin = new URL(opt.base).origin;
    const lost = [];
    page.on('requestfailed', (r) => {
      if (!opt.js && r.resourceType() === 'script') return;
      if (r.url().startsWith(origin)) lost.push(r.url());
    });
    if (opt.reduced) {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    }
    const url = new URL(p, opt.base).href;
    const slug = p.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'home';
    const name = `${slug}-${opt.width}${opt.reduced ? '-reduced' : ''}${opt.js ? '' : '-nojs'}.png`;
    try {
      // python3 -m http.server drops a connection now and then: load again, up to four times.
      for (let attempt = 1; ; attempt++) {
        lost.length = 0;
        const res = await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
        if (!res || !(res.ok() || res.status() === 304)) throw new Error(`HTTP ${res ? res.status() : 'no response'}`);
        if (!lost.length) break;
        if (attempt === 4) throw new Error(`same-origin requests kept failing: ${lost.join(', ')}`);
      }
      if (opt.js) {
        await page.evaluate(() => document.fonts && document.fonts.ready);
        // Walk the page once so lazy images load, then return to the top.
        await page.evaluate(async () => {
          const step = window.innerHeight;
          for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 60));
          }
          window.scrollTo(0, 0);
          await new Promise((r) => setTimeout(r, 200));
        });
      }
      const height = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => null);
      // Chrome repeats the image past 16384 device pixels, so a tall phone page
      // is captured at 1x instead of 2x.
      if (mobile && height && height * 2 > 16384) {
        await page.setViewport({ width: opt.width, height: opt.height,
          deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        await new Promise((r) => setTimeout(r, 300));
      }
      await page.screenshot({ path: join(out, name), fullPage: true });
      console.log(`${p} -> ${join(out, name)}${height ? ` (${height}px tall, ${(height / opt.height).toFixed(1)} screens)` : ''}`);
    } catch (err) {
      failed++;
      console.error(`${p}: ${err.message}`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
