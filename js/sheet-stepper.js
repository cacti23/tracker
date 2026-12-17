/* ──────────────────────────────────────────────────────────────────────────
   ▶ Step through a dry-run table on a DSA cheat sheet, one row at a time.
   Load with:  <script src="../js/sheet-stepper.js" defer></script>
   Mark a table:  <table class="step"> … </table>

   - Without this script (or when printing) every row shows, so the page still reads.
   - The first body row shows at start; ▶ Step reveals the next, ⟲ Reset goes back.
   - The row just revealed is highlighted, so the eye follows the pointer moves.
   - No inline handlers (the CSP forbids them): listeners are attached here.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  function setup(table) {
    // every row except header rows (all <th>), with or without <thead>/<tbody>
    var rows = Array.prototype.filter.call(table.rows, function (r) {
      return r.querySelector('td') !== null;
    });
    if (rows.length < 2) return;
    var shown = 1;
    var bar = document.createElement('div');
    bar.className = 'step-bar';
    var next = document.createElement('button');
    next.type = 'button';
    next.className = 'step-btn';
    var reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'step-btn ghost';
    reset.textContent = '⟲ Reset';
    var count = document.createElement('span');
    count.className = 'step-count';
    bar.appendChild(next); bar.appendChild(reset); bar.appendChild(count);
    table.parentNode.insertBefore(bar, table);
    table.classList.add('step-on');

    function paint() {
      rows.forEach(function (r, i) {
        r.classList.toggle('step-hide', i >= shown);
        r.classList.toggle('step-now', i === shown - 1 && shown > 1);
      });
      var done = shown >= rows.length;
      next.textContent = done ? '✅ Done' : '▶ Step';
      next.disabled = done;
      count.textContent = shown + ' / ' + rows.length;
    }
    next.addEventListener('click', function () { if (shown < rows.length) { shown++; paint(); } });
    reset.addEventListener('click', function () { shown = 1; paint(); });
    paint();
  }
  function init() {
    var tables = document.querySelectorAll('table.step');
    for (var i = 0; i < tables.length; i++) setup(tables[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
