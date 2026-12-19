/* Carry a visit's campaign tags (utm_*) from the landing page to every
 * store badge (/get/...) and sign-up link (app.eaveproperty.com), so the
 * channel reaches the App Store / Google Play campaign reports (via
 * vercel.json /get rules) even when the visitor browses a few pages first.
 * Tags are kept for this browser tab only (sessionStorage). */
(function () {
  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  var OK = /^[A-Za-z0-9_.-]{1,40}$/;
  var tags = null;
  try {
    var q = new URLSearchParams(location.search), found = {}, any = false;
    KEYS.forEach(function (k) { var v = q.get(k); if (v && OK.test(v)) { found[k] = v; any = true; } });
    if (any) { tags = found; sessionStorage.setItem('eave_utm', JSON.stringify(found)); }
    else { tags = JSON.parse(sessionStorage.getItem('eave_utm') || 'null'); }
  } catch (e) { tags = null; }
  if (!tags) return;

  function tag(a) {
    var href = a.getAttribute('href') || '';
    var isStore = /^\/get(\/|\?|#|$)/.test(href);
    var isApp = /^https:\/\/app\.eaveproperty\.com(\/|$)/.test(href);
    if (!isStore && !isApp) return;
    try {
      var u = new URL(href, location.origin);
      var changed = false;
      // A store badge can carry the page's own tags (a door page marks its
      // badges utm_source=site, utm_campaign=<door>). When the visit came in
      // with a source of its own (an ad, an email, a partner link), the
      // visit wins: its source, medium and campaign replace the badge's, so
      // the install is credited to the channel that brought the visitor. The
      // door is kept in utm_content when the visit did not set one.
      if (isStore && tags.utm_source && u.searchParams.has('utm_source')) {
        var own = u.searchParams.get('utm_campaign');
        ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) { u.searchParams.delete(k); });
        if (own && OK.test(own) && !tags.utm_content && !u.searchParams.has('utm_content')) u.searchParams.set('utm_content', own);
        changed = true;
      }
      KEYS.forEach(function (k) {
        if (tags[k] && OK.test(tags[k]) && !u.searchParams.has(k)) { u.searchParams.set(k, tags[k]); changed = true; }
      });
      if (changed) a.setAttribute('href', isStore ? u.pathname + u.search + u.hash : u.toString());
    } catch (e) { /* leave the link as it is */ }
  }

  function run() { document.querySelectorAll('a[href]').forEach(tag); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
