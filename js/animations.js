/* =========================================
   CLASSEN PURPLE — ANIMATIONS CONTROLLER
   Decorations, ripples, confetti, observer.
   Lightweight, pauses when hidden.
========================================= */
(function () {
  if (window.__cpAnimationsInit) return;
  window.__cpAnimationsInit = true;

  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = () => { try { return navigator.connection?.saveData; } catch { return false; } };
  const coarse = () => window.matchMedia("(pointer: coarse)").matches;
  let decorLayer = null;
  let decorTimer = null;
  let currentType = null;

  const DECOR = {
    hearts:     { chars: ["❤","♥","♡","💕"], cls: "cp-decor-heart" },
    sparkles:   { chars: ["✦","✧","⋆","✶","✨"], cls: "cp-decor-sparkle" },
    butterflies:{ chars: ["🦋","✿"], cls: "cp-decor-butterfly" },
    stars:      { chars: ["★","✦","⋆","✧"], cls: "cp-decor-star" },
    bubbles:    { chars: ["○","◌","◯"], cls: "cp-decor-bubble" },
    clouds:     { chars: ["☁","☁"], cls: "cp-decor-cloud" },
    ribbons:    { chars: ["🎀","♡","✦"], cls: "cp-decor-ribbon" },
    petals:     { chars: ["🌸","❀","✿"], cls: "cp-decor-petal" },
    flowers:    { chars: ["✿","❀","🌼"], cls: "cp-decor-flower" },
    leaves:     { chars: ["🍃","❧","✿"], cls: "cp-decor-leaf" }
  };

  function maxDecor() { return coarse() ? 6 : 10; }
  function decorInterval() { return coarse() ? 2800 : 2400; }

  function ensureLayer() {
    if (decorLayer && decorLayer.isConnected) return decorLayer;
    const host = document.querySelector(".phone-screen") || document.body;
    decorLayer = document.createElement("div");
    decorLayer.className = "cp-decor-layer";
    decorLayer.setAttribute("aria-hidden", "true");
    host.prepend(decorLayer);
    return decorLayer;
  }

  function clearDecor() {
    if (decorTimer) { clearInterval(decorTimer); decorTimer = null; }
    if (decorLayer) decorLayer.innerHTML = "";
  }

  function spawnDecor() {
    if (reduced() || document.hidden || saveData()) return;
    const layer = ensureLayer();
    if (layer.childElementCount > maxDecor()) return;
    const type = currentType || document.documentElement.dataset.decor || "hearts";
    const cfg = DECOR[type] || DECOR.hearts;
    const el = document.createElement("span");
    el.className = `cp-decor ${cfg.cls}`;
    el.textContent = cfg.chars[Math.floor(Math.random() * cfg.chars.length)];
    const size = 10 + Math.random() * 12;
    const left = Math.random() * 100;
    const dur = 9 + Math.random() * 7;
    const drift = (Math.random() - 0.5) * 44;
    el.style.cssText = `left:${left}%;font-size:${size}px;--drift:${drift}px;animation-duration:${dur}s;opacity:${0.22 + Math.random() * 0.28}`;
    layer.appendChild(el);
    el.addEventListener("animationend", () => el.remove(), { once: true });
  }

  function startDecor(type) {
    currentType = type || "hearts";
    clearDecor();
    if (reduced() || saveData()) return;
    const initial = coarse() ? 2 : 4;
    for (let i = 0; i < initial; i++) setTimeout(spawnDecor, i * 700);
    decorTimer = setInterval(spawnDecor, decorInterval());
  }

  // Ripple on click (lightweight)
  document.addEventListener("click", (e) => {
    if (reduced()) return;
    const btn = e.target.closest("button, .btn, .game-btn, .nav-link, .bottom-link");
    if (!btn || btn.disabled) return;
    const rect = btn.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const r = document.createElement("span");
    r.className = "cp-ripple";
    const size = Math.max(rect.width, rect.height);
    r.style.width = r.style.height = size + "px";
    r.style.left = (e.clientX - rect.left - size / 2) + "px";
    r.style.top = (e.clientY - rect.top - size / 2) + "px";
    if (getComputedStyle(btn).position === "static") btn.style.position = "relative";
    btn.style.overflow = "hidden";
    btn.appendChild(r);
    r.addEventListener("animationend", () => r.remove(), { once: true });
  }, { passive: true });

  // Confetti (small burst)
  window.cpConfetti = function (count = 28) {
    if (reduced() || saveData()) return;
    const colors = ["var(--primary)", "var(--accent)", "var(--primary-light)", "#FFD700", "#FF8FB1", "#FFFFFF"];
    const n = Math.min(count, coarse() ? 18 : 36);
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span");
      p.className = "cp-confetti-piece";
      const size = 6 + Math.random() * 7;
      p.style.left = (Math.random() * 100) + "vw";
      p.style.width = size + "px";
      p.style.height = (size * 0.6) + "px";
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (2 + Math.random() * 1.4) + "s";
      p.style.animationDelay = (Math.random() * 0.25) + "s";
      document.body.appendChild(p);
      p.addEventListener("animationend", () => p.remove(), { once: true });
    }
  };

  // Theme transition flash
  window.cpThemeTransition = function () {
    if (reduced()) return;
    let el = document.querySelector(".cp-theme-transition");
    if (!el) { el = document.createElement("div"); el.className = "cp-theme-transition"; document.body.appendChild(el); }
    el.classList.add("active");
    setTimeout(() => el.classList.remove("active"), 280);
  };

  // Cute burst helper (used by home)
  window.cpBurstHearts = function (x, y) {
    if (reduced()) return;
    const hearts = ["❤","💜","💗","✨"];
    for (let i = 0; i < 8; i++) {
      const s = document.createElement("span");
      s.className = "cp-burst-heart";
      s.textContent = hearts[i % hearts.length];
      const dx = (Math.random() - 0.5) * 90;
      const dy = -30 - Math.random() * 70;
      s.style.left = x + "px";
      s.style.top = y + "px";
      s.style.setProperty("--dx", dx + "px");
      s.style.setProperty("--dy", dy + "px");
      document.body.appendChild(s);
      s.addEventListener("animationend", () => s.remove(), { once: true });
    }
  };

  function onTheme(e) {
    const type = e?.detail?.theme?.decoration || document.documentElement.dataset.decor || "hearts";
    startDecor(type);
  }
  window.addEventListener("classen-theme-changed", onTheme);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (decorTimer) { clearInterval(decorTimer); decorTimer = null; } }
    else startDecor(currentType);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => startDecor(document.documentElement.dataset.decor || "hearts"));
  else startDecor(document.documentElement.dataset.decor || "hearts");
})();
