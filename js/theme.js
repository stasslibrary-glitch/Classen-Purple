import { db } from "./firebase.js";
import {
  doc, onSnapshot, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const THEME_KEY = "classenPurpleTheme";
const DEFAULT_THEME = "purple";
const themeRef = doc(db, "appSettings", "globalTheme");

export const THEMES = {
  "xmas":            { name: "Xmas",            description: "Deep festive green, gold, and 3D snow layers",      decoration: "snow",      start: "#0f4d2e", end: "#d4af37", preview: ["#0f4d2e","#1e7a45","#d4af37","#f6e7b2"] },
  "happy-new-year":  { name: "Happy New Year",  description: "Midnight celebration with fireworks and gold sparkles", decoration: "fireworks", start: "#0b1026", end: "#f5c451", preview: ["#0b1026","#1a2a5a","#f5c451","#ff6fb1"] },
  "year-2027":       { name: "2027",            description: "Futuristic neon countdown glow for 2027",           decoration: "confetti",  start: "#12062a", end: "#00e5ff", preview: ["#12062a","#6d28d9","#00e5ff","#ffd166"] },
  "purple":          { name: "Purple",          description: "Royal purple glass with floating bokeh orbs",       decoration: "orbs",      start: "#3b1366", end: "#b388ff", preview: ["#2a0f4a","#6b35b8","#b388ff","#eadbff"] },
  "red":             { name: "Red",             description: "Crimson neon with rising ember particles",          decoration: "embers",    start: "#2a0b0f", end: "#ff3b4e", preview: ["#1a0a0c","#7a101a","#ff3b4e","#ff8a95"] },
  "purple-sky":      { name: "Purple Sky",      description: "Midnight purple sky with twinkling shooting stars", decoration: "stars",     start: "#120826", end: "#8b5cf6", preview: ["#120826","#2e1065","#6d28d9","#c4b5fd"] },
  "water":           { name: "Water (Rain)",    description: "Deep ocean glass with rain and ripples",            decoration: "rain",      start: "#06283d", end: "#4fc3f7", preview: ["#041c2c","#0b4f6c","#2aa7d8","#bdefff"] },
  "cyberpunk-grid":  { name: "Cyberpunk 3D Grid", description: "Neon pink/cyan synthwave grid horizon",           decoration: "cyberpunk", start: "#090014", end: "#ff2bd6", preview: ["#090014","#2d0a4e","#ff2bd6","#00f5ff"] },
  "floating-cubes":  { name: "3D Floating Cubes", description: "Modern slate with rotating 3D cubes",            decoration: "cubes",     start: "#1e293b", end: "#94a3b8", preview: ["#0f172a","#334155","#64748b","#cbd5e1"] },
  "aurora":          { name: "Northern Lights", description: "Emerald/teal aurora waves in deep night",           decoration: "aurora",    start: "#04251d", end: "#34d399", preview: ["#031a14","#0f6a58","#34d399","#a7f3d0"] }
};

// Backward compatibility for removed/old theme IDs
const LEGACY_MAP = {
  "lavender-dream": "purple",
  "midnight-love": "purple-sky",
  "blush-romance": "red",
  "royal-gold": "happy-new-year",
  "butterfly-bliss": "purple",
  "neon-galaxy": "cyberpunk-grid",
  "teddy-bear": "floating-cubes",
  "cloud-nine": "water",
  "kawaii-paradise": "purple",
  "cosmic-love": "purple-sky",
  "coquette-dream": "purple",
  "ocean-breeze": "water",
  "cherry-blossom": "red",
  "peach-paradise": "happy-new-year",
  "sage-garden": "aurora",
  "vanilla-cream": "floating-cubes",
  "christmas-magic": "xmas",
  "pure-gold": "happy-new-year",
  "glassy": "purple",
  "royal-purple": "purple",
  "royal-red": "red",
  "sky-blue": "water",
  "midnight": "purple-sky",
  "emerald": "aurora",
  "rose-blush": "red"
};

function normalizeThemeId(id) {
  if (THEMES[id]) return id;
  if (LEGACY_MAP[id]) return LEGACY_MAP[id];
  return DEFAULT_THEME;
}

export function getCurrentThemeId() {
  return normalizeThemeId(localStorage.getItem(THEME_KEY));
}

export function applyTheme(themeId, opts = {}) {
  const id = normalizeThemeId(themeId);
  const theme = THEMES[id];
  const root = document.documentElement;
  root.dataset.theme = id;
  root.dataset.decor = theme.decoration || "hearts";
  if (document.body) {
    document.body.dataset.theme = id;
    document.body.dataset.decor = theme.decoration || "hearts";
  }

  // Also set legacy-ish vars some pages may read
  root.style.setProperty("--theme-start", theme.start);
  root.style.setProperty("--theme-end", theme.end);

  // Requested global custom properties
  const bg = getComputedStyle(root).getPropertyValue("--background").trim() || theme.start;
  const card = getComputedStyle(root).getPropertyValue("--card-bg").trim() || getComputedStyle(root).getPropertyValue("--surface").trim();
  const accent = getComputedStyle(root).getPropertyValue("--primary").trim() || theme.end;
  const text = getComputedStyle(root).getPropertyValue("--text").trim();
  root.style.setProperty("--bg-color", bg);
  root.style.setProperty("--card-bg", card);
  root.style.setProperty("--card-bg-color", card);
  root.style.setProperty("--accent-color", accent);
  root.style.setProperty("--text-color", text);
  root.style.setProperty("--text-color-main", text);
  if (window.CPThemeCanvas && typeof window.CPThemeCanvas.setTheme === "function") {
    window.CPThemeCanvas.setTheme(id, theme.decoration || "hearts");
  }

  localStorage.setItem(THEME_KEY, id);

  if (opts.transition !== false && typeof window.cpThemeTransition === "function") {
    window.cpThemeTransition();
  }

  window.dispatchEvent(new CustomEvent("classen-theme-changed", {
    detail: { themeId: id, theme }
  }));

  return theme;
}

// Apply cached theme immediately (no transition on boot)
const cached = normalizeThemeId(localStorage.getItem(THEME_KEY));
applyTheme(cached, { transition: false });

let stopThemeSync = null;
let lastSyncedId = null;

export function startThemeSync() {
  if (stopThemeSync) return;
  stopThemeSync = onSnapshot(themeRef, (snapshot) => {
    const remote = snapshot.exists() ? normalizeThemeId(snapshot.data().themeId) : DEFAULT_THEME;
    if (remote === lastSyncedId) return;
    lastSyncedId = remote;
    const local = getCurrentThemeId();
    if (remote !== local) applyTheme(remote);
  }, (error) => {
    console.warn("Theme sync unavailable:", error?.message || error);
  });
}

export async function saveTheme(themeId) {
  const id = normalizeThemeId(themeId);
  applyTheme(id);
  lastSyncedId = id;
  try {
    await setDoc(themeRef, { themeId: id, updatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    console.warn("Theme saved locally; Firebase sync failed:", err?.message || err);
  }
}

startThemeSync();

/* =========================================
   3D TILT HOVER (cards/containers)
========================================= */
(function initTilt() {
  if (window.__cpTiltInit) return;
  window.__cpTiltInit = true;
  const reduce = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = () => window.matchMedia && window.matchMedia("(pointer: fine)").matches;
  const selector = [
    ".home-card",".love-counter",".love-note-card",".game-card",".featured-game",
    ".theme-option",".calendar-card",".event-card",".upcoming-card",".todo-card",".task-card",
    ".song-card",".gallery-card",".photo-card",".memory-card",".quiz-card",".question-card",
    ".settings-card",".profile-card",".app-icon-option",".modal-card",".cp-confirm-dialog",".cp-prompt-dialog",
    ".chat-message",".message-bubble",".panel",".card",
    ".game-panel",".daily-card",".player-card",".gallery-upload-card",".recent-item",".playlist-item",
    ".event-form-card",".todo-item",".counter-card",".settings-intro",".login-card"
  ].join(",");

  function bind(el) {
    if (!el || el.__cpTiltBound) return;
    el.__cpTiltBound = true;
    el.classList.add("cp-tilt-card");
    let rect = null;
    const onEnter = () => { if (reduce()) return; rect = el.getBoundingClientRect(); el.classList.add("cp-tilt-active"); };
    const onMove = (e) => {
      if (reduce() || !fine()) return;
      if (!rect) rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      const ry = (x - 0.5) * 8;
      const rx = (0.5 - y) * 8;
      el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`;
    };
    const onLeave = () => {
      rect = null;
      el.classList.remove("cp-tilt-active");
      el.style.transform = "";
    };
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
  }

  function scan(root=document) {
    root.querySelectorAll(selector).forEach(bind);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => scan());
  else scan();
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches?.(selector)) bind(n); scan(n); } });
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();

/* =========================================
   CONFIRMATION DIALOG
========================================= */
(function initConfirmDialog() {
  if (window.cpConfirm) return;
  function ensureDialog() {
    let overlay = document.getElementById("cpConfirmOverlay");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "cpConfirmOverlay";
    overlay.className = "cp-confirm-overlay";
    overlay.innerHTML = `
      <div class="cp-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="cpConfirmTitle">
        <div class="cp-confirm-icon" id="cpConfirmIcon">!</div>
        <h3 id="cpConfirmTitle">Please confirm</h3>
        <p id="cpConfirmMessage"></p>
        <div class="cp-confirm-actions">
          <button type="button" class="cp-confirm-btn cancel" id="cpConfirmCancel">Cancel</button>
          <button type="button" class="cp-confirm-btn confirm" id="cpConfirmOk">Confirm</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    return overlay;
  }
  window.cpConfirm = function cpConfirm(options = {}) {
    const opts = typeof options === "string" ? { message: options } : options;
    const { title="Please confirm", message="Are you sure?", confirmText="Confirm", cancelText="Cancel", danger=true, icon=danger?"🗑":"?" } = opts;
    const overlay = ensureDialog();
    overlay.querySelector("#cpConfirmTitle").textContent = title;
    overlay.querySelector("#cpConfirmMessage").textContent = message;
    const okBtn = overlay.querySelector("#cpConfirmOk");
    const cancelBtn = overlay.querySelector("#cpConfirmCancel");
    okBtn.textContent = confirmText; cancelBtn.textContent = cancelText;
    overlay.querySelector("#cpConfirmIcon").textContent = icon;
    okBtn.classList.toggle("primary", !danger);
    overlay.classList.add("show");
    return new Promise((resolve) => {
      const cleanup = (result) => { overlay.classList.remove("show"); okBtn.removeEventListener("click", onOk); cancelBtn.removeEventListener("click", onCancel); overlay.removeEventListener("click", onOverlay); document.removeEventListener("keydown", onKey); resolve(result); };
      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onOverlay = (e) => { if (e.target === overlay) cleanup(false); };
      const onKey = (e) => { if (e.key === "Escape") cleanup(false); if (e.key === "Enter") cleanup(true); };
      okBtn.addEventListener("click", onOk); cancelBtn.addEventListener("click", onCancel); overlay.addEventListener("click", onOverlay); document.addEventListener("keydown", onKey);
      okBtn.focus();
    });
  };
})();

/* =========================================
   PROMPT / EDIT DIALOG
========================================= */
(function initPromptDialog() {
  if (window.cpPrompt) return;
  function ensureDialog() {
    let overlay = document.getElementById("cpPromptOverlay");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "cpPromptOverlay";
    overlay.className = "cp-prompt-overlay";
    overlay.innerHTML = `
      <div class="cp-prompt-dialog" role="dialog" aria-modal="true" aria-labelledby="cpPromptTitle">
        <h3 id="cpPromptTitle">Edit</h3>
        <p id="cpPromptMessage" class="hidden"></p>
        <textarea id="cpPromptInput" class="cp-prompt-input" rows="3"></textarea>
        <div class="cp-prompt-actions">
          <button type="button" class="cp-prompt-btn cancel" id="cpPromptCancel">Cancel</button>
          <button type="button" class="cp-prompt-btn confirm" id="cpPromptOk">Save</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    return overlay;
  }
  window.cpPrompt = function cpPrompt(options = {}) {
    const opts = typeof options === "string" ? { message: options } : options;
    const { title="Edit", message="", value="", placeholder="", confirmText="Save", cancelText="Cancel", multiline=true } = opts;
    const overlay = ensureDialog();
    overlay.querySelector("#cpPromptTitle").textContent = title;
    const msgEl = overlay.querySelector("#cpPromptMessage");
    msgEl.textContent = message; msgEl.classList.toggle("hidden", !message);
    const input = overlay.querySelector("#cpPromptInput");
    input.value = value ?? ""; input.placeholder = placeholder || ""; input.rows = multiline ? 3 : 1;
    const okBtn = overlay.querySelector("#cpPromptOk");
    const cancelBtn = overlay.querySelector("#cpPromptCancel");
    okBtn.textContent = confirmText; cancelBtn.textContent = cancelText;
    overlay.classList.add("show");
    return new Promise((resolve) => {
      const cleanup = (result) => { overlay.classList.remove("show"); okBtn.removeEventListener("click", onOk); cancelBtn.removeEventListener("click", onCancel); overlay.removeEventListener("click", onOverlay); document.removeEventListener("keydown", onKey); resolve(result); };
      const onOk = () => cleanup(input.value);
      const onCancel = () => cleanup(null);
      const onOverlay = (e) => { if (e.target === overlay) cleanup(null); };
      const onKey = (e) => { if (e.key === "Escape") cleanup(null); if (e.key === "Enter" && (e.ctrlKey || e.metaKey || !multiline)) { e.preventDefault(); cleanup(input.value); } };
      okBtn.addEventListener("click", onOk); cancelBtn.addEventListener("click", onCancel); overlay.addEventListener("click", onOverlay); document.addEventListener("keydown", onKey);
      setTimeout(() => { input.focus(); const len = input.value.length; input.setSelectionRange(len, len); }, 30);
    });
  };
})();
