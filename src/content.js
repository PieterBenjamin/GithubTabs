// Runs on every github.com page. Watches for PR pages (including SPA
// navigation), asks the background worker for status, and pins our favicon
// against GitHub's own dynamic favicon updates.

(() => {
  const LINK_ATTR = "data-pr-tab-status";
  let currentPr = null;   // { owner, repo, number }
  let currentBadge = null;
  let headObserver = null;

  function parsePr() {
    const m = /^\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:\/|$)/.exec(location.pathname);
    return m ? { owner: m[1], repo: m[2], number: Number(m[3]) } : null;
  }

  function samePr(a, b) {
    return !!a && !!b && a.owner === b.owner && a.repo === b.repo && a.number === b.number;
  }

  function onNavigate() {
    const pr = parsePr();
    if (samePr(pr, currentPr)) return;
    currentPr = pr;
    currentBadge = null;
    if (pr) {
      chrome.runtime.sendMessage({ type: "watch", pr }).catch(() => {});
    } else {
      chrome.runtime.sendMessage({ type: "unwatch" }).catch(() => {});
      restoreFavicon();
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type !== "status" || !currentPr) return;
    currentBadge = msg.badge;
    applyFavicon();
  });

  function applyFavicon() {
    if (!currentBadge || currentBadge === "none") { restoreFavicon(); return; }
    const url = prtsDrawFavicon(currentBadge, document);
    if (!url) { restoreFavicon(); return; }

    // Remove competing icons (GitHub swaps these dynamically too).
    for (const link of document.querySelectorAll(
      `link[rel~="icon"]:not([${LINK_ATTR}]), link[rel="alternate icon"]:not([${LINK_ATTR}])`
    )) {
      link.remove();
    }
    let ours = document.querySelector(`link[${LINK_ATTR}]`);
    if (!ours) {
      ours = document.createElement("link");
      ours.rel = "icon";
      ours.type = "image/png";
      ours.setAttribute(LINK_ATTR, "1");
      document.head.appendChild(ours);
    }
    if (ours.href !== url) ours.href = url;
    watchHead();
  }

  function restoreFavicon() {
    const ours = document.querySelector(`link[${LINK_ATTR}]`);
    if (ours) ours.remove();
    // GitHub re-adds its own icon on navigation; nothing else to do.
  }

  // Re-assert our icon if GitHub injects or edits favicon links after us.
  function watchHead() {
    if (headObserver) return;
    headObserver = new MutationObserver((mutations) => {
      if (!currentBadge || currentBadge === "none") return;
      const foreign = document.querySelector(
        `link[rel~="icon"]:not([${LINK_ATTR}]), link[rel="alternate icon"]:not([${LINK_ATTR}])`
      );
      const ours = document.querySelector(`link[${LINK_ATTR}]`);
      if (foreign || !ours) applyFavicon();
    });
    headObserver.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "rel"] });
  }

  // --- navigation detection (GitHub is a Turbo SPA) ---
  document.addEventListener("turbo:load", onNavigate);
  document.addEventListener("turbo:render", onNavigate);
  window.addEventListener("popstate", onNavigate);
  setInterval(() => {  // belt and braces: catch pushState we didn't hear about
    const pr = parsePr();
    if (!samePr(pr, currentPr)) onNavigate();
  }, 2000);

  // Refresh promptly when the user returns to the tab.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && currentPr) {
      chrome.runtime.sendMessage({ type: "refresh" }).catch(() => {});
    }
  });

  onNavigate();
})();
