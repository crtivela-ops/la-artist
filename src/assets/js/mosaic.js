// Homepage mosaic: justified rows that fill the full width, dropping the leftover
// cards that would make a short last row. The default (no JS, or any failure) is the
// plain CSS flex layout showing every card.
(function () {
  "use strict";
  var list = document.querySelector("[data-mosaic]");
  if (!list) return;
  var items = [].slice.call(list.querySelectorAll(".mosaic-item"));
  var n = items.length;
  if (!n) return;

  // Aspect ratios come from the width/height attributes (never naturalWidth,
  // which is 0 for lazy images that haven't loaded yet).
  var ars = items.map(function (li) {
    var img = li.querySelector("img");
    var w = img ? parseFloat(img.getAttribute("width")) : 0;
    var h = img ? parseFloat(img.getAttribute("height")) : 0;
    var v = w > 0 && h > 0 ? w / h : parseFloat(li.style.getPropertyValue("--ar"));
    return v > 0.2 && v < 5 ? v : 1.5;
  });

  var lastW = -1;
  var MAX_STRETCH = 1.45; // a row may be at most this much taller than the target height

  function settings() {
    var w = window.innerWidth || document.documentElement.clientWidth || 0;
    if (w <= 379) return { target: 60, gap: 3 };
    if (w <= 599) return { target: 63, gap: 4 };
    if (w <= 899) return { target: 68, gap: 4 };
    return { target: 71, gap: 5 };
  }

  // Fail open: plain CSS layout, every card visible.
  function showAll() {
    list.classList.remove("is-laid-out");
    for (var i = 0; i < n; i++) {
      items[i].hidden = false;
      items[i].style.width = "";
      items[i].style.height = "";
    }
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

  function rowHeight(row, W, g) {
    var s = 0;
    for (var j = 0; j < row.length; j++) s += ars[row[j]];
    return (W - g * (row.length - 1)) / s;
  }

  function compute(W) {
    var st = settings(), t = st.target, g = st.gap;
    // Largest prefix whose last row is genuinely full (the next card would not fit)
    // and whose rows all stay close to the target height.
    for (var k = n; k >= 1; k--) {
      var rows = greedy(k, W, t, g);
      var last = rows[rows.length - 1];
      var nat = g * (last.length - 1);
      for (var j = 0; j < last.length; j++) nat += ars[last[j]] * t;
      var full = k < n ? nat + g + ars[k] * t > W + 0.5 : nat >= W - 0.5;
      if (!full) continue;
      var ok = true;
      for (var r = 0; r < rows.length; r++) {
        if (rowHeight(rows[r], W, g) > t * MAX_STRETCH) { ok = false; break; }
      }
      if (!ok) continue;
      return { k: k, rows: rows, gap: g };
    }
    return null;
  }

  function apply(pick, W) {
    var g = pick.gap;
    list.classList.add("is-laid-out");
    list.style.setProperty("--mg", g + "px");
    for (var i = 0; i < n; i++) items[i].hidden = i >= pick.k;
    for (var r = 0; r < pick.rows.length; r++) {
      var row = pick.rows[r], s = 0;
      for (var q = 0; q < row.length; q++) s += ars[row[q]];
      var avail = W - g * (row.length - 1);
      var hpx = Math.round((avail / s) * 100) / 100;
      // Integer pixel widths that add up exactly to the row width.
      var acc = 0, usedW = 0;
      for (var q2 = 0; q2 < row.length; q2++) {
        acc += (ars[row[q2]] / s) * avail;
        var wpx = Math.round(acc) - usedW;
        usedW += wpx;
        items[row[q2]].style.width = wpx + "px";
        items[row[q2]].style.height = hpx + "px";
      }
    }
  }

  function layout() {
    try {
      var W = list.clientWidth;
      if (!isFinite(W) || W < 200 || W > 4000) { lastW = -1; showAll(); return; }
      lastW = W;
      var pick = compute(W);
      // Nothing sensible, or fewer than 2 rows: leave the plain layout showing everything.
      if (!pick || pick.rows.length < 2 || pick.k < n * 0.5) { showAll(); return; }
      apply(pick, W);
    } catch (e) {
      showAll();
    }
  }

  // Re-run only when the container WIDTH changes. Height-only changes (the iOS
  // address bar showing or hiding) and our own height edits are ignored.
  function onSize() {
    var W = list.clientWidth;
    if (W !== lastW) layout();
  }

  layout();
  if (window.ResizeObserver) {
    new ResizeObserver(onSize).observe(list);
  } else {
    window.addEventListener("resize", onSize);
  }
  window.addEventListener("orientationchange", function () { setTimeout(onSize, 150); });
  window.addEventListener("load", onSize);
})();
