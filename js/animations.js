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
    hearts:     { chars: ["\u2764","\u2665","\u2661","\uD83D\uDC95"], cls: "cp-decor-heart" },
    sparkles:   { chars: ["\u2726","\u2727","\u22C6","\u2736","✨"], cls: "cp-decor-sparkle" },
    butterflies:{ chars: ["\uD83E\uDD8B","\u273F"], cls: "cp-decor-butterfly" },
    stars:      { chars: ["\u2605","\u2726","\u22C6","\u2727"], cls: "cp-decor-star" },
    bubbles:    { chars: ["\u25CB","\u25CC","\u25EF"], cls: "cp-decor-bubble" },
    clouds:     { chars: ["\u2601","\u2601"], cls: "cp-decor-cloud" },
    ribbons:    { chars: ["\uD83C\uDF80","\u2661","\u2726"], cls: "cp-decor-ribbon" },
    petals:     { chars: ["\uD83C\uDF38","\u2740","\u273F"], cls: "cp-decor-petal" },
    flowers:    { chars: ["\u273F","\u2740","\uD83C\uDF3C"], cls: "cp-decor-flower" },
    leaves:     { chars: ["\uD83C\uDF43","\u2767","\u273F"], cls: "cp-decor-leaf" },
    snow:       { chars: ["\u2744","\u2745","\u2746","\u2726","\u2022","\u2744","\u2745","\u2746"], cls: "cp-decor-snow" }
  };

  const XMAS_EXTRAS = ["\uD83C\uDF84","\uD83C\uDF81","\u2B50","\uD83D\uDD14","\uD83E\uDD8C","\uD83C\uDF85","\u2728"];

  function maxDecor() {
    if (currentType === "snow") return coarse() ? 10 : 18;
    return coarse() ? 6 : 10;
  }
  function decorInterval() {
    if (currentType === "snow") return coarse() ? 900 : 650;
    return coarse() ? 2800 : 2400;
  }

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

  function isChristmasTheme() {
    const t = document.documentElement.dataset.theme;
    return t === "christmas-magic" || t === "xmas" || currentType === "snow";
  }

  function ensureLights() {
    let lights = document.querySelector(".cp-xmas-lights");
    if (lights) return lights;
    const host = document.querySelector(".phone-screen") || document.body;
    lights = document.createElement("div");
    lights.className = "cp-xmas-lights";
    lights.setAttribute("aria-hidden", "true");
    const colors = ["#ff4d6d","#ffd166","#7CFF9B","#6EC6FF","#FF8FE1","#FFF06A","#F04DFF","#D86BFF"];

    const addBulb = (wrap, i, offset = 0) => {
      const b = document.createElement("span");
      b.className = "cp-xmas-bulb";
      b.style.setProperty("--bulb", colors[(i + offset) % colors.length]);
      b.style.animationDelay = (((i + offset) * 0.13) % 1.8).toFixed(2) + "s";
      wrap.appendChild(b);
    };

    const isSmall = window.matchMedia && window.matchMedia("(max-width: 599px)").matches;
    const count = isSmall ? 10 : 13;

    const middle = document.createElement("div");
    middle.className = "cp-xmas-lights-middle";
    for (let i = 0; i < count; i++) addBulb(middle, i, 0);
    lights.appendChild(middle);

    host.appendChild(lights);

    // Rebuild on breakpoint changes so the middle string fits.
    if (!window.__cpXmasLightsResizeBound) {
      window.__cpXmasLightsResizeBound = true;
      let t = null;
      window.addEventListener("resize", () => {
        clearTimeout(t);
        t = setTimeout(() => {
          const existing = document.querySelector(".cp-xmas-lights");
          if (!existing || !isChristmasTheme()) return;
          const wasOff = existing.classList.contains("is-off");
          existing.remove();
          const rebuilt = ensureLights();
          rebuilt.classList.toggle("is-off", wasOff);
        }, 180);
      });
    }
    return lights;
  }

  function ensureXmasBanner() {
    const homeHeader = document.querySelector(".home-header .welcome-area");
    if (!homeHeader) return null;
    let banner = document.getElementById("xmasBanner");
    if (banner) return banner;
    banner = document.createElement("div");
    banner.id = "xmasBanner";
    banner.className = "xmas-banner";
    banner.innerHTML = `
      <div class="xmas-banner-top">
        <span class="xmas-banner-title">🎄 Christmas Magic</span>
        <button type="button" class="xmas-lights-toggle" id="xmasLightsToggle" aria-pressed="true">Lights on</button>
      </div>
      <p class="xmas-banner-msg" id="xmasBannerMsg">Merry Christmas, my love.</p>
      <div class="xmas-banner-meta">
        <span id="xmasCountdown" class="xmas-countdown">Counting down...</span>
      </div>
    `;
    const dateWrap = homeHeader.querySelector(".today-date-wrap");
    if (dateWrap) dateWrap.insertAdjacentElement("afterend", banner);
    else homeHeader.appendChild(banner);

    banner.querySelector("#xmasLightsToggle")?.addEventListener("click", () => {
      const lights = ensureLights();
      lights.classList.toggle("is-off");
      const off = lights.classList.contains("is-off");
      const btn = banner.querySelector("#xmasLightsToggle");
      btn.textContent = off ? "Lights off" : "Lights on";
      btn.setAttribute("aria-pressed", String(!off));
    });
    return banner;
  }

  function xmasMessageForDate(now) {
    const m = now.getMonth() + 1;
    const d = now.getDate();
    if (m === 12 && d === 25) return "Merry Christmas, my love. Today is all about us.";
    if (m === 12 && d === 24) return "Christmas Eve magic... cozy hugs loading.";
    if (m === 12) return "Cozy season, warm hearts, and us.";
    if (m === 1 && d <= 7) return "New year, same us, more love.";
    return "A little Christmas magic, just for us.";
  }

  function updateXmasBanner() {
    const banner = document.getElementById("xmasBanner");
    if (!banner) return;
    const now = new Date();
    const msg = banner.querySelector("#xmasBannerMsg");
    const count = banner.querySelector("#xmasCountdown");
    if (msg) msg.textContent = xmasMessageForDate(now);
    if (count) {
      const year = now.getFullYear();
      let target = new Date(year, 11, 25);
      const today = new Date(year, now.getMonth(), now.getDate());
      if (today > target) target = new Date(year + 1, 11, 25);
      const diff = Math.round((target - today) / 86400000);
      if (diff === 0) count.textContent = "It\'s Christmas Day! 🎁";
      else if (diff === 1) count.textContent = "1 day until Christmas";
      else count.textContent = diff + " days until Christmas";
    }
  }

  function ensureCubeScene() {
    let scene = document.querySelector(".cp-cube-scene");
    if (scene) return scene;
    scene = document.createElement("div");
    scene.className = "cp-cube-scene";
    scene.setAttribute("aria-hidden", "true");
    const cubes = [
      { left: "8%", top: "12%", size: 72, dur: 18, delay: 0, dx: 30, dy: 45 },
      { left: "72%", top: "10%", size: 54, dur: 16, delay: -4, dx: -24, dy: 40 },
      { left: "18%", top: "62%", size: 46, dur: 14, delay: -8, dx: 22, dy: -35 },
      { left: "78%", top: "58%", size: 86, dur: 22, delay: -6, dx: -35, dy: -50 },
      { left: "48%", top: "28%", size: 38, dur: 13, delay: -2, dx: 18, dy: 30 },
      { left: "58%", top: "74%", size: 60, dur: 19, delay: -10, dx: -20, dy: -38 }
    ];
    cubes.forEach((c) => {
      const cube = document.createElement("div");
      cube.className = "cp-cube";
      cube.style.left = c.left;
      cube.style.top = c.top;
      cube.style.width = c.size + "px";
      cube.style.height = c.size + "px";
      cube.style.animationDuration = c.dur + "s";
      cube.style.animationDelay = c.delay + "s";
      cube.style.setProperty("--cube-dx", c.dx + "px");
      cube.style.setProperty("--cube-dy", c.dy + "px");
      const half = c.size / 2;
      const transforms = [
        `translateZ(${half}px)`,
        `rotateY(180deg) translateZ(${half}px)`,
        `rotateY(90deg) translateZ(${half}px)`,
        `rotateY(-90deg) translateZ(${half}px)`,
        `rotateX(90deg) translateZ(${half}px)`,
        `rotateX(-90deg) translateZ(${half}px)`
      ];
      transforms.forEach((t) => {
        const face = document.createElement("span");
        face.className = "cp-cube-face";
        face.style.transform = t;
        cube.appendChild(face);
      });
      scene.appendChild(cube);
    });
    (document.querySelector(".phone-screen") || document.body).appendChild(scene);
    return scene;
  }

  function pinCubeScene() {
    const scene = document.querySelector(".cp-cube-scene");
    const host = document.querySelector(".phone-screen");
    if (!scene || !host || scene.parentElement !== host) return;
    scene.style.top = (host.scrollTop || 0) + "px";
    scene.style.left = (host.scrollLeft || 0) + "px";
    scene.style.width = host.clientWidth + "px";
    scene.style.height = host.clientHeight + "px";
  }

  function ensureNewYearBanner() {
    const homeHeader = document.querySelector(".home-header .welcome-area");
    if (!homeHeader) return null;
    let banner = document.getElementById("newYearBanner");
    if (banner) return banner;
    banner = document.createElement("div");
    banner.id = "newYearBanner";
    banner.className = "xmas-banner newyear-banner";
    banner.innerHTML = `
      <div class="xmas-banner-top">
        <span class="xmas-banner-title" id="newYearTitle">🎆 Happy New Year</span>
      </div>
      <p class="xmas-banner-msg" id="newYearMsg">New year, same us, more love.</p>
      <div class="xmas-banner-meta">
        <span id="newYearCountdown" class="xmas-countdown">Counting down...</span>
      </div>
    `;
    const dateWrap = homeHeader.querySelector(".today-date-wrap");
    if (dateWrap) dateWrap.insertAdjacentElement("afterend", banner);
    else homeHeader.appendChild(banner);
    return banner;
  }

  function updateNewYearBanner() {
    const banner = document.getElementById("newYearBanner");
    if (!banner) return;
    const theme = document.documentElement.dataset.theme;
    const now = new Date();
    const title = banner.querySelector("#newYearTitle");
    const msg = banner.querySelector("#newYearMsg");
    const count = banner.querySelector("#newYearCountdown");
    const year = now.getFullYear();
    const is2027 = theme === "year-2027";
    const target = new Date(is2027 ? 2027 : year + 1, 0, 1);
    const today = new Date(year, now.getMonth(), now.getDate());
    const diff = Math.round((target - today) / 86400000);
    if (title) title.textContent = is2027 ? "✨ Welcome 2027" : "🎆 Happy New Year";
    if (msg) msg.textContent = is2027 ? "2027: new dreams, same love, bigger smiles." : "New year, same us, more love.";
    if (count) {
      if (diff === 0) count.textContent = is2027 ? "It\'s 2027!" : "Happy New Year!";
      else if (diff === 1) count.textContent = "1 day to go";
      else if (diff < 0) count.textContent = is2027 ? "2027 is here!" : "Happy New Year!";
      else count.textContent = diff + " days to go";
    }
  }

  function syncChristmasUI() {
    const theme = document.documentElement.dataset.theme;
    const on = isChristmasTheme();
    document.body.classList.toggle("xmas-mode", on);
    const lights = document.querySelector(".cp-xmas-lights");
    if (on) {
      ensureLights().classList.remove("hidden");
      ensureXmasBanner();
      updateXmasBanner();
    } else {
      lights?.classList.add("hidden");
      document.getElementById("xmasBanner")?.classList.add("hidden");
    }

    const cubeScene = document.querySelector(".cp-cube-scene");
    const cubesOn = theme === "floating-cubes";
    if (cubesOn) {
      const cs = ensureCubeScene();
      cs.style.display = "block";
      const host = document.querySelector(".phone-screen");
      if (host && cs.parentElement !== host) host.prepend(cs);
      pinCubeScene();
      if (host && !host.__cpCubePinBound) {
        host.__cpCubePinBound = true;
        host.addEventListener("scroll", pinCubeScene, { passive: true });
        window.addEventListener("resize", pinCubeScene, { passive: true });
      }
    } else if (cubeScene) cubeScene.style.display = "none";

    const ny = document.getElementById("newYearBanner");
    const nyOn = theme === "happy-new-year" || theme === "year-2027";
    if (nyOn) { ensureNewYearBanner(); updateNewYearBanner(); document.getElementById("newYearBanner")?.classList.remove("hidden"); }
    else if (ny) ny.classList.add("hidden");
  }

  function spawnDecor() {
    if (reduced() || document.hidden || saveData()) return;
    const layer = ensureLayer();
    if (layer.childElementCount > maxDecor()) return;
    const type = currentType || document.documentElement.dataset.decor || "hearts";
    const cfg = DECOR[type] || DECOR.hearts;
    const el = document.createElement("span");
    const snow = type === "snow";
    const extra = snow && Math.random() < 0.18;
    el.className = `cp-decor ${extra ? "cp-decor-xmas" : cfg.cls}`;
    el.textContent = extra
      ? XMAS_EXTRAS[Math.floor(Math.random() * XMAS_EXTRAS.length)]
      : cfg.chars[Math.floor(Math.random() * cfg.chars.length)];
    const size = extra ? (14 + Math.random() * 10) : (snow ? (8 + Math.random() * 14) : (10 + Math.random() * 12));
    const left = Math.random() * 100;
    const dur = extra ? (10 + Math.random() * 6) : (snow ? (8 + Math.random() * 8) : (9 + Math.random() * 7));
    const drift = (Math.random() - 0.5) * (snow ? 70 : 44);
    const opacity = extra ? (0.55 + Math.random() * 0.25) : (snow ? (0.35 + Math.random() * 0.45) : (0.22 + Math.random() * 0.28));
    el.style.cssText = `left:${left}%;font-size:${size}px;--drift:${drift}px;animation-duration:${dur}s;opacity:${opacity}`;
    layer.appendChild(el);
    el.addEventListener("animationend", () => el.remove(), { once: true });
  }

  function startDecor(type) {
    currentType = type || "hearts";
    clearDecor();
    syncChristmasUI();
    const themeId = document.documentElement.dataset.theme || "";
    const canvasThemes = new Set(["xmas","happy-new-year","year-2027","purple","red","purple-sky","water","cyberpunk-grid","floating-cubes","aurora"]);
    if (canvasThemes.has(themeId)) return;
    if (reduced() || saveData()) return;
    const initial = currentType === "snow" ? (coarse() ? 6 : 10) : (coarse() ? 2 : 4);
    for (let i = 0; i < initial; i++) setTimeout(spawnDecor, i * (currentType === "snow" ? 220 : 700));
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

    // Water (Rain) theme ripple effect
    if (document.documentElement.dataset.theme === "water") {
      const wr = document.createElement("span");
      wr.className = "cp-water-ripple";
      wr.style.left = e.clientX + "px";
      wr.style.top = e.clientY + "px";
      document.body.appendChild(wr);
      wr.addEventListener("animationend", () => wr.remove(), { once: true });
    }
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
    const themeId = e?.detail?.themeId || document.documentElement.dataset.theme || "";
    const canvasThemes = new Set(["xmas","happy-new-year","year-2027","purple","red","purple-sky","water","cyberpunk-grid","floating-cubes","aurora"]);
    syncChristmasUI();
    if (canvasThemes.has(themeId)) {
      clearDecor();
      currentType = type;
      return;
    }
    startDecor(type);
  }
  window.addEventListener("classen-theme-changed", onTheme);

  // Keep Christmas countdown/message fresh when date changes.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && isChristmasTheme()) updateXmasBanner();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (decorTimer) { clearInterval(decorTimer); decorTimer = null; } }
    else startDecor(currentType);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { syncChristmasUI(); startDecor(document.documentElement.dataset.decor || "hearts"); });
  else { syncChristmasUI(); startDecor(document.documentElement.dataset.decor || "hearts"); }

  setInterval(() => { if (isChristmasTheme()) updateXmasBanner(); }, 60000);
})();
