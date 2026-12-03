(function () {
  document.querySelectorAll("[data-notify-signup]").forEach(function (form) {
    if (form.dataset.ready) return;
    form.dataset.ready = "1";
    var fields = form.querySelector("[data-notify-signup-fields]");
    var thanks = form.querySelector("[data-notify-signup-thanks]");
    form.addEventListener("submit", function () {
      window.setTimeout(function () {
        if (fields) fields.hidden = true;
        if (thanks) {
          thanks.hidden = false;
          thanks.focus && thanks.setAttribute("tabindex", "-1");
          thanks.focus();
        }
      }, 700);
    });
  });
})();
