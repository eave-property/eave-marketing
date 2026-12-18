/* Checklist pages: tick boxes and a "My home has" filter on top of plain lists.
   The lists are complete in the HTML. This script only adds to them.

   Markup it looks for:
     <section data-checklist="name">            one checklist, "name" keys the saved state
       <div data-checklist-tools hidden>         shown once the script runs
         <input type="checkbox" name="sys" value="pool" checked>
         <p data-checklist-status></p>
         <button data-checklist-reset>…</button>
       </div>
       <div data-season="spring"><h3>…</h3><ul>
         <li data-task="spring-gutters" data-sys="gutters">…</li>
         <li data-task="fall-blow-out" data-sys-all="sprinklers freeze">…</li>
       </ul></div>
     </section>

   A task with data-sys shows while any of its systems is ticked (the filter
   change belongs to a furnace or to central air). A task with data-sys-all
   needs every one of them (a sprinkler blow-out needs sprinklers and a freeze)
   and drops off when any is unticked. The "My home has" inputs and the season
   badge are optional. State lives in localStorage only: nothing is sent
   anywhere. */
(function () {
  'use strict';

  var SEASON_BY_MONTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer',
    'summer', 'summer', 'fall', 'fall', 'fall', 'winter'];

  function load(key) {
    try {
      var saved = JSON.parse(window.localStorage.getItem(key) || '{}');
      return {
        done: saved && typeof saved.done === 'object' && saved.done ? saved.done : {},
        off: saved && Array.isArray(saved.off) ? saved.off : []
      };
    } catch (e) {
      return { done: {}, off: [] };
    }
  }

  function save(key, state) {
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch (e) { /* private mode or storage full: the page still works for this visit */ }
  }

  function setUp(root) {
    var key = 'eave.checklist.' + root.getAttribute('data-checklist');
    var state = load(key);
    var tasks = Array.prototype.slice.call(root.querySelectorAll('li[data-task]'));
    var filters = Array.prototype.slice.call(root.querySelectorAll('input[name="sys"]'));
    var status = root.querySelector('[data-checklist-status]');
    var reset = root.querySelector('[data-checklist-reset]');
    var tools = root.querySelector('[data-checklist-tools]');
    var boxes = {};

    // Each task becomes a labelled tick box. The text stays where it was.
    tasks.forEach(function (li) {
      var id = li.getAttribute('data-task');
      var label = document.createElement('label');
      var box = document.createElement('input');
      var text = document.createElement('span');
      label.className = 'hm-task';
      box.type = 'checkbox';
      box.checked = !!state.done[id];
      while (li.firstChild) text.appendChild(li.firstChild);
      label.appendChild(box);
      label.appendChild(text);
      li.appendChild(label);
      label.classList.toggle('is-done', box.checked);
      boxes[id] = box;
      box.addEventListener('change', function () {
        if (box.checked) state.done[id] = true; else delete state.done[id];
        label.classList.toggle('is-done', box.checked);
        save(key, state);
        count();
      });
    });
    root.classList.add('hm-ticks');

    function list(li, name) {
      return (li.getAttribute(name) || '').split(/\s+/).filter(Boolean);
    }

    function isOn(sys) { return state.off.indexOf(sys) === -1; }

    function applyFilter() {
      tasks.forEach(function (li) {
        var any = list(li, 'data-sys');
        var all = list(li, 'data-sys-all');
        var shown = (!any.length || any.some(isOn)) && all.every(isOn);
        li.hidden = !shown;
      });
    }

    function count() {
      if (!status) return;
      var total = 0, done = 0;
      tasks.forEach(function (li) {
        if (li.hidden) return;
        total += 1;
        if (boxes[li.getAttribute('data-task')].checked) done += 1;
      });
      status.textContent = done + ' of ' + total + ' done';
      if (reset) reset.disabled = !Object.keys(state.done).length;
    }

    filters.forEach(function (input) {
      input.checked = state.off.indexOf(input.value) === -1;
      input.addEventListener('change', function () {
        state.off = filters.filter(function (f) { return !f.checked; })
          .map(function (f) { return f.value; });
        save(key, state);
        applyFilter();
        count();
      });
    });

    if (reset) {
      reset.addEventListener('click', function () {
        state.done = {};
        tasks.forEach(function (li) {
          var box = boxes[li.getAttribute('data-task')];
          box.checked = false;
          box.parentNode.classList.remove('is-done');
        });
        save(key, state);
        count();
        // The button has just disabled itself. Put focus on the count so a
        // keyboard user is not left on a dead control.
        if (status) {
          status.setAttribute('tabindex', '-1');
          status.focus();
        }
      });
    }

    // Mark the season the visitor is in (northern seasons, by month).
    var now = SEASON_BY_MONTH[new Date().getMonth()];
    var heading = root.querySelector('[data-season="' + now + '"] h3');
    if (heading) {
      var tag = document.createElement('span');
      tag.className = 'hm-now';
      tag.textContent = 'This season';
      heading.appendChild(document.createTextNode(' '));
      heading.appendChild(tag);
    }

    applyFilter();
    count();
    if (tools) tools.hidden = false;
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-checklist]'), setUp);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
