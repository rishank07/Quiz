(function () {
  "use strict";

  const practiceRoot = "/Original%20Practice/";
  const controlSelector = [
    '[onclick^="goToChapters("]', '[onclick^="goToQuiz("]',
    '[onclick^="switchSection("]', '[onclick^="prevSection("]',
    '[onclick^="nextSection("]', 'button[data-search-chapter]'
  ].join(",");
  let active;
  let replaying = false;
  let status;

  const style = document.createElement("style");
  style.textContent = `
    .efp-practice-opening {
      position: fixed;
      z-index: 9999;
      top: calc(env(safe-area-inset-top, 0px) + 12px);
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      border-radius: 999px;
      background: #1e40af;
      color: #fff;
      box-shadow: 0 2px 10px #0004;
      font: 600 14px/1.4 system-ui, sans-serif;
      white-space: nowrap;
      pointer-events: none;
    }
    .efp-practice-opening[hidden] { display: none; }
    .efp-practice-opening::before {
      content: "";
      box-sizing: border-box;
      width: 15px;
      height: 15px;
      border: 2px solid #ffffff66;
      border-top-color: #fff;
      border-radius: 50%;
      animation: efp-practice-spin .7s linear infinite;
    }
    .efp-practice-opening-control {
      outline: 2px solid #3b82f6 !important;
      outline-offset: 2px;
    }
    @keyframes efp-practice-spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) {
      .efp-practice-opening::before { animation: none; }
    }
  `;
  document.head.appendChild(style);

  function prepareStatus() {
    status = document.createElement("div");
    status.className = "efp-practice-opening";
    status.setAttribute("role", "status");
    status.hidden = true;
    document.body.appendChild(status);
  }

  function clear(entry = active) {
    if (!entry || active !== entry) return;
    clearTimeout(entry.timeout);
    entry.control.classList.remove("efp-practice-opening-control");
    if (entry.busy === null) entry.control.removeAttribute("aria-busy");
    else entry.control.setAttribute("aria-busy", entry.busy);
    status.hidden = true;
    status.textContent = "";
    active = null;
  }

  function show(control) {
    clear();
    if (!status) prepareStatus();
    active = { control, busy: control.getAttribute("aria-busy") };
    control.classList.add("efp-practice-opening-control");
    control.setAttribute("aria-busy", "true");
    status.hidden = false;
    status.textContent = "Opening… / खुल रहा है…";
    return active;
  }

  function isPlainClick(event) {
    return !event.defaultPrevented && event.button === 0 &&
      !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  }

  // Give the browser one paint before the current page rebuilds the quiz.
  document.addEventListener("click", function (event) {
    if (replaying || !isPlainClick(event)) return;
    const control = event.target.closest(controlSelector);
    if (!control || control.disabled) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (active && active.local) return;
    const entry = show(control);
    entry.local = true;
    const open = function () {
      if (active !== entry) return;
      if (!control.isConnected) {
        clear(entry);
        return;
      }
      replaying = true;
      try {
        control.click();
      } finally {
        replaying = false;
        if (!entry.waiting) clear(entry);
      }
    };
    if (document.hidden) setTimeout(open, 0);
    else requestAnimationFrame(function () { setTimeout(open, 0); });
  }, true);

  // The subject cards and some chapter cards use divs with button semantics.
  document.addEventListener("keydown", function (event) {
    if (event.defaultPrevented || (event.key !== "Enter" && event.key !== " ")) return;
    const control = event.target.closest(controlSelector);
    if (!control || control !== event.target || !control.matches('[role="button"]:not(button):not(a)')) return;
    event.preventDefault();
    if (!event.repeat) control.click();
  }, true);

  window.addEventListener("click", function (event) {
    if (!isPlainClick(event)) return;
    const link = event.target.closest("a[href]");
    if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
    const target = new URL(link.href, location.href);
    if (target.origin !== location.origin || !target.pathname.startsWith(practiceRoot) ||
        (target.pathname === location.pathname && target.search === location.search)) return;
    if (active && active.control === link) {
      event.preventDefault();
      return;
    }
    const entry = show(link);
    // A native navigation can be cancelled by the browser's Stop control.
    entry.timeout = setTimeout(function () { clear(entry); }, 30000);
  });

  window.EFPPracticeNavigation = {
    holdFor: function (task) {
      if (!replaying || !active) return;
      const entry = active;
      entry.waiting = true;
      const done = function () { clear(entry); };
      task.then(done, done);
    }
  };

  function reset() { clear(); }
  window.addEventListener("pagehide", reset);
  window.addEventListener("pageshow", reset);
  window.addEventListener("popstate", reset);
})();
