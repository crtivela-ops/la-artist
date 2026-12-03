// Artist-name typeahead. No libraries, no external services.
// Index is generated at build time from the public archive.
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

  function meta(row) {
    var parts = [];
    if (row.h) parts.push(row.h);
    else if (row.z) parts.push("ZIP " + row.z);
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

    function filterAz(query) {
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
          var ok = !q || rank(q, fold(name)) !== -1;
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
        filterAz("");
        return;
      }
      matches = rows
        .map(function (row) {
          return { row: row, r: rank(q, row._k) };
        })
        .filter(function (x) { return x.r !== -1; })
        .sort(function (a, b) {
          if (a.r !== b.r) return a.r - b.r;
          var c = a.row.n.localeCompare(b.row.n, "en", { sensitivity: "base" });
          if (c) return c;
          return String(a.row.d || "").localeCompare(String(b.row.d || ""));
        })
        .map(function (x) { return x.row; });

      filterAz(query);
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
        var sub = meta(row);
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
