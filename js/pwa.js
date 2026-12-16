function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

async function showInstallHelp() {
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const android = /Android/i.test(ua);
  const standalone = isStandalone();
  let msg;
  if (standalone) {
    msg = "Classen Purple is already installed on this device.";
  } else if (ios) {
    msg = "On iPhone/iPad: open this site in Safari, tap Share, then tap \"Add to Home Screen\".";
  } else if (android) {
    msg = "On Android: open in Chrome, tap the menu (⋮), then tap \"Install app\" or \"Add to Home screen\".";
  } else {
    msg = "To install: open in Chrome/Edge and use the install icon in the address bar, or browser menu → \"Install Classen Purple\". Install needs HTTPS or localhost.";
  }
  const opts = { title: standalone ? "Already installed" : "Install Classen Purple", message: msg, confirmText: "OK", cancelText: "Close", danger: false, icon: standalone ? "💜" : "📲" };
  if (window.cpConfirm) return window.cpConfirm(opts);
  alert(msg);
  return true;
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.__cpInstallPrompt = e;
  window.dispatchEvent(new CustomEvent("classen-install-available"));
  // Visible fallback so the button never feels dead on unsupported/timing cases.
  const btn = document.getElementById("installAppBtn");
  if (btn && !btn.classList.contains("is-installed")) btn.textContent = "Install app";
});

window.addEventListener("appinstalled", () => {
  window.__cpInstallPrompt = null;
  window.dispatchEvent(new CustomEvent("classen-app-installed"));
});

window.cpInstallApp = async function cpInstallApp() {
  if (isStandalone()) {
    await showInstallHelp();
    return { outcome: "installed" };
  }
  const prompt = window.__cpInstallPrompt;
  if (!prompt) {
    await showInstallHelp();
    return { outcome: "unavailable" };
  }
  try {
    prompt.prompt();
    let choice = { outcome: "dismissed" };
    try { choice = await prompt.userChoice; } catch (_) {}
    window.__cpInstallPrompt = null;
    return choice || { outcome: "dismissed" };
  } catch (err) {
    console.warn("Install prompt failed:", err);
    await showInstallHelp();
    return { outcome: "error" };
  }
};

window.cpIsAppInstalled = isStandalone;

(function () {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js");
      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      if (reg && reg.waiting && navigator.serviceWorker.controller) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
      }
    } catch (err) {
      console.warn("Service worker registration failed:", err);
    }
  });
})();
