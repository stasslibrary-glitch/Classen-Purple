import { auth } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { THEMES, applyTheme, saveTheme, getCurrentThemeId } from "./theme.js";

const grid = document.getElementById("themeGrid");
const status = document.getElementById("themeStatus");
const countEl = document.getElementById("themeCount");
const searchInput = document.getElementById("themeSearch");

let saving = false;
let activeFilter = "all";

function renderThemes(filter = "") {
  if (!grid) return;
  const q = filter.trim().toLowerCase();
  const entries = Object.entries(THEMES).filter(([id, t]) => {
    if (!q) return true;
    return t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || id.includes(q);
  });

  grid.innerHTML = "";
  if (countEl) countEl.textContent = `${Object.keys(THEMES).length} THEMES`;

  if (!entries.length) {
    grid.innerHTML = `<div class="theme-empty">No themes match "${q.replace(/</g,"&lt;")}"</div>`;
    return;
  }

  entries.forEach(([id, theme]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-option";
    btn.dataset.theme = id;
    btn.setAttribute("aria-label", `Apply ${theme.name} theme`);
    const swatches = (theme.preview || [theme.start, theme.end]).map(c => `<span style="background:${c}"></span>`).join("");
    btn.innerHTML = `
      <div class="theme-preview" style="--preview-start:${theme.start};--preview-end:${theme.end};background:linear-gradient(135deg,var(--preview-start),var(--preview-end))">
        <div class="theme-preview-swatches">${swatches}</div>
      </div>
      <div class="theme-info">
        <strong>${theme.name}</strong>
        <small>${theme.description}</small>
      </div>
      <span class="theme-check" aria-hidden="true">✓</span>
    `;
    grid.appendChild(btn);
  });

  markSelected(getCurrentThemeId());
}

