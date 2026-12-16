(function () {
  const appIconGrid = document.getElementById("appIconGrid");
  const appIconStatus = document.getElementById("appIconStatus");
  const installAppBtn = document.getElementById("installAppBtn");
  const iconSection = document.querySelector(".settings-app-icon");

  function ensureNote() {
    if (!iconSection) return null;
    let el = iconSection.querySelector(".app-icon-action-note");
    if (!el) {
      el = document.createElement("div");
      el.className = "app-icon-action-note";
      el.setAttribute("aria-live", "polite");
      iconSection.appendChild(el);
    }
    return el;
  }

  function setNote(msg, kind) {
    const el = ensureNote();
    if (!el) return;
    el.textContent = msg || "";
    el.dataset.kind = kind || "info";
    el.classList.toggle("show", !!msg);
  }

  function currentIcon() {
    if (typeof window.getCurrentAppIcon === "function") return window.getCurrentAppIcon();
    try { return localStorage.getItem("classenPurpleAppIcon") || "purple"; } catch (_) { return "purple"; }
  }

  function markSelectedAppIcon(id) {
    const selected = id || currentIcon();
    if (appIconGrid) {
      appIconGrid.querySelectorAll(".app-icon-option").forEach((btn) => {
        const on = btn.dataset.appIcon === selected;
        btn.classList.toggle("selected", on);
        btn.setAttribute("aria-pressed", String(on));
      });
    }
    if (appIconStatus) {
      const names = { purple: "Purple heart", mum: "Mum" };
      appIconStatus.textContent = names[selected] || "Purple heart";
    }
  }

  async function showDialog(opts) {
    try {
      if (typeof window.cpConfirm === "function") return await window.cpConfirm(opts);
    } catch (_) {}
    const msg = (opts && opts.title ? opts.title + "\n\n" : "") + ((opts && opts.message) || "");
    try { window.alert(msg); } catch (_) { console.log(msg); }
    return true;
  }

  function isStandalone() {
    return !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  }

  function setInstallBtnState() {
    if (!installAppBtn) return;
    const installed = (typeof window.cpIsAppInstalled === "function" && window.cpIsAppInstalled()) || isStandalone();
    installAppBtn.disabled = false;
    if (installed) {
      installAppBtn.textContent = "App installed";
      installAppBtn.classList.add("is-installed");
    } else {
      installAppBtn.textContent = "Install app";
      installAppBtn.classList.remove("is-installed");
    }
  }

  markSelectedAppIcon();
  setInstallBtnState();
  window.addEventListener("classen-app-icon-changed", (e) => markSelectedAppIcon(e && e.detail && e.detail.id));
  window.addEventListener("classen-install-available", () => { setInstallBtnState(); setNote("Install is ready. Tap the button to add Classen Purple to your home screen.", "ok"); });
  window.addEventListener("classen-app-installed", () => { setInstallBtnState(); setNote("Classen Purple was installed.", "ok"); });
  window.addEventListener("load", setInstallBtnState);

  if (appIconGrid) {
    appIconGrid.addEventListener("click", async (e) => {
      const btn = e.target && e.target.closest ? e.target.closest(".app-icon-option") : null;
      if (!btn) return;
      const id = btn.dataset.appIcon;
      if (!id) return;
      try {
        if (typeof window.setAppIcon === "function") window.setAppIcon(id);
        else localStorage.setItem("classenPurpleAppIcon", id);
      } catch (_) {}
      markSelectedAppIcon(id);
      setNote((id === "mum" ? "Mum" : "Purple heart") + " icon selected. Reinstall the app if it is already on your home screen.", "ok");
      await showDialog({
        title: "App icon updated",
        message: "The icon was updated for this browser. If Classen Purple is already installed on your home screen, remove it and install it again to see the new icon.",
        confirmText: "OK",
        cancelText: "Close",
        danger: false,
        icon: "💜"
      });
    });
  }

  async function fallbackInstallMessage() {
    const ua = navigator.userAgent || "";
    const ios = /iPhone|iPad|iPod/i.test(ua);
    const android = /Android/i.test(ua);
    const secure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
    let msg;
    if (isStandalone()) {
      msg = "Classen Purple is already installed on this device.";
    } else if (ios) {
      msg = "On iPhone/iPad: open this site in Safari, tap Share, then tap \"Add to Home Screen\".";
    } else if (android) {
      msg = "On Android: open in Chrome, tap the menu (⋮), then tap \"Install app\" or \"Add to Home screen\".";
    } else if (!secure) {
      msg = "Install needs HTTPS or localhost. Open the app on a local server or deployed site, then use Chrome/Edge menu → \"Install Classen Purple\".";
    } else {
      msg = "If the browser install prompt does not appear, use Chrome/Edge menu → \"Install Classen Purple\" or the install icon in the address bar.";
    }
    setNote(msg, "info");
    await showDialog({ title: isStandalone() ? "Already installed" : "Install Classen Purple", message: msg, confirmText: "OK", cancelText: "Close", danger: false, icon: "📲" });
  }

  if (installAppBtn) {
    installAppBtn.addEventListener("click", async () => {
      if (installAppBtn.disabled) return;
      installAppBtn.disabled = true;
      const oldLabel = installAppBtn.textContent;
      installAppBtn.textContent = "Opening...";
      try {
        if (typeof window.cpInstallApp === "function") {
          const result = await window.cpInstallApp();
          if (!result || result.outcome === "unavailable") {
            // cpInstallApp already shows help in most cases, but keep a visible note too.
            const ua = navigator.userAgent || "";
            const ios = /iPhone|iPad|iPod/i.test(ua);
            const android = /Android/i.test(ua);
            if (ios) setNote("On iPhone/iPad: open in Safari, tap Share, then \"Add to Home Screen\".", "info");
            else if (android) setNote("On Android: open in Chrome, tap menu (⋮), then \"Install app\".", "info");
            else setNote("Use Chrome/Edge over HTTPS/localhost, then browser menu → Install Classen Purple.", "info");
          } else if (result.outcome === "accepted") {
            setNote("Install accepted. Classen Purple is being added.", "ok");
          } else if (result.outcome === "dismissed") {
            setNote("Install prompt was dismissed.", "info");
          }
        } else {
          await fallbackInstallMessage();
        }
      } catch (err) {
        console.warn("Install action failed:", err);
        await fallbackInstallMessage();
      } finally {
        installAppBtn.disabled = false;
        if (!installAppBtn.classList.contains("is-installed")) installAppBtn.textContent = oldLabel || "Install app";
        setInstallBtnState();
      }
    });
  }
})();
