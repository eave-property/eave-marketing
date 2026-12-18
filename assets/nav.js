/* Shared nav behaviour, loaded from the block in scripts/nav.html on every page.
   Without this script the three menus still open on hover and on keyboard
   focus (CSS). With it:
   - each menu button reports its real state in aria-expanded and can be
     clicked or tapped to pin the menu open or shut;
   - Escape closes an open menu and puts focus back on its button;
   - the phone menu opens from the hamburger, reports its state, closes on
     Escape, on a tap outside it and when one of its links is followed. */
(function () {
  'use strict';

  var dropdowns = Array.prototype.slice.call(document.querySelectorAll('.nav-dropdown'));
  var hamburger = document.getElementById('hamburger');
  var menu = document.getElementById('mobile-menu');

  function toggleOf(li) { return li.querySelector('.nav-dropdown-toggle'); }

  function isShown(li) {
    if (li.classList.contains('is-dismissed')) return false;
    return li.classList.contains('is-open') || li.matches(':hover') || li.matches(':focus-within');
  }

  function sync(li) {
    var t = toggleOf(li);
    if (t) t.setAttribute('aria-expanded', isShown(li) ? 'true' : 'false');
  }

  function shut(li, dismiss) {
    li.classList.remove('is-open');
    li.classList.toggle('is-dismissed', !!dismiss);
    sync(li);
  }

  dropdowns.forEach(function (li) {
    var t = toggleOf(li);
    if (!t) return;
    sync(li);

    t.addEventListener('click', function () {
      if (li.classList.contains('is-open')) {
        shut(li, true);
        return;
      }
      dropdowns.forEach(function (other) { if (other !== li) shut(other, false); });
      li.classList.remove('is-dismissed');
      li.classList.add('is-open');
      sync(li);
    });

    li.addEventListener('pointerenter', function () { sync(li); });
    li.addEventListener('pointerleave', function () {
      li.classList.remove('is-dismissed');
      sync(li);
    });
    li.addEventListener('focusin', function () { sync(li); });
    li.addEventListener('focusout', function (e) {
      if (e.relatedTarget && li.contains(e.relatedTarget)) return;
      // Focus has left this menu: unpin it and forget an earlier Escape.
      setTimeout(function () {
        if (li.contains(document.activeElement)) return;
        shut(li, false);
      }, 0);
    });
  });

  function setMenu(open) {
    if (!menu || !hamburger) return;
    menu.classList.toggle('open', open);
    hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (menu && hamburger) {
    setMenu(menu.classList.contains('open'));
    hamburger.addEventListener('click', function () {
      setMenu(!menu.classList.contains('open'));
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a')) setMenu(false);
    });
  }

  document.addEventListener('click', function (e) {
    if (menu && hamburger && menu.classList.contains('open') &&
        !hamburger.contains(e.target) && !menu.contains(e.target)) {
      setMenu(false);
    }
    dropdowns.forEach(function (li) {
      if (li.classList.contains('is-open') && !li.contains(e.target)) shut(li, false);
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    if (menu && hamburger && menu.classList.contains('open')) {
      setMenu(false);
      hamburger.focus();
      return;
    }
    dropdowns.forEach(function (li) {
      if (!isShown(li)) return;
      var hadFocus = li.contains(document.activeElement);
      shut(li, true);
      if (hadFocus) toggleOf(li).focus();
    });
  });

  // Pages written before this file call closeMobile() from their own markup.
  window.closeMobile = function () { setMenu(false); };
})();
