/* Journey homepage timeline.

   The page reads top to bottom without this file. With it:
   - on every screen, the chapter rail or pill jumps to a chapter and moves
     focus to its heading, the pill names the chapter on screen, the nav's
     Start free link points at that chapter's app door, and GA4 gets one
     journey_chapter event per chapter seen;
   - wide, tall screens with motion allowed get the pinned tour (html.j-on):
     each chapter holds the screen while one scrubbed GSAP timeline moves its
     plates, swings the door, pulls each screen into focus and hands over to
     the next chapter;
   - phones and small windows keep the stacked layout, with a gentle push-in on
     each still and one screen pulling into focus.

   With prefers-reduced-motion: reduce nothing moves and nothing is pinned:
   GSAP is never loaded, and an IntersectionObserver follows the scroll for the
   pill, the door and GA4. The same plain mode takes over if the libraries
   fail or have not arrived after three seconds.

   GSAP and ScrollTrigger are loaded from assets/vendor/gsap only when needed.
   Chapters hold with position: sticky (see journey.css), so nothing is pinned
   by script and no spacer elements are added.

   The pinned layout class is set before first paint by the inline script in
   the page head, with the same media query as PIN below.

   window.EaveJourney = { init(root), destroy(), fallback() }. */
(function () {
  'use strict';

  var REDUCE = '(prefers-reduced-motion: reduce)';
  // In em, so a larger default text size falls back to the stacked layout.
  var PIN = '(min-width: 68.75em) and (min-height: 42.5em)';
  var FLOW = 'not all and (min-width: 68.75em) and (min-height: 42.5em)';
  var LIBS_WAIT = 3000;    // ms before giving up on the libraries
  var JUMP = 0.3;          // where in a pinned chapter a jump lands (caption and screens are up)
  var HUD_OUT = 0.9;       // caption, record and screens leave here, before the cut
  var HUD_IN_FIRST = 0.14; // chapter 1's caption waits for the opening to fade

  var script = document.currentScript;
  var assets = script && script.src ? script.src.replace(/journey\/journey\.js(\?.*)?$/, '') : '/assets/';
  var html = document.documentElement;
  var S = null;            // state of the running journey, or null

  function all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function num(el, name, fallback) {
    var v = parseFloat(el.getAttribute(name));
    return isNaN(v) ? fallback : v;
  }
  function remove(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
  function on(el, type, fn) {
    el.addEventListener(type, fn);
    S.off.push(function () { el.removeEventListener(type, fn); });
  }

  function load(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.async = false;     // fetched side by side, run in the order added
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  function libs() {
    if (window.gsap && window.ScrollTrigger) return Promise.resolve();
    return Promise.all([
      load(assets + 'vendor/gsap/gsap.min.js'),
      load(assets + 'vendor/gsap/ScrollTrigger.min.js')
    ]);
  }

  // ── Warm-up: fetch and decode a chapter's photos before it scrolls in ────
  // The layers are loading="lazy" for first paint. Once a chapter is current,
  // its own photos and the next chapter's are fetched and decoded, so the big
  // WebPs are ready before the camera reaches them.
  function warm(n) {
    var ch = S && S.chapters[n - 1];
    if (!ch || S.warm[n]) return;
    S.warm[n] = true;
    all(ch, 'img').forEach(function (img) {
      if (img.loading === 'lazy') img.loading = 'eager';
      if (img.decode) img.decode().catch(function () {});
    });
  }

  // ── Screens: real app screenshots laid onto the screens in the photos ────
  // <div class="j-display" data-quad="TLx TLy TRx TRy BRx BRy BLx BLy"> inside an
  // .e-slot, corners in % of the photo. The screenshot box is mapped onto that
  // quad with a perspective transform, so a tablet lying on a table works too.
  function solve(A, b) {
    var n = b.length, i, j, k;
    for (i = 0; i < n; i++) {
      var p = i;
      for (k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
      var t = A[i]; A[i] = A[p]; A[p] = t; t = b[i]; b[i] = b[p]; b[p] = t;
      for (k = i + 1; k < n; k++) {
        var f = A[k][i] / A[i][i];
        for (j = i; j < n; j++) A[k][j] -= f * A[i][j];
        b[k] -= f * b[i];
      }
    }
    var x = [];
    for (i = n - 1; i >= 0; i--) {
      var sum = b[i];
      for (j = i + 1; j < n; j++) sum -= A[i][j] * x[j];
      x[i] = sum / A[i][i];
    }
    return x;
  }
  // The matrix3d that takes a w x h box onto four points (TL, TR, BR, BL).
  function quadMatrix(w, h, q) {
    var src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], b = [], i;
    for (i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = q[i][0], v = q[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var m = solve(A, b);
    return 'matrix3d(' + [m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, 1].join(',') + ')';
  }
  function placeScreen(el) {
    var slot = el.closest('.e-slot');
    var photo = slot && slot.querySelector('picture img, :scope > img');
    var W = slot ? slot.offsetWidth : 0, H = slot ? slot.offsetHeight : 0;
    if (!W || !H || !photo) return;
    // The photo is object-fit: cover, so convert photo % to slot pixels.
    var nw = photo.naturalWidth || 16, nh = photo.naturalHeight || 9;
    var k = Math.max(W / nw, H / nh), ox = (W - nw * k) / 2, oy = (H - nh * k) / 2;
    var v = (el.getAttribute('data-quad') || '').split(/\s+/).map(parseFloat);
    if (v.length !== 8 || v.some(isNaN)) return;
    var q = [];
    for (var i = 0; i < 8; i += 2) q.push([ox + v[i] / 100 * nw * k, oy + v[i + 1] / 100 * nh * k]);
    el.style.transform = quadMatrix(el.offsetWidth, el.offsetHeight, q);
    el.classList.add('is-mapped');
  }
  function screens(scope) {
    var els = all(scope, '.j-display[data-quad]');
    if (!els.length) return function () {};
    function placeAll() { els.forEach(placeScreen); }
    var ro = window.ResizeObserver ? new window.ResizeObserver(placeAll) : null;
    els.forEach(function (el) {
      var slot = el.closest('.e-slot');
      if (ro && slot) ro.observe(slot);
      var photo = slot && slot.querySelector('picture img, :scope > img');
      if (photo && !photo.complete) photo.addEventListener('load', function () { placeScreen(el); });
    });
    window.addEventListener('resize', placeAll);
    placeAll();
    return function () { if (ro) ro.disconnect(); window.removeEventListener('resize', placeAll); };
  }

  // ── Current chapter: rail, pill, Start free door, GA4 ───────────────────
  function setCurrent(n) {
    if (!S || S.current === n) return;
    S.current = n;
    warm(n);
    warm(n + 1);
    var total = S.chapters.length;
    var ch = S.chapters[n - 1];
    all(S.scope, '.e-rail__item').forEach(function (b) {
      if (num(b, 'data-chapter', 0) === n) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    var rail = S.scope.querySelector('.j-rail');
    if (rail) rail.style.setProperty('--e-progress', String((n - 1) / Math.max(1, total - 1)));
    all(S.scope, '.e-pill__item').forEach(function (a) {
      if (a.getAttribute('href') === '#ch-' + n) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
    var now = S.scope.querySelector('.j-pill__now');
    if (now) now.textContent = 'Chapter ' + n + ' of ' + total;
    setDoor(ch.getAttribute('data-door'));
    if (!S.seen[n] && typeof window.gtag === 'function') {
      S.seen[n] = true;
      window.gtag('event', 'journey_chapter', { chapter: n });
    }
  }
  // Start free never leaves: it opens the app door of the chapter on screen.
  function setDoor(door) {
    all(document, 'a.nav-cta').forEach(function (a) {
      try {
        var u = new URL(a.href);
        if (door) u.searchParams.set('next', door);
        else u.searchParams.delete('next');
        a.href = u.toString();
      } catch (e) { /* leave the link as it is */ }
    });
  }

  // ── Jumps ───────────────────────────────────────────────────────────────
  function span(ch) {
    var r = ch.querySelector('.j-track').getBoundingClientRect();
    return { top: r.top + window.pageYOffset, len: Math.max(1, r.height - window.innerHeight), at: -r.top };
  }
  function jump(n, focusTitle, at) {
    if (!S) return;
    var ch = S.chapters[n - 1];
    if (!ch) return;
    var y;
    if (html.classList.contains('j-on')) {
      var t = span(ch);
      y = t.top + t.len * (typeof at === 'number' ? at : JUMP);
    } else {
      var nav = document.querySelector('nav.e-nav');
      y = ch.getBoundingClientRect().top + window.pageYOffset - (nav ? nav.offsetHeight : 0);
    }
    window.scrollTo(0, Math.max(0, Math.round(y)));
    if (window.ScrollTrigger) window.ScrollTrigger.update();
    if (focusTitle) {
      var h = ch.querySelector('h2');
      if (h) h.focus({ preventScroll: true });
    }
  }

  function wire() {
    var rail = S.scope.querySelector('.j-rail');
    if (rail) {
      rail.hidden = false;
      on(rail, 'click', function (e) {
        var b = e.target.closest ? e.target.closest('.e-rail__item') : null;
        if (!b) return;
        var n = num(b, 'data-chapter', 1);
        jump(n, true);
        try { history.replaceState(null, '', '#ch-' + n); } catch (err) { /* file: pages */ }
      });
    }
    // The pill's links and "Skip the tour" are plain #ch-N links. Land where the
    // chapter's caption is up, and put focus on its heading.
    on(document, 'click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#ch-"]') : null;
      if (!a) return;
      var n = parseInt(a.getAttribute('href').slice(4), 10);
      if (!S.chapters[n - 1]) return;
      e.preventDefault();
      var pill = a.closest('details');
      if (pill) pill.open = false;
      jump(n, true);
      try { history.replaceState(null, '', '#ch-' + n); } catch (err) { /* file: pages */ }
    });
    // Keyboard and screen readers: every link stays reachable in the pinned
    // tour. When focus lands on something that is not on screen yet, scroll to
    // the point in its chapter where it is.
    on(document, 'focusin', function (e) {
      if (!html.classList.contains('j-on') || !e.target.closest) return;
      // The opening has faded by the time the camera moves: go back to it.
      if (e.target.closest('.j-open')) {
        if (window.pageYOffset > 0) window.scrollTo(0, 0);
        return;
      }
      var ch = e.target.closest('.j-chapter');
      if (!ch) return;
      var n = num(ch, 'data-chapter', 1);
      var last = n === S.chapters.length;
      var t = span(ch);
      var p = t.at / t.len;
      var w = null;
      for (var el = e.target; el && el !== ch; el = el.parentNode) {
        if (el._jWindow) { w = el._jWindow; break; }
      }
      if (!w) w = [n === 1 ? HUD_IN_FIRST + 0.06 : 0.1, last ? 1 : HUD_OUT - 0.02];
      if (p < w[0] || (p > w[1] && !(last && p > 1))) jump(n, false, (w[0] + w[1]) / 2);
    });
  }

  // A blurred copy of each screen, made once. Focus pulls cross-fade the two
  // copies; the blur itself is never animated.
  function soften(f) {
    var sharp = f.querySelector('.j-focus__sharp');
    if (!sharp || f.querySelector('.j-focus__soft')) return;
    var soft = sharp.cloneNode(true);
    soft.className = sharp.className.replace('j-focus__sharp', 'j-focus__soft');
    soft.setAttribute('aria-hidden', 'true');
    soft.setAttribute('inert', '');
    all(soft, '[id]').forEach(function (el) { el.removeAttribute('id'); });
    sharp.parentNode.appendChild(soft);
  }

  // ── Pinned tour: one scrubbed timeline per chapter ──────────────────────
  function veil(pin, before, kind) {
    var v = document.createElement('div');
    v.className = 'j-veil j-veil--' + kind;
    v.setAttribute('aria-hidden', 'true');
    pin.insertBefore(v, before);
    return v;
  }

  function chapterTimeline(ch, n, made) {
    var gsap = window.gsap;
    var last = n === S.chapters.length;
    var track = ch.querySelector('.j-track');
    var pin = ch.querySelector('.j-pin');
    var stage = ch.querySelector('.j-stage');
    var hud = ch.querySelector('.j-hud');
    var hudIn = n === 1 ? HUD_IN_FIRST : 0.05;
    var hudEnd = last ? 1 : HUD_OUT;

    function mark(self) {
      // In from its first scroll position until the next chapter has taken over.
      var y = self.scroll();
      ch.classList.toggle('is-in', (n === 1 || y >= self.start - 1) && (last || y <= self.end + 2));
      ch.classList.toggle('is-hud', self.progress > hudIn && (last || self.progress < HUD_OUT + 0.03));
      if (n === 1) html.classList.toggle('j-open-off', self.progress > 0.1);
      // At the very top no trigger is active yet; the opening belongs to chapter 1,
      // so a jump back up from a later chapter still clears its highlight.
      if (self.isActive || (n === 1 && y <= self.start + 1)) setCurrent(n);
    }
    var tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: track, start: 'top top', end: 'bottom bottom', scrub: 0.3,
        onUpdate: mark, onRefresh: mark, onToggle: mark }
    });
    tl.to({}, { duration: 1 }, 0);   // the timeline runs 0 to 1, whatever is added

    // The opening copy holds over the first plate, then fades as the camera moves.
    var opening = n === 1 ? S.scope.querySelector('.j-open') : null;
    if (opening) tl.fromTo(opening, { opacity: 1 }, { opacity: 0, duration: 0.08 }, 0.02);

    // Cuts: a veil clears at the start and closes at the end. Chapter 1 ends in
    // a warm flash through the doorway, which chapter 2 opens from.
    if (n > 1) {
      var vin = veil(pin, hud, 'in');
      made.push(vin);
      tl.fromTo(vin, { opacity: 1 }, { opacity: 0, duration: 0.05 }, 0);
    }
    if (!last) {
      var vout = veil(pin, hud, 'out');
      made.push(vout);
      tl.fromTo(vout, { opacity: 0 }, { opacity: 1, duration: 0.06, ease: 'power1.in' }, 0.94);
    }

    // Shots: the stage's layers are grouped by data-shot; each shot gets a
    // share of the timeline (data-weights on the stage, equal shares otherwise).
    var layers = all(stage, '.j-layer');
    var count = 1;
    layers.forEach(function (l) { count = Math.max(count, num(l, 'data-shot', 1)); });
    var weights = (stage.getAttribute('data-weights') || '').split(',').map(parseFloat);
    var sum = 0, k;
    for (k = 0; k < count; k++) { weights[k] = weights[k] > 0 ? weights[k] : 1; sum += weights[k]; }
    var win = [], t0 = 0;
    for (k = 0; k < count; k++) { win.push([t0, t0 + weights[k] / sum]); t0 = win[k][1]; }
    function wipes(shot) {
      return layers.some(function (l) {
        return num(l, 'data-shot', 1) === shot && l.getAttribute('data-move') === 'wipe';
      });
    }

    layers.forEach(function (l) {
      var s = num(l, 'data-shot', 1);
      var a = win[s - 1][0], d = win[s - 1][1] - a;
      var mv = l.getAttribute('data-move') || 'push';
      var lead = Math.max(0, a - 0.015);
      // A photo can set its own zoom centre and depth (data-origin="50% 81.6%", data-scale="2.45").
      var origin = l.getAttribute('data-origin');
      if (origin) gsap.set(l, { transformOrigin: origin });

      // In: a short cross-fade, or the wall wipe.
      if (s > 1 && mv === 'wipe') {
        tl.set(l, { opacity: 1 }, a);
        tl.fromTo(l, { '--j-wipe': 0 }, { '--j-wipe': 1, duration: d * 0.6, ease: 'power1.inOut' }, a);
      } else if (s > 1) {
        tl.to(l, { opacity: 1, duration: 0.03 }, lead);
      }

      // Move.
      if (mv === 'approach') {
        tl.fromTo(l, { scale: 1 }, { scale: num(l, 'data-scale', 5.25), duration: d, ease: 'power2.inOut' }, a);
      } else if (mv === 'rush') {
        tl.fromTo(l, { scale: 1 }, { scale: num(l, 'data-scale', 6), duration: d, ease: 'power2.in' }, a);
        tl.to(l, { opacity: 0, duration: d * 0.3 }, a + d * 0.5);
      } else if (mv === 'pan') {
        tl.fromTo(l, { xPercent: 0 }, { xPercent: -23.8, duration: d, ease: 'power1.inOut' }, a);
      } else if (mv === 'drift') {
        tl.fromTo(l, { xPercent: 2, scale: 1.1 }, { xPercent: -2, scale: 1.1, duration: d }, a);
      } else if (mv === 'cross') {
        tl.fromTo(l, { xPercent: 10, scale: 1.25 }, { xPercent: -16, scale: 1.25, duration: d }, a);
      } else if (mv === 'door') {
        // The door swings on its hinge, then the doorway grows to fill the screen.
        var leaf = l.querySelector('.j-door__leaf');
        if (leaf) {
          // Swing inward to where the photo's open door stands, then hand over to the photo.
          tl.fromTo(leaf, { rotateY: 0, opacity: 1 }, { rotateY: 72, duration: d * 0.42, ease: 'power1.inOut' }, a + d * 0.12);
          tl.to(leaf, { opacity: 0, duration: d * 0.14, ease: 'none' }, a + d * 0.4);
        }
        tl.fromTo(l, { scale: 1 }, { scale: num(l, 'data-scale', 7), duration: d * 0.42, ease: 'power2.in' }, a + d * 0.58);
      } else {
        tl.fromTo(l, { scale: 1 }, { scale: 1.08, duration: win[s - 1][1] - lead }, lead);
      }

      // Out: once the next shot covers this one, stop drawing it.
      if (s < count) {
        var next = win[s];
        tl.set(l, { opacity: 0 }, wipes(s + 1) ? next[0] + (next[1] - next[0]) * 0.7 : next[0] + 0.02);
      }

      all(l, '[data-appear]').forEach(function (el) {
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.02 }, a + d * num(el, 'data-appear', 0.5));
      });
    });

    // Caption, record and the side column come up together and leave before the cut.
    var cap = hud.querySelector('.e-caption');
    var rec = hud.querySelector('.j-record');
    var side = hud.querySelector('.j-side');
    if (cap) tl.fromTo(cap, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.04, ease: 'power1.out' }, hudIn);
    // The proof panel arrives whole: with its first screen, not before it.
    var firstShot = 0;
    all(hud, '.j-focus').forEach(function (f) {
      var fs = num(f, 'data-shot', 1);
      if (!firstShot || fs < firstShot) firstShot = fs;
    });
    var sideIn = firstShot ? Math.max(hudIn, win[firstShot - 1][0] - 0.02) : hudIn;
    if (side) tl.fromTo(side, { opacity: 0 }, { opacity: 1, duration: 0.04 }, sideIn);
    if (rec) {
      var rs = num(rec, 'data-shot', 0);
      tl.fromTo(rec, { opacity: 0 }, { opacity: 1, duration: 0.03 }, rs ? Math.max(sideIn, win[rs - 1][0] + 0.02) : sideIn);
      all(rec, '.e-nameplate__entry[data-shot]').forEach(function (entry, i) {
        var es = num(entry, 'data-shot', 1);
        tl.fromTo(entry, { opacity: 0, x: 12 }, { opacity: 1, x: 0, duration: 0.02 },
          Math.max(sideIn + 0.03, win[es - 1][0] + 0.04) + i * 0.015);
      });
      if (rec.getAttribute('data-move') === 'handover') {
        // The sale: the record leaves in one gesture, toward the hands.
        var hw = win[count - 1], hd = hw[1] - hw[0];
        tl.to(rec, { x: function () { return window.innerWidth * 0.3; }, y: function () { return window.innerHeight * 0.28; },
          scale: 0.5, opacity: 0, duration: hd * 0.4, ease: 'power1.in' }, hw[0] + hd * 0.15);
      }
    }
    if (!last) tl.to([cap, rec, side].filter(Boolean), { opacity: 0, duration: 0.03 }, HUD_OUT);

    // A window on the timeline where a screen or callout is up, for the
    // keyboard: never empty, never inverted.
    function windowOf(a0, b0) {
      var mid = (a0 + b0) / 2;
      return [Math.min(a0 + 0.03, mid - 0.005), Math.max(b0 - 0.03, mid + 0.005)];
    }

    // Screens: one at a time. Each arrives soft and pulls into focus.
    var deck = {}, deckStart = {};
    all(hud, '.j-focus').forEach(function (f) {
      var s = num(f, 'data-shot', 1);
      (deck[s] = deck[s] || []).push(f);
    });
    Object.keys(deck).forEach(function (key) {
      var s = parseInt(key, 10);
      var items = deck[s].sort(function (x, y) { return num(x, 'data-focus-order', 0) - num(y, 'data-focus-order', 0); });
      var until = s;
      items.forEach(function (f) { until = Math.max(until, num(f, 'data-until', s)); });
      var from = Math.max(hudIn + 0.03, win[s - 1][0] + 0.01);
      var to = until >= count ? hudEnd : win[until - 1][1];
      var step = (to - from) / items.length;
      deckStart[s] = from;
      items.forEach(function (f, j) {
        var f0 = from + step * j, f1 = f0 + step;
        var soft = f.querySelector('.j-focus__soft');
        f._jWindow = windowOf(f0, f1);
        tl.fromTo(f, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.025 }, f0);
        if (soft) tl.fromTo(soft, { opacity: 1 }, { opacity: 0, duration: 0.03 }, f0 + 0.02);
        if (f1 < hudEnd - 0.001) tl.to(f, { opacity: 0, duration: 0.02 }, f1 - 0.02);
      });
    });

    // Price callouts tied to a shot (the device moments). A callout comes up
    // with the shot's first screen and stays until the shot ends.
    all(hud, '.e-price[data-shot]').forEach(function (p) {
      var s = num(p, 'data-shot', 1);
      var a0 = deckStart[s] || Math.max(hudIn + 0.03, win[s - 1][0] + 0.01);
      var b0 = s >= count ? hudEnd : win[s - 1][1];
      p._jWindow = windowOf(a0, b0);
      tl.fromTo(p, { opacity: 0, y: 16, pointerEvents: 'none' }, { opacity: 1, y: 0, pointerEvents: 'auto', duration: 0.03 }, a0);
      if (s < count) tl.to(p, { opacity: 0, pointerEvents: 'none', duration: 0.02 }, b0 - 0.02);
    });
  }

  function pinned() {
    var made = [];
    html.classList.add('j-on');
    S.chapters.forEach(function (ch, i) { chapterTimeline(ch, i + 1, made); });
    return function () {
      html.classList.remove('j-on', 'j-open-off');
      made.forEach(remove);
      all(document, '.j-chapter').forEach(function (ch) { ch.classList.remove('is-in', 'is-hud'); });
      all(document, '.j-focus, .e-price').forEach(function (el) { delete el._jWindow; });
      // A layer carries several opacity tweens, and reverting them can leave one
      // behind. The stacked layout needs every layer clean.
      clearLayers();
      window.setTimeout(function () { if (!html.classList.contains('j-on')) clearLayers(); }, 0);
    };
  }
  function clearLayers() {
    all(document, '.j-layer').forEach(function (l) {
      l.style.removeProperty('opacity');
      if (!l.getAttribute('style')) l.removeAttribute('style');
    });
  }

  // ── Phones and small windows: the stacked layout, lightly animated ──────
  function flow() {
    var gsap = window.gsap, ST = window.ScrollTrigger;
    var softened = [];
    html.classList.remove('j-on');
    S.chapters.forEach(function (ch, i) {
      var n = i + 1;
      var stage = ch.querySelector('.j-stage');
      var key = ch.querySelector('.j-layer--key');
      if (stage && key) {
        gsap.fromTo(key, { scale: 1 }, { scale: 1.1, ease: 'none',
          scrollTrigger: { trigger: stage, start: 'top bottom', end: 'bottom top', scrub: true } });
      }
      ST.create({ trigger: ch, start: 'top 55%', end: 'bottom 55%',
        onToggle: function (self) { if (self.isActive) setCurrent(n); } });
      all(ch, '.j-focus').forEach(function (f) {
        if (!f.offsetParent || !f.querySelector('.j-focus__soft')) return;
        f.classList.add('is-soft');
        softened.push(f);
        ST.create({ trigger: f, start: 'top 82%', end: 'max',
          onEnter: function () { f.classList.remove('is-soft'); },
          onLeaveBack: function () { f.classList.add('is-soft'); } });
      });
    });
    return function () {
      softened.forEach(function (f) { f.classList.remove('is-soft'); });
    };
  }

  // ── Plain mode: reduced motion, or no libraries ─────────────────────────
  // The stacked layout as served. The jump wiring is already on; an
  // IntersectionObserver follows the scroll for the pill, the door and GA4.
  function plain() {
    if (!S || S.mode) return;
    S.mode = 'plain';
    window.clearTimeout(S.timer);
    html.classList.remove('j-on', 'j-open-off');
    if (!window.IntersectionObserver) return;
    S.io = new window.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setCurrent(num(entry.target, 'data-chapter', 1));
      });
    }, { rootMargin: '-55% 0px -45% 0px' });   // the chapter crossing a line just below the middle
    S.chapters.forEach(function (ch) { S.io.observe(ch); });
  }

  function build() {
    if (!S || S.mode) return;
    S.mode = 'motion';
    window.clearTimeout(S.timer);
    var gsap = window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);
    window.ScrollTrigger.config({ ignoreMobileResize: true });
    all(S.scope, '.j-focus').forEach(soften);
    S.mm = gsap.matchMedia();
    S.mm.add(PIN, pinned);
    S.mm.add(FLOW, flow);
    // A link that lands inside the tour (/#ch-4, /#chooser) goes to the point in
    // that chapter where its caption is up.
    var target = null;
    try { target = window.location.hash.length > 1 ? document.getElementById(decodeURIComponent(window.location.hash.slice(1))) : null; } catch (e) { target = null; }
    var home = target && target.closest ? target.closest('.j-chapter') : null;
    if (home) jump(num(home, 'data-chapter', 1), false);
    html.classList.add('j-ready');
  }

  function init(root) {
    if (S || !window.matchMedia) return;
    var scope = root && root.querySelectorAll ? root : document;
    var chapters = all(scope, '.j-chapter');
    if (!chapters.length || !window.Promise) return;
    var now = scope.querySelector('.j-pill__now');
    S = { scope: scope, chapters: chapters, current: 0, seen: {}, warm: {}, off: [], mm: null, io: null,
      mode: '', timer: 0, pillText: now ? now.textContent : '' };
    html.classList.add('j-js');
    wire();
    S.off.push(screens(scope));
    if (window.matchMedia(REDUCE).matches) { plain(); return; }
    // The inline script in the page head has usually set this already.
    if (window.matchMedia(PIN).matches) html.classList.add('j-on');
    S.timer = window.setTimeout(plain, LIBS_WAIT);
    libs().then(build, plain);
  }

  function destroy() {
    if (!S) return;
    var s = S;
    window.clearTimeout(s.timer);
    if (s.io) s.io.disconnect();
    if (s.mm) s.mm.revert();
    s.off.forEach(function (fn) { fn(); });
    all(s.scope, '.j-focus__soft').forEach(remove);
    all(s.scope, '.e-rail__item, .e-pill__item').forEach(function (el) { el.removeAttribute('aria-current'); });
    var rail = s.scope.querySelector('.j-rail');
    if (rail) { rail.hidden = true; rail.style.removeProperty('--e-progress'); }
    var now = s.scope.querySelector('.j-pill__now');
    if (now) now.textContent = s.pillText;
    setDoor('');
    html.classList.remove('j-js', 'j-on', 'j-ready', 'j-open-off');
    S = null;
  }

  // Called by the page's inline script if the tour is not ready in time.
  function fallback() {
    if (S) plain();
    else html.classList.remove('j-js', 'j-on');
  }

  window.EaveJourney = { init: init, destroy: destroy, fallback: fallback };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { init(document); });
  } else {
    init(document);
  }
})();
