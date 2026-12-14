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
  // Visible-row caps: 6 rows on phones (up to 699px wide), 7 rows from 700px up (tablets, desktop).
  var MOBILE_MAX = 699;

  function viewportWidth() {
    return window.innerWidth || document.documentElement.clientWidth || 0;
  }

  function settings() {
    var w = viewportWidth();
    if (w <= 379) return { target: 60, gap: 3 };
    if (w <= 599) return { target: 63, gap: 4 };
    if (w <= 899) return { target: 68, gap: 4 };
    return { target: 71, gap: 5 };
  }

  // Fail open: plain CSS layout, every card visible (and loadable).
  function showAll() {
    for (var q = 0; q < n; q++) {
      var im = items[q].querySelector("img");
      if (im && !im.getAttribute("src") && im.getAttribute("data-src")) im.setAttribute("src", im.getAttribute("data-src"));
    }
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
    tuneLoading(pick.k);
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
      // Cap visible rows, keeping whole rows so the last visible row stays full.
      var maxRows = viewportWidth() <= MOBILE_MAX ? 6 : 7;
      if (pick.rows.length > maxRows) {
        var rows = pick.rows.slice(0, maxRows), k = 0;
        for (var r = 0; r < rows.length; r++) k += rows[r].length;
        pick = { k: k, rows: rows, gap: pick.gap };
      }
      apply(pick, W);
    } catch (e) {
      showAll();
    }
  }

  // Random order on every page load: Fisher-Yates over all tiles. Whole <li>
  // elements move, so each image keeps its own link and alt text. Runs once,
  // before the first layout, so resizes and the address bar never reshuffle.
  function shuffle() {
    for (var i = n - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var ti = items[i]; items[i] = items[j]; items[j] = ti;
      var ta = ars[i]; ars[i] = ars[j]; ars[j] = ta;
    }
    var frag = document.createDocumentFragment();
    for (var k = 0; k < n; k++) frag.appendChild(items[k]);
    list.appendChild(frag);
  }

  // Loading hints follow the tiles that are actually visible after the shuffle:
  // the first visible tile gets high priority, the first visible row loads
  // eagerly, other visible tiles lazy, and hidden tiles never load.
  var EAGER_FIRST = 12;
  function tuneLoading(visibleCount) {
    for (var i = 0; i < n; i++) {
      var img = items[i].querySelector("img");
      if (!img) continue;
      var src = img.getAttribute("src") || img.getAttribute("data-src");
      if (i < visibleCount) {
        if (src && !img.getAttribute("src")) img.setAttribute("src", src);
        if (i === 0) img.setAttribute("fetchpriority", "high"); else img.removeAttribute("fetchpriority");
        if (i < EAGER_FIRST) img.removeAttribute("loading"); else img.setAttribute("loading", "lazy");
      } else {
        img.removeAttribute("fetchpriority");
        img.setAttribute("loading", "lazy");
        if (img.getAttribute("src") && !(img.complete && img.naturalWidth > 0)) {
          img.setAttribute("data-src", img.getAttribute("src"));
          img.removeAttribute("src");
        } else if (img.getAttribute("src")) {
          img.setAttribute("data-src", img.getAttribute("src"));
        }
      }
    }
  }

  var lastVW = viewportWidth();

  // Re-run only when the container WIDTH changes (or the viewport width crosses
  // the phone/desktop breakpoint, which changes the row cap). Height-only changes (the iOS
  // address bar showing or hiding) and our own height edits are ignored.
  function onSize() {
    var W = list.clientWidth;
    var vw = viewportWidth();
    var crossed = (vw <= MOBILE_MAX) !== (lastVW <= MOBILE_MAX);
    lastVW = vw;
    if (W !== lastW || crossed) layout();
  }

  try { shuffle(); } catch (e) { /* keep the HTML order */ }
  layout();
  if (window.ResizeObserver) {
    new ResizeObserver(onSize).observe(list);
  } else {
    window.addEventListener("resize", onSize);
  }
  window.addEventListener("orientationchange", function () { setTimeout(onSize, 150); });
  window.addEventListener("load", onSize);
})();