function markSelected(themeId) {
  grid?.querySelectorAll(".theme-option").forEach((btn) => {
    const selected = btn.dataset.theme === themeId;
    btn.classList.toggle("selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });
}

function setStatus(msg) { if (status) status.textContent = msg; }

renderThemes();

const initial = getCurrentThemeId();
markSelected(initial);
setStatus(`${THEMES[initial]?.name || "Theme"} is our current theme.`);

window.addEventListener("classen-theme-changed", (e) => {
  const id = e.detail?.themeId;
  if (!THEMES[id]) return;
  markSelected(id);
  setStatus(`${THEMES[id].name} is our current theme.`);
});

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.replace("index.html");
});

grid?.addEventListener("click", async (e) => {
  const btn = e.target.closest(".theme-option");
  if (!btn || saving) return;
  const id = btn.dataset.theme;
  if (!THEMES[id]) return;

  saving = true;
  grid.querySelectorAll(".theme-option").forEach(b => b.disabled = true);
  markSelected(id);
  setStatus(`Applying ${THEMES[id].name}...`);

  try {
    await saveTheme(id);
    setStatus(`✓ ${THEMES[id].name} is now our shared theme.`);
  } catch (err) {
    console.error("Theme save failed:", err);
    setStatus("Theme changed on this device, but sync failed.");
  } finally {
    saving = false;
    grid.querySelectorAll(".theme-option").forEach(b => b.disabled = false);
  }
});

searchInput?.addEventListener("input", (e) => renderThemes(e.target.value));

/* App icon selection */
const appIconGrid = document.getElementById("appIconGrid");
const appIconStatus = document.getElementById("appIconStatus");
const installAppBtn = document.getElementById("installAppBtn");

function markSelectedAppIcon(id) {
  const current = (window.getCurrentAppIcon ? window.getCurrentAppIcon() : (localStorage.getItem("classenPurpleAppIcon") || "purple"));
  const selected = id || current;
  appIconGrid?.querySelectorAll(".app-icon-option").forEach((btn) => {
    const on = btn.dataset.appIcon === selected;
    btn.classList.toggle("selected", on);
    btn.setAttribute("aria-pressed", String(on));
  });
  if (appIconStatus) {
    const names = { purple: "Purple heart", mum: "Mum" };
    appIconStatus.textContent = names[selected] || "Purple heart";
  }
}

function setInstallBtnState() {
  if (!installAppBtn) return;
  const installed = typeof window.cpIsAppInstalled === "function" && window.cpIsAppInstalled();
  if (installed) {
    installAppBtn.textContent = "App installed";
    installAppBtn.classList.add("is-installed");
    return;
  }
  if (window.__cpInstallPrompt) {
    installAppBtn.textContent = "Install app";
    installAppBtn.classList.remove("is-installed");
  } else {
    installAppBtn.textContent = "Install app";
    installAppBtn.classList.remove("is-installed");
  }
}

markSelectedAppIcon();
setInstallBtnState();
window.addEventListener("classen-app-icon-changed", (e) => markSelectedAppIcon(e.detail?.id));
window.addEventListener("classen-install-available", setInstallBtnState);
window.addEventListener("classen-app-installed", setInstallBtnState);

appIconGrid?.addEventListener("click", async (e) => {
  const btn = e.target.closest(".app-icon-option");
  if (!btn) return;
  const id = btn.dataset.appIcon;
  if (!id) return;
  const next = window.setAppIcon ? window.setAppIcon(id) : null;
  markSelectedAppIcon(id);
  if (next && window.cpConfirm) {
    await window.cpConfirm({
      title: "App icon updated",
      message: "The icon was updated for this browser. If Classen Purple is already installed on your home screen, remove it and install it again to see the new icon.",
      confirmText: "OK",
      cancelText: "Close",
      danger: false,
      icon: "💜"
    });
  } else if (next) {
    setStatus("App icon updated. Reinstall the app to see the new home-screen icon.");
  }
});

installAppBtn?.addEventListener("click", async () => {
  if (installAppBtn.disabled) return;
  installAppBtn.disabled = true;
  try {
    if (typeof window.cpInstallApp === "function") {
      await window.cpInstallApp();
    } else {
      const ua = navigator.userAgent || "";
      const ios = /iPhone|iPad|iPod/i.test(ua);
      const android = /Android/i.test(ua);
      const msg = ios
        ? "On iPhone/iPad: open in Safari, tap Share, then \"Add to Home Screen\"."
        : android
          ? "On Android: open in Chrome, tap the menu (⋮), then \"Install app\" or \"Add to Home screen\"."
          : "Open this app in Chrome or Edge over HTTPS/localhost, then use the browser install option.";
      if (window.cpConfirm) {
        await window.cpConfirm({ title: "Install Classen Purple", message: msg, confirmText: "OK", cancelText: "Close", danger: false, icon: "📲" });
      } else {
        alert(msg);
      }
    }
  } catch (err) {
    console.warn("Install action failed:", err);
    const msg = "Could not open the install prompt. Use your browser menu to install Classen Purple.";
    if (window.cpConfirm) await window.cpConfirm({ title: "Install Classen Purple", message: msg, confirmText: "OK", cancelText: "Close", danger: false, icon: "📲" });
    else alert(msg);
  } finally {
    installAppBtn.disabled = false;
    setInstallBtnState();
  }
});

const logoutBtn = document.getElementById("logoutBtn");
logoutBtn?.addEventListener("click", async () => {
  if (logoutBtn.disabled) return;
  const confirmed = await (window.cpConfirm ? window.cpConfirm({
    title: "Log out",
    message: "Do you want to log out of Classen Purple?",
    confirmText: "Log out",
    cancelText: "Cancel",
    danger: true,
    icon: "↪"
  }) : Promise.resolve(confirm("Do you want to log out of Classen Purple?")));

  if (!confirmed) return;

  logoutBtn.disabled = true;
  logoutBtn.innerHTML = '<span class="settings-logout-icon">↪</span><span>Logging out...</span>';

  try {
    await signOut(auth);
  } catch (error) {
    console.error("Logout failed:", error);
  } finally {
    window.location.replace("index.html");
  }
});
