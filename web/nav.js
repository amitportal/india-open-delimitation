/* India Open Delimitation — Shared Topbar Dropdowns & Cross-Page Navigation Behavior */
(function () {
  "use strict";

  function closeDropdowns(except) {
    document.querySelectorAll("details.nav-dropdown[open]").forEach((d) => {
      if (d !== except) d.removeAttribute("open");
    });
  }

  function boot() {
    // Allow only one topbar dropdown open at a time
    document.addEventListener("toggle", (ev) => {
      const target = ev.target;
      if (target && target.matches && target.matches("details.nav-dropdown") && target.open) {
        closeDropdowns(target);
      }
    }, true);

    // Close dropdowns when clicking outside or clicking an item inside
    document.addEventListener("click", (ev) => {
      const insideMenu = ev.target.closest && ev.target.closest("details.nav-dropdown");
      if (!insideMenu) {
        closeDropdowns(null);
        return;
      }
      if (ev.target.closest("a, button")) {
        setTimeout(() => closeDropdowns(null), 10);
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") closeDropdowns(null);
    });
  }

  window.IODNav = { closeDropdowns };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
