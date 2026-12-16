(function () {
  if (window.__cpThemeCanvasInit) return;
  window.__cpThemeCanvasInit = true;

  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = () => window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  const canvas = document.createElement("canvas");
  canvas.id = "theme-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const host = document.querySelector(".phone-screen") || document.body;
  const inPhone = host.classList && host.classList.contains("phone-screen");
  Object.assign(canvas.style, {
    position: inPhone ? "absolute" : "fixed",
    top: "0",
    left: "0",
    width: inPhone ? "100%" : "100vw",
    height: inPhone ? "100%" : "100vh",
    pointerEvents: "none",
    zIndex: inPhone ? "0" : "-1",
    display: "block"
  });
  host.prepend(canvas);

  function pin() {
    if (!inPhone) return;
    canvas.style.top = (host.scrollTop || 0) + "px";
    canvas.style.left = (host.scrollLeft || 0) + "px";
    canvas.style.width = host.clientWidth + "px";
    canvas.style.height = host.clientHeight + "px";
  }
  if (inPhone) {
    host.addEventListener("scroll", pin, { passive: true });
    window.addEventListener("resize", pin, { passive: true });
  }

  const ctx = canvas.getContext("2d", { alpha: true });
  let w = 0, h = 0, dpr = 1, raf = 0, running = false;
  let mode = "none";
  let particles = [];
  let stars = [];
  let shooters = [];
  let drops = [];
  let cubes = [];
  let last = 0;
  let shootTimer = 0;
  let t0 = performance.now();

  function resize() {
    const host = canvas.parentElement || document.body;
    const inPhone = host.classList && host.classList.contains("phone-screen");
    const rect = host.getBoundingClientRect ? host.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, Math.floor((inPhone ? host.clientWidth : rect.width) || window.innerWidth));
    h = Math.max(1, Math.floor((inPhone ? host.clientHeight : rect.height) || window.innerHeight));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (inPhone && typeof pin === "function") pin();
  }

  function rand(min, max) { return Math.random() * (max - min) + min; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function resetScene() {
    particles = []; stars = []; shooters = []; drops = []; cubes = [];
    shootTimer = rand(1200, 3200);
  }

  function makeSnow() {
    const count = coarse() ? 45 : 90;
    particles = Array.from({ length: count }, () => ({
      x: rand(0, w), y: rand(-h, h),
      r: rand(1.2, 4.8),
      vy: rand(18, 48),
      vx: rand(-10, 10),
      sway: rand(0, Math.PI * 2),
      swayAmp: rand(6, 26),
      layer: rand(0.35, 1),
      rot: rand(0, Math.PI * 2),
      rotV: rand(-0.5, 0.5)
    }));
  }

  function makeOrbs() {
    const count = coarse() ? 10 : 18;
    particles = Array.from({ length: count }, () => ({
      x: rand(0, w), y: rand(0, h),
      r: rand(30, 110),
      vy: rand(-18, -6),
      vx: rand(-8, 8),
      hue: pick([270, 285, 300, 255]),
      a: rand(0.08, 0.2)
    }));
  }

  function makeEmbers() {
    const count = coarse() ? 28 : 55;
    particles = Array.from({ length: count }, () => ({
      x: rand(0, w), y: rand(h * 0.2, h + 40),
      r: rand(1.2, 3.2),
      vy: rand(-55, -20),
      vx: rand(-12, 12),
      a: rand(0.25, 0.85),
      life: rand(0.4, 1)
    }));
  }

  function makeStars() {
    const count = coarse() ? 55 : 110;
    stars = Array.from({ length: count }, () => ({
      x: rand(0, w), y: rand(0, h * 0.8),
      r: rand(0.6, 1.8),
      tw: rand(0, Math.PI * 2),
      sp: rand(0.6, 1.8)
    }));
  }

  function makeRain() {
    const count = coarse() ? 70 : 140;
    drops = Array.from({ length: count }, () => ({
      x: rand(0, w), y: rand(-h, h),
      l: rand(10, 24), vy: rand(420, 760), vx: rand(-40, -10), a: rand(0.15, 0.35)
    }));
  }

  function makeCubes() {
    const count = coarse() ? 6 : 11;
    cubes = Array.from({ length: count }, () => ({
      x: rand(w * 0.1, w * 0.9), y: rand(h * 0.12, h * 0.88),
      s: rand(28, 72), rx: rand(0, Math.PI * 2), ry: rand(0, Math.PI * 2), rz: rand(0, Math.PI * 2),
      vrx: rand(-0.35, 0.35), vry: rand(-0.45, 0.45), vrz: rand(-0.25, 0.25),
      vy: rand(-10, 10), vx: rand(-8, 8), a: rand(0.10, 0.24)
    }));
  }

  function makeFireworks() {
    particles = [];
    stars = Array.from({ length: coarse() ? 40 : 80 }, () => ({
      x: rand(0, w), y: rand(0, h * 0.8), r: rand(0.6, 1.8), tw: rand(0, Math.PI * 2), sp: rand(0.4, 1.4)
    }));
  }

  function spawnFirework() {
    const x = rand(w * 0.15, w * 0.85);
    const y = rand(h * 0.12, h * 0.45);
    const colors = ["#ffd166", "#ff6fb1", "#7cf3ff", "#a7ff83", "#ffffff", "#ff9f43"];
    const color = pick(colors);
    const count = coarse() ? 28 : 48;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + rand(-0.05, 0.05);
      const sp = rand(35, 140);
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: rand(0.25, 0.55), r: rand(1.2, 2.2), color });
    }
  }

  function makeConfetti() {
    const count = coarse() ? 60 : 120;
    particles = Array.from({ length: count }, () => ({
      x: rand(0, w), y: rand(-h, h),
      w: rand(5, 10), h: rand(8, 16),
      vy: rand(30, 80), vx: rand(-20, 20),
      rot: rand(0, Math.PI * 2), vr: rand(-2.5, 2.5),
      color: pick(["#00e5ff","#ffd166","#b388ff","#ff6fb1","#7cf3a0","#ffffff"]),
      alpha: rand(0.55, 0.95)
    }));
  }

  function initForMode(next) {
    mode = next;
    resetScene();
    if (mode === "snow" || mode === "xmas-snow") makeSnow();
    else if (mode === "orbs") makeOrbs();
    else if (mode === "embers") makeEmbers();
    else if (mode === "stars") makeStars();
    else if (mode === "rain") makeRain();
    else if (mode === "cubes") makeCubes();
    else if (mode === "fireworks") makeFireworks();
    else if (mode === "confetti") makeConfetti();
  }

  const THEME_BASE = {
    "xmas": { bg: "#103d25", g1: "rgba(232,200,106,.16)", g2: "rgba(15,77,46,.0)" },
    "happy-new-year": { bg: "#0b1026", g1: "rgba(245,196,81,.14)", g2: "rgba(255,111,177,.08)" },
    "year-2027": { bg: "#12062a", g1: "rgba(0,229,255,.14)", g2: "rgba(123,63,242,.10)" },
    "purple": { bg: "#2a0f4a", g1: "rgba(179,136,255,.22)", g2: "rgba(90,40,150,.0)" },
    "red": { bg: "#16090b", g1: "rgba(255,66,85,.14)", g2: "rgba(0,0,0,0)" },
    "purple-sky": { bg: "#140a2a", g1: "rgba(167,139,250,.12)", g2: "rgba(30,10,70,.0)" },
    "water": { bg: "#06283d", g1: "rgba(120,220,255,.12)", g2: "rgba(0,0,0,0)" },
    "cyberpunk-grid": { bg: "#0a0014", g1: "rgba(255,43,214,.10)", g2: "rgba(0,245,255,.06)" },
    "floating-cubes": { bg: "#1b2432", g1: "rgba(148,163,184,.10)", g2: "rgba(0,0,0,0)" },
    "aurora": { bg: "#04221b", g1: "rgba(52,211,153,.10)", g2: "rgba(45,212,191,.05)" }
  };

  let currentThemeId = document.documentElement.dataset.theme || "";

  function clear() { ctx.clearRect(0, 0, w, h); }

  function paintBase() {
    const base = THEME_BASE[currentThemeId];
    if (!base) { clear(); return; }
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = base.bg;
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w * 0.5, h * 0.15, 20, w * 0.5, h * 0.2, Math.max(w, h) * 0.8);
    g.addColorStop(0, base.g1);
    g.addColorStop(1, base.g2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function drawSnow(dt) {
    paintBase();
    ctx.save();
    for (const p of particles) {
      p.sway += dt * 0.0012 * (0.6 + p.layer);
      p.x += (p.vx + Math.sin(p.sway) * p.swayAmp * 0.25) * dt * 0.001 * (0.6 + p.layer);
      p.y += p.vy * dt * 0.001 * (0.7 + p.layer * 0.8);
      p.rot += p.rotV * dt * 0.001;
      if (p.y > h + 10) { p.y = -10; p.x = rand(0, w); }
      if (p.x < -20) p.x = w + 20;
      if (p.x > w + 20) p.x = -20;
      const alpha = 0.35 + p.layer * 0.45;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      // 3D-ish layered flake: glow + core + spokes
      ctx.shadowColor = "rgba(255,255,255,0.75)";
      ctx.shadowBlur = 8 * p.layer;
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.9})`;
      ctx.lineWidth = Math.max(0.5, p.r * 0.18);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 1.8);
        ctx.lineTo(0, p.r * 1.8);
        ctx.stroke();
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.restore();
  }

  function drawOrbs(dt) {
    paintBase();
    for (const p of particles) {
      p.x += p.vx * dt * 0.001;
      p.y += p.vy * dt * 0.001;
      if (p.y + p.r < -20) { p.y = h + p.r + rand(0, 80); p.x = rand(0, w); }
      if (p.x < -p.r) p.x = w + p.r;
      if (p.x > w + p.r) p.x = -p.r;
      const g = ctx.createRadialGradient(p.x - p.r * 0.25, p.y - p.r * 0.25, p.r * 0.1, p.x, p.y, p.r);
      g.addColorStop(0, `hsla(${p.hue}, 90%, 80%, ${p.a + 0.12})`);
      g.addColorStop(0.45, `hsla(${p.hue}, 85%, 65%, ${p.a})`);
      g.addColorStop(1, `hsla(${p.hue}, 85%, 55%, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawEmbers(dt) {
    paintBase();
    for (const p of particles) {
      p.x += p.vx * dt * 0.001 + Math.sin((p.y + performance.now() * 0.03) * 0.02) * 6 * dt * 0.001;
      p.y += p.vy * dt * 0.001;
      p.life -= dt * 0.00018;
      if (p.y < -20 || p.life <= 0) {
        p.y = h + rand(10, 60); p.x = rand(0, w); p.life = rand(0.5, 1); p.vy = rand(-55, -20);
      }
      const a = Math.max(0, Math.min(1, p.life)) * p.a;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 5);
      g.addColorStop(0, `rgba(255,220,160,${a})`);
      g.addColorStop(0.35, `rgba(255,90,70,${a * 0.75})`);
      g.addColorStop(1, "rgba(255,50,50,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawStars(dt) {
    paintBase();
    for (const s of stars) {
      s.tw += dt * 0.001 * s.sp;
      const a = 0.35 + (Math.sin(s.tw) + 1) * 0.28;
      ctx.fillStyle = `rgba(235,225,255,${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    shootTimer -= dt;
    if (shootTimer <= 0 && shooters.length < 2) {
      shooters.push({ x: rand(w * 0.1, w * 0.9), y: rand(0, h * 0.35), vx: rand(280, 520), vy: rand(120, 220), life: 0, max: rand(500, 900) });
      shootTimer = rand(1800, 4200);
    }
    for (let i = shooters.length - 1; i >= 0; i--) {
      const sh = shooters[i];
      sh.life += dt;
      sh.x += sh.vx * dt * 0.001;
      sh.y += sh.vy * dt * 0.001;
      const p = sh.life / sh.max;
      const a = p < 0.2 ? p / 0.2 : (1 - p);
      ctx.strokeStyle = `rgba(220,210,255,${Math.max(0, a)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(sh.x - sh.vx * 0.06, sh.y - sh.vy * 0.06);
      ctx.stroke();
      if (sh.life >= sh.max || sh.x > w + 100 || sh.y > h + 100) shooters.splice(i, 1);
    }
  }

  function drawRain(dt) {
    paintBase();
    ctx.strokeStyle = "rgba(170,225,255,0.28)";
    ctx.lineWidth = 1.2;
    ctx.lineCap = "round";
    for (const d of drops) {
      d.x += d.vx * dt * 0.001;
      d.y += d.vy * dt * 0.001;
      if (d.y > h + 20) { d.y = rand(-120, -20); d.x = rand(0, w + 60); }
      if (d.x < -30) d.x = w + 30;
      ctx.globalAlpha = d.a;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + d.vx * 0.02, d.y + d.l);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // subtle mist near bottom
    const g = ctx.createLinearGradient(0, h * 0.65, 0, h);
    g.addColorStop(0, "rgba(120,200,255,0)");
    g.addColorStop(1, "rgba(120,200,255,0.08)");
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
  }

  function drawGrid(dt) {
    paintBase();
    const t = (performance.now() - t0) * 0.001;
    const horizon = h * 0.42;
    // glow sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "rgba(10,0,25,0)");
    sky.addColorStop(1, "rgba(255,43,214,0.08)");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);

    ctx.save();
    ctx.strokeStyle = "rgba(0,245,255,0.28)";
    ctx.lineWidth = 1;
    // vertical perspective lines
    const cx = w / 2;
    for (let i = -12; i <= 12; i++) {
      const x = cx + i * (w * 0.06);
      ctx.beginPath();
      ctx.moveTo(cx + i * 10, horizon);
      ctx.lineTo(x * 1.6 - cx * 0.6, h);
      ctx.stroke();
    }
    // horizontal moving lines
    const speed = 90;
    const offset = (t * speed) % 60;
    for (let y = horizon; y < h + 60; y += 1) {
      const p = (y - horizon) / Math.max(1, (h - horizon));
      const spaced = (y + offset * (0.4 + p * 1.6));
      // draw on a non-linear spacing
    }
    for (let i = 0; i < 22; i++) {
      const p = i / 22;
      const yy = horizon + Math.pow(p, 1.8) * (h - horizon) + ((t * 120) % (Math.pow(1/22,1.8) * (h - horizon) * 22));
      const y = horizon + ((Math.pow((i + ((t * 0.8) % 1)) / 22, 1.7)) * (h - horizon));
      if (y < horizon || y > h) continue;
      ctx.strokeStyle = `rgba(255,43,214,${0.08 + p * 0.25})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // horizon glow
    const glow = ctx.createLinearGradient(0, horizon - 10, 0, horizon + 40);
    glow.addColorStop(0, "rgba(0,245,255,0)");
    glow.addColorStop(0.5, "rgba(0,245,255,0.35)");
    glow.addColorStop(1, "rgba(255,43,214,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizon - 10, w, 60);
    ctx.restore();
  }

  function projectCube(cube) {
    const s = cube.s;
    const pts = [
      [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
      [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
    ].map(([x,y,z]) => {
      // rotate X
      let y1 = y * Math.cos(cube.rx) - z * Math.sin(cube.rx);
      let z1 = y * Math.sin(cube.rx) + z * Math.cos(cube.rx);
      // rotate Y
      let x2 = x * Math.cos(cube.ry) + z1 * Math.sin(cube.ry);
      let z2 = -x * Math.sin(cube.ry) + z1 * Math.cos(cube.ry);
      // rotate Z
      let x3 = x2 * Math.cos(cube.rz) - y1 * Math.sin(cube.rz);
      let y3 = x2 * Math.sin(cube.rz) + y1 * Math.cos(cube.rz);
      const depth = 3.2 + z2;
      const scale = 1.6 / depth;
      return { x: cube.x + x3 * s * scale, y: cube.y + y3 * s * scale, z: z2 };
    });
    return pts;
  }

  function drawCubes(dt) {
    paintBase();
    for (const c of cubes) {
      c.rx += c.vrx * dt * 0.001;
      c.ry += c.vry * dt * 0.001;
      c.rz += c.vrz * dt * 0.001;
      c.x += c.vx * dt * 0.001;
      c.y += c.vy * dt * 0.001;
      if (c.x < -80) c.x = w + 80;
      if (c.x > w + 80) c.x = -80;
      if (c.y < -80) c.y = h + 80;
      if (c.y > h + 80) c.y = -80;
      const pts = projectCube(c);
      const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
      ctx.strokeStyle = `rgba(148,163,184,${c.a})`;
      ctx.lineWidth = 1;
      for (const [a,b] of edges) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }
      // faces hint
      const faces = [[0,1,2,3],[4,5,6,7],[0,1,5,4],[2,3,7,6],[1,2,6,5],[0,3,7,4]];
      for (const f of faces) {
        const z = (pts[f[0]].z + pts[f[1]].z + pts[f[2]].z + pts[f[3]].z) / 4;
        const alpha = (0.03 + (z + 1) * 0.015) * (c.a * 2);
        ctx.fillStyle = `rgba(148,163,184,${Math.max(0, alpha)})`;
        ctx.beginPath();
        ctx.moveTo(pts[f[0]].x, pts[f[0]].y);
        for (let i = 1; i < f.length; i++) ctx.lineTo(pts[f[i]].x, pts[f[i]].y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawAurora(dt) {
    paintBase();
    const t = (performance.now() - t0) * 0.00035;
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 4; i++) {
      const baseY = h * (0.18 + i * 0.12);
      const amp = h * (0.06 + i * 0.015);
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 18) {
        const y = baseY
          + Math.sin(x * 0.008 + t * (1.2 + i * 0.2) + i) * amp
          + Math.sin(x * 0.02 - t * 0.8 + i * 1.7) * (amp * 0.35);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, baseY - amp, 0, h * 0.75);
      const colors = [
        ["rgba(52,211,153,0.00)", "rgba(52,211,153,0.18)", "rgba(45,212,191,0.00)"],
        ["rgba(45,212,191,0.00)", "rgba(45,212,191,0.15)", "rgba(16,185,129,0.00)"],
        ["rgba(110,231,183,0.00)", "rgba(110,231,183,0.12)", "rgba(52,211,153,0.00)"],
        ["rgba(94,234,212,0.00)", "rgba(94,234,212,0.10)", "rgba(16,185,129,0.00)"]
      ][i];
      grad.addColorStop(0, colors[0]);
      grad.addColorStop(0.5, colors[1]);
      grad.addColorStop(1, colors[2]);
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function drawFireworks(dt) {
    paintBase();
    // twinkling stars
    for (const s of stars) {
      s.tw += dt * 0.001 * s.sp;
      const a = 0.25 + (Math.sin(s.tw) + 1) * 0.22;
      ctx.fillStyle = `rgba(255,245,210,${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    shootTimer -= dt;
    if (shootTimer <= 0) {
      spawnFirework();
      if (Math.random() > 0.45) setTimeout(() => { if (mode === "fireworks") spawnFirework(); }, 220);
      shootTimer = rand(700, 1600);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt * 0.001;
      p.y += p.vy * dt * 0.001;
      p.vy += 55 * dt * 0.001;
      p.vx *= 0.985;
      p.life -= p.decay * dt * 0.001;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.max(0, p.life * 0.25);
      ctx.strokeStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // "2027" glow
    ctx.save();
    ctx.font = `700 ${Math.max(28, Math.min(72, w * 0.16))}px 'Playfair Display', serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 232, 170, 0.08)";
    ctx.fillText("2027", w / 2, h * 0.78);
    ctx.restore();
  }

  function drawConfetti(dt) {
    paintBase();
    for (const p of particles) {
      p.x += p.vx * dt * 0.001 + Math.sin((p.y + performance.now() * 0.02) * 0.01) * 10 * dt * 0.001;
      p.y += p.vy * dt * 0.001;
      p.rot += p.vr * dt * 0.001;
      if (p.y > h + 20) { p.y = -20; p.x = rand(0, w); }
      if (p.x < -20) p.x = w + 20;
      if (p.x > w + 20) p.x = -20;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // neon "2027"
    ctx.save();
    ctx.font = `800 ${Math.max(34, Math.min(84, w * 0.18))}px 'Playfair Display', serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,229,255,.55)";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "rgba(0,229,255,0.16)";
    ctx.fillText("2027", w / 2, h * 0.22);
    ctx.shadowColor = "rgba(255,209,102,.35)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "rgba(255,209,102,0.10)";
    ctx.fillText("2027", w / 2, h * 0.22);
    ctx.restore();
  }

  function frame(ts) {
    if (!running) return;
    const dt = Math.min(48, ts - last || 16);
    last = ts;
    if (mode === "snow" || mode === "xmas-snow") drawSnow(dt);
    else if (mode === "orbs") drawOrbs(dt);
    else if (mode === "embers") drawEmbers(dt);
    else if (mode === "stars") drawStars(dt);
    else if (mode === "rain") drawRain(dt);
    else if (mode === "grid") drawGrid(dt);
    else if (mode === "cubes") drawCubes(dt);
    else if (mode === "aurora") drawAurora(dt);
    else if (mode === "fireworks") drawFireworks(dt);
    else if (mode === "confetti") drawConfetti(dt);
    else paintBase();
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    clear();
  }

  // Water theme button ripples are handled in animations.js; canvas handles rain.

  function modeForTheme(themeId, decor) {
    if (themeId === "xmas") return "snow";
    if (themeId === "happy-new-year") return "fireworks";
    if (themeId === "year-2027") return "confetti";
    if (themeId === "purple") return "orbs";
    if (themeId === "red") return "embers";
    if (themeId === "purple-sky") return "stars";
    if (themeId === "water") return "rain";
    if (themeId === "cyberpunk-grid") return "grid";
    if (themeId === "floating-cubes") return "cubes";
    if (themeId === "aurora") return "aurora";
    return "none";
  }

  function setTheme(themeId, decor) {
    currentThemeId = themeId || "";
    const next = modeForTheme(themeId, decor);
    if (reduced()) { stop(); canvas.style.display = "none"; return; }
    canvas.style.display = "block";
    initForMode(next);
    if (next === "none") { stop(); clear(); return; }
    start();
  }

  window.CPThemeCanvas = { setTheme, canvas };
  window.addEventListener("classen-theme-changed", (e) => {
    const themeId = e?.detail?.themeId || document.documentElement.dataset.theme || "";
    const decor = e?.detail?.theme?.decoration || document.documentElement.dataset.decor || "hearts";
    setTheme(themeId, decor);
  });

  window.addEventListener("resize", () => { resize(); if (typeof pin === "function") pin(); if (mode !== "none") initForMode(mode); }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else if (mode !== "none" && !reduced()) start();
  });

  resize();
  // initial theme
  const initial = document.documentElement.dataset.theme || "lavender-dream";
  const decor = document.documentElement.dataset.decor || "hearts";
  currentThemeId = initial;
  setTheme(initial, decor);
})();
