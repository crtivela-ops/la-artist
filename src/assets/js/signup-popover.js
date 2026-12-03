(function () {
  var instances = [];

  document.querySelectorAll("[data-signup-pop]").forEach(function (root) {
    if (root.dataset.ready) return;
    root.dataset.ready = "1";
    var trigger = root.querySelector("[data-signup-pop-trigger]");
    var pop = root.querySelector("[data-signup-pop-panel]");
    var form = root.querySelector("[data-signup-pop-form]");
    var fields = root.querySelector("[data-signup-pop-fields]");
    var thanks = root.querySelector("[data-signup-pop-thanks]");
    var email = root.querySelector("input[type='email']");
    var inline = root.hasAttribute("data-signup-pop-inline");
    if (!trigger || !pop) return;

    function isOpen() {
      return trigger.getAttribute("aria-expanded") === "true";
    }

    function position() {
      if (inline) return;
      if (window.matchMedia("(max-width: 599px)").matches) {
        var header = document.querySelector("header.top");
        var bottom = header ? header.getBoundingClientRect().bottom : 72;
        pop.style.top = Math.round(bottom + 8) + "px";
      } else {
        pop.style.top = "";
      }
    }

    function closeNav() {
      var navBtn = document.getElementById("nav-toggle");
      if (navBtn && navBtn.getAttribute("aria-expanded") === "true") navBtn.click();
    }

    function closeOthers() {
      instances.forEach(function (inst) {
        if (inst.root !== root) inst.close(false);
      });
    }

    function open() {
      closeOthers();
      if (!inline) closeNav();
      pop.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      position();
      if (email && !email.closest("[hidden]")) email.focus();
      else if (thanks && !thanks.hidden) thanks.focus();
    }

    function close(restoreFocus) {
      if (!isOpen()) return;
      pop.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      if (!inline) pop.style.top = "";
      if (restoreFocus !== false) trigger.focus();
    }

    trigger.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (isOpen()) close();
      else open();
    });

    document.addEventListener("click", function (event) {
      if (isOpen() && !root.contains(event.target)) close(false);
    }, true);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && isOpen()) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }, true);

    window.addEventListener("resize", function () {
      if (isOpen()) position();
    });

    var navBtn = document.getElementById("nav-toggle");
    if (inline && navBtn) {
      navBtn.addEventListener("click", function () {
        if (navBtn.getAttribute("aria-expanded") === "true") close(false);
      });
    }

    if (form) {
      form.addEventListener("submit", function () {
        window.setTimeout(function () {
          if (fields) fields.hidden = true;
          if (thanks) {
            thanks.hidden = false;
            thanks.setAttribute("tabindex", "-1");
            thanks.focus();
          }
        }, 700);
      });
    }

    instances.push({ root: root, close: close, isOpen: isOpen });
  });
})();
