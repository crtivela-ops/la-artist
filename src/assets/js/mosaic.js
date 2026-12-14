// Homepage mosaic: justified rows that fill the full width, dropping the leftover
// cards that would make a short last row. Without JS the CSS flex layout is used.
(function () {
  "use strict";
  var list = document.querySelector("[data-mosaic]");
  if (!list) return;
  var items = [].slice.call(list.querySelectorAll(".mosaic-item"));
  var ars = items.map(function (li) {
    var v = parseFloat(li.style.getPropertyValue("--ar"));
    return v > 0 ? v : 1.5;
  });
  var n = items.length;
  var scheduled = false;

  function settings() {
    var w = window.innerWidth;
    if (w <= 379) return { target: 60, gap: 3 };
    if (w <= 599) return { target: 63, gap: 4 };
    if (w <= 899) return { target: 68, gap: 4 };
    return { target: 71, gap: 5 };
  }

  // Split the first k cards (in order) into rows the way flex-wrap would.
  function greedy(k, W, t, g) {
    var rows = [], cur = [], sum = 0;
    for (var i = 0; i < k; i++) {
      var add = ars[i] * t;
      if (cur.length && sum + add + g * cur.length > W + 0.5) {
        rows.push(cur);
        cur = [];
        sum = 0;
      }
      cur.push(i);
      sum += add;
    }
    if (cur.length) rows.push(cur);
    return rows;
  }

  function deviation(rows, W, t, g) {
    // Worst row-height difference from the target, ignoring nothing.
    var worst = 0;
    for (var r = 0; r < rows.length; r++) {
      var s = 0;
      for (var j = 0; j < rows[r].length; j++) s += ars[rows[r][j]];
      var h = (W - g * (rows[r].length - 1)) / s;
      worst = Math.max(worst, Math.abs(h / t - 1));
    }
    return worst;
  }

  function layout() {
    scheduled = false;
    var W = list.clientWidth;
    if (!W) return;
    var st = settings(), t = st.target, g = st.gap;
    // Largest prefix whose greedy rows are all full, preferring even row heights.
    var best = null, fallback = null;
    for (var k = n; k >= 1; k--) {
      var rows = greedy(k, W, t, g);
      var used = 0;
      for (var r = 0; r < rows.length; r++) used += rows[r].length;
      // greedy uses all k cards; the last row is "full" only if it wrapped naturally,
      // i.e. it holds enough width. Check: last row's natural width >= W.
      var last = rows[rows.length - 1], nat = g * (last.length - 1);
      for (var j = 0; j < last.length; j++) nat += ars[last[j]] * t;
      // The last row counts as full if the next card would not have fitted on it
      // (or, at the end of the list, if it already spans the width).
      var full;
      if (k < n) {
        full = nat + g + ars[k] * t > W + 0.5;
      } else {
        full = nat >= W - 0.5;
      }
      if (!full) continue;
      var d = deviation(rows, W, t, g);
      if (!fallback || d < fallback.d) fallback = { k: k, rows: rows, d: d };
      if (d <= 0.3) { best = { k: k, rows: rows, d: d }; break; }
    }
    var pick = best || fallback;
    if (!pick) return;
    list.classList.add("is-laid-out");
    list.style.setProperty("--mg", g + "px");
    for (var i = 0; i < n; i++) {
      items[i].hidden = i >= pick.k;
    }
    for (var r2 = 0; r2 < pick.rows.length; r2++) {
      var row = pick.rows[r2], s = 0;
      for (var q = 0; q < row.length; q++) s += ars[row[q]];
      var h = (W - g * (row.length - 1)) / s;
      // Integer pixel widths that add up exactly to W.
      var widths = [], acc = 0, usedW = 0;
      var avail = W - g * (row.length - 1);
      for (var q2 = 0; q2 < row.length; q2++) {
        acc += ars[row[q2]] / s * avail;
        var wpx = Math.round(acc) - usedW;
        widths.push(wpx);
        usedW += wpx;
      }
      var hpx = Math.round(h * 100) / 100;
      for (var q3 = 0; q3 < row.length; q3++) {
        items[row[q3]].style.width = widths[q3] + "px";
        items[row[q3]].style.height = hpx + "px";
      }
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(layout);
  }

  layout();
  if (window.ResizeObserver) {
    new ResizeObserver(schedule).observe(list);
  } else {
    window.addEventListener("resize", schedule);
  }
  window.addEventListener("load", schedule);
})();
