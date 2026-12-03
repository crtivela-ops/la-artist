// Typeahead over the public archive: artist, neighborhood, and ZIP.
// No libraries, no external services. Index is generated at build time.
(function () {
  "use strict";

  var roots = document.querySelectorAll("[data-artist-search]");
  if (!roots.length) return;

  function fold(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function withPrefix(prefix, path) {
    if (!path) return path;
    if (/^https?:/i.test(path)) return path;
    var p = prefix || "/";
    if (!p.endsWith("/")) p += "/";
    return p + String(path).replace(/^\//, "");
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hoodsOf(row) {
    var list = [];
    if (row.h) list.push(row.h);
    if (row.hs && row.hs.length) list = list.concat(row.hs);
    return list;
  }

  function zipsOf(row) {
    var list = [];
    if (row.z) list.push(String(row.z));
    if (row.zs && row.zs.length) {
      for (var i = 0; i < row.zs.length; i++) list.push(String(row.zs[i]));
    }
    return list;
  }

  function zipMatches(q, zip) {
    var zf = fold(zip);
    if (!q || !zf) return false;
    if (/^\d+$/.test(q) && /^\d+$/.test(zf)) return zf === q || zf.startsWith(q);
    return rank(q, zf) !== -1;
  }

  var indexPromise = null;
  function loadIndex(url) {
    if (!indexPromise) {
      indexPromise = fetch(url, { credentials: "same-origin" })
        .then(function (r) {
          if (!r.ok) throw new Error("search index " + r.status);
          return r.json();
        })
        .then(function (rows) {
          return (rows || []).map(function (row) {
            row._k = fold(row.n);
            row._hoods = hoodsOf(row);
            row._zips = zipsOf(row);
            row._hf = row._hoods.map(fold);
            return row;
          });
        });
    }
    return indexPromise;
  }

  function rank(query, key) {
    if (!query) return -1;
    if (key === query) return 0;
    if (key.startsWith(query)) return 1;
    var words = key.split(" ");
    for (var i = 0; i < words.length; i++) {
      if (words[i].startsWith(query)) return 2;
    }
    if (key.indexOf(query) !== -1) return 3;
    return -1;
  }

  function better(a, b) {
    if (a === -1) return b;
    if (b === -1) return a;
    return a < b ? a : b;
  }

  function fieldRank(q, row) {
    var best = rank(q, row._k);
    var i;
    for (i = 0; i < (row._hf || []).length; i++) best = better(best, rank(q, row._hf[i]));
    for (i = 0; i < (row._zips || []).length; i++) {
      if (zipMatches(q, row._zips[i])) {
        var zf = fold(row._zips[i]);
        best = better(best, zf === q ? 0 : 1);
      }
    }
    return best;
  }

  function rowRank(q, row) {
    var best = fieldRank(q, row);
    if (best !== -1) return best;
    var tokens = q.split(" ").filter(Boolean);
    if (tokens.length < 2) return -1;
    var worst = 0;
    for (var i = 0; i < tokens.length; i++) {
      var r = fieldRank(tokens[i], row);
      if (r === -1) return -1;
      if (r > worst) worst = r;
    }
    return worst;
  }

  function meta(row, q) {
    var parts = [];
    var hoods = row._hoods || [];
    var zips = row._zips || [];
    var hoodShown = "";
    var zipShown = "";
    var i;
    if (q) {
      for (i = 0; i < hoods.length; i++) {
        if (rank(q, fold(hoods[i])) !== -1) { hoodShown = hoods[i]; break; }
      }
      for (i = 0; i < zips.length; i++) {
        if (zipMatches(q, zips[i])) { zipShown = zips[i]; break; }
      }
      if (!hoodShown && !zipShown) {
        var tokens = q.split(" ").filter(Boolean);
        for (i = 0; i < tokens.length && !hoodShown; i++) {
          for (var h = 0; h < hoods.length; h++) {
            if (rank(tokens[i], fold(hoods[h])) !== -1) { hoodShown = hoods[h]; break; }
          }
        }
        for (i = 0; i < tokens.length && !zipShown; i++) {
          for (var z = 0; z < zips.length; z++) {
            if (zipMatches(tokens[i], zips[z])) { zipShown = zips[z]; break; }
          }
        }
      }
    }
    if (!hoodShown && hoods[0]) hoodShown = hoods[0];
    if (hoodShown) parts.push(hoodShown);
    if (zipShown) parts.push("ZIP " + zipShown);
    else if (!hoodShown && zips[0]) parts.push("ZIP " + zips[0]);
    if (row.d) parts.push(row.d);
    return parts.join(" · ");
  }

  function bind(root) {
    var form = root.querySelector(".artist-search-form");
    var input = root.querySelector(".artist-search-input");
    var list = root.querySelector(".artist-search-results");
    var empty = root.querySelector(".artist-search-empty");
    var submit = root.querySelector(".artist-search-submit");
    if (!form || !input || !list) return;

    var prefix = root.getAttribute("data-prefix") || "/";
    var indexUrl = root.getAttribute("data-index");
    var filterList = root.getAttribute("data-filter-list") === "true";
    var active = -1;
    var matches = [];
    var ready = null;

    function close(clearActive) {
      list.hidden = true;
      list.innerHTML = "";
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      if (empty) empty.hidden = true;
      if (clearActive) active = -1;
      matches = [];
    }

    function setActive(i) {
      var opts = list.querySelectorAll("[role='option']");
      if (!opts.length) {
        active = -1;
        input.removeAttribute("aria-activedescendant");
        return;
      }
      if (i < 0) i = opts.length - 1;
      if (i >= opts.length) i = 0;
      active = i;
      for (var n = 0; n < opts.length; n++) {
        var on = n === i;
        opts[n].classList.toggle("is-active", on);
        opts[n].setAttribute("aria-selected", on ? "true" : "false");
      }
      opts[i].scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", opts[i].id);
    }

    function filterAz(query, rows) {
      if (!filterList) return;
      var q = fold(query);
      var groups = document.querySelectorAll("h2[id^='l-']");
      var links = document.querySelectorAll(".az a");
      var any = false;
      groups.forEach(function (h) {
        var ul = h.nextElementSibling;
        if (!ul || !ul.classList.contains("artistlist")) return;
        var shown = 0;
        ul.querySelectorAll("li").forEach(function (li) {
          var name = (li.getAttribute("data-artist") || (li.querySelector("a") && li.querySelector("a").textContent) || "").trim();
          var nameKey = fold(name);
          var ok = !q || rank(q, nameKey) !== -1;
          if (!ok && rows && rows.length) {
            ok = rows.some(function (row) {
              return row._k === nameKey && rowRank(q, row) !== -1;
            });
          }
          li.hidden = !ok;
          if (ok) shown++;
        });
        h.hidden = shown === 0;
        ul.hidden = shown === 0;
        if (shown) any = true;
        var letter = (h.id || "").replace(/^l-/, "");
        links.forEach(function (a) {
          var href = a.getAttribute("href") || "";
          if (href === "#l-" + letter) a.hidden = shown === 0;
        });
      });
      var nav = document.querySelector("nav.az");
      if (nav) nav.hidden = !!q && !any;
    }

    function render(query, rows) {
      var q = fold(query);
      if (!q) {
        close(true);
        if (empty) empty.hidden = true;
        filterAz("", rows);
        return;
      }
      matches = rows
        .map(function (row) {
          return { row: row, r: rowRank(q, row) };
        })
        .filter(function (x) { return x.r !== -1; })
        .sort(function (a, b) {
          if (a.r !== b.r) return a.r - b.r;
          var c = a.row.n.localeCompare(b.row.n, "en", { sensitivity: "base" });
          if (c) return c;
          return String(a.row.d || "").localeCompare(String(b.row.d || ""));
        })
        .map(function (x) { return x.row; });

      filterAz(query, rows);
      list.innerHTML = "";
      active = -1;
      input.removeAttribute("aria-activedescendant");

      if (!matches.length) {
        list.hidden = true;
        input.setAttribute("aria-expanded", "false");
        if (empty) empty.hidden = false;
        return;
      }
      if (empty) empty.hidden = true;

      var uid = input.id || "artist-search-q";
      matches.forEach(function (row, i) {
        var li = document.createElement("li");
        li.id = uid + "-opt-" + i;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        var href = withPrefix(prefix, "/art/" + row.s + "/");
        var sub = meta(row, q);
        li.innerHTML =
          '<a href="' + href + '">' +
            '<img src="' + withPrefix(prefix, "/assets/art/" + row.i + "-400.webp") + '" width="72" height="48" alt="" loading="lazy" decoding="async">' +
            "<span><b>" + escapeHtml(row.n) + "</b>" +
            (sub ? "<i>" + escapeHtml(sub) + "</i>" : "") +
            "</span></a>";
        li.querySelector("a").addEventListener("mousedown", function (e) {
          e.preventDefault();
        });
        li.addEventListener("click", function () {
          window.location.href = href;
        });
        list.appendChild(li);
      });
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      setActive(0);
    }

    function go(href) {
      if (href) window.location.href = href;
    }

    function searchNow() {
      var q = input.value;
      if (!q.trim()) {
        render("", []);
        return;
      }
      ready.then(function (rows) { render(q, rows); });
    }

    ready = loadIndex(indexUrl).catch(function () {
      if (empty) {
        empty.hidden = false;
        empty.textContent = "Search is unavailable. Browse artists A–Z instead.";
      }
      return [];
    });

    input.addEventListener("focus", function () { ready.then(function () {}); });
    input.addEventListener("input", searchNow);
    input.addEventListener("keydown", function (e) {
      var open = !list.hidden && matches.length;
      if (e.key === "ArrowDown") {
        if (!open) { searchNow(); }
        else setActive(active + 1);
        e.preventDefault();
      } else if (e.key === "ArrowUp") {
        if (open) { setActive(active - 1); e.preventDefault(); }
      } else if (e.key === "Home") {
        if (open) { setActive(0); e.preventDefault(); }
      } else if (e.key === "End") {
        if (open) { setActive(matches.length - 1); e.preventDefault(); }
      } else if (e.key === "Escape") {
        if (input.value) {
          input.value = "";
          render("", []);
        } else close(true);
        e.preventDefault();
      } else if (e.key === "Enter") {
        if (open && active >= 0 && matches[active]) {
          e.preventDefault();
          go(withPrefix(prefix, "/art/" + matches[active].s + "/"));
        }
      }
    });

    form.addEventListener("submit", function (e) {
      if (!input.value.trim()) {
        e.preventDefault();
        return;
      }
      if (!list.hidden && active >= 0 && matches[active]) {
        e.preventDefault();
        go(withPrefix(prefix, "/art/" + matches[active].s + "/"));
        return;
      }
      // With JS, stay on this page and show results instead of leaving for A–Z
      // unless this is already the A–Z page with an empty live list.
      e.preventDefault();
      searchNow();
    });

    document.addEventListener("click", function (e) {
      if (!root.contains(e.target)) {
        list.hidden = true;
        input.setAttribute("aria-expanded", "false");
      }
    });

    var params = new URLSearchParams(location.search);
    var initial = params.get("q");
    if (initial) {
      input.value = initial;
      ready.then(function (rows) { render(initial, rows); });
    }
  }

  roots.forEach(bind);
})();
