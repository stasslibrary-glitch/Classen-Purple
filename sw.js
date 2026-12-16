/* Classen Purple service worker */
const CACHE_NAME = "classen-purple-v24";
const APP_SHELL = [
  "./",
  "./index.html",
  "./home.html",
  "./chat.html",
  "./gallery.html",
  "./calendar.html",
  "./todo.html",
  "./song.html",
  "./settings.html",
  "./our-future.html",
  "./manifest.webmanifest",
  "./manifest-mum.webmanifest",
  "./css/global.css",
  "./css/themes.css",
  "./css/animations.css",
  "./css/phone.css",
  "./css/auth.css",
  "./css/chat.css",
  "./css/home.css",
  "./css/gallery.css",
  "./css/settings.css",
  "./css/calendar.css",
  "./css/todo.css",
  "./css/song.css",
  "./css/our-future.css",
  "./js/firebase.js",
  "./js/theme.js",
  "./js/animations.js",
  "./css/theme-effects.css",
  "./js/theme-canvas.js",
  "./js/app-icon.js",
  "./js/auth.js",
  "./js/auth-guard.js",
  "./js/login.js",
  "./js/home.js",
  "./js/chat.js",
  "./js/presence.js",
  "./js/settings-icon.js",
  "./js/settings.js",
  "./js/gallery.js",
  "./js/calendar.js",
  "./js/todo.js",
  "./js/song.js",
  "./js/phone-shell.js",
  "./js/our-future.js",
  "./js/pwa.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/mum.png",
  "./icons/mum-192.png",
  "./icons/mum-512.png",
  "./icons/mum-maskable-512.png",
  "./icons/mum-apple-touch.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  const isApi = url.origin.includes("googleapis.com")
    || url.origin.includes("gstatic.com")
    || url.origin.includes("firebase")
    || url.origin.includes("cloudinary.com")
    || url.origin.includes("firebasestorage");
  if (isApi) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return res;
      }).catch(async () => (await caches.match(req)) || (await caches.match("./home.html")) || (await caches.match("./index.html")))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    // Network-first for manifests, icon script, and Our Future module so updates propagate.
    const isIconControl = url.pathname.endsWith("/js/app-icon.js") || url.pathname.endsWith(".webmanifest") || url.pathname.endsWith("/js/our-future.js") || url.pathname.endsWith("/css/our-future.css") || url.pathname.endsWith("/our-future.html");
    if (isIconControl) {
      event.respondWith(
        fetch(req).then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {}); }
          return res;
        }).catch(() => caches.match(req))
      );
      return;
    }
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
  }
});







