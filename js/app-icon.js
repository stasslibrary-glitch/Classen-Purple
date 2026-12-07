(function () {
  const KEY = "classenPurpleAppIcon";
  const ICONS = {
    purple: {
      id: "purple",
      name: "Purple heart",
      manifest: "manifest.webmanifest",
      icon192: "icons/icon-192.png",
      icon512: "icons/icon-512.png",
      apple: "icons/apple-touch-icon.png",
      favicon: "icons/icon-192.png"
    },
    mum: {
      id: "mum",
      name: "Mum",
      manifest: "manifest-mum.webmanifest",
      icon192: "icons/mum-192.png",
      icon512: "icons/mum-512.png",
      apple: "icons/mum-apple-touch.png",
      favicon: "icons/mum-192.png"
    }
  };

  function normalize(id) { return ICONS[id] ? id : "purple"; }
  function current() {
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get("icon");
    if (fromUrl && ICONS[fromUrl]) {
      localStorage.setItem(KEY, fromUrl);
      return fromUrl;
    }
    return normalize(localStorage.getItem(KEY));
  }

  function removeLinks(selector) {
    document.head.querySelectorAll(selector).forEach((el) => el.remove());
  }

  function addLink(attrs) {
    const el = document.createElement("link");
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
    return el;
  }

  function apply(id, opts = {}) {
    const key = normalize(id);
    const cfg = ICONS[key];
    localStorage.setItem(KEY, key);
    document.documentElement.dataset.appIcon = key;

    // Manifest (single)
    removeLinks('link[rel="manifest"]');
    addLink({ rel: "manifest", href: cfg.manifest, id: "appManifestLink" });

    // Favicons: remove all icon variants, then add the selected one.
    removeLinks('link[rel="icon"]');
    removeLinks('link[rel="shortcut icon"]');
    addLink({ rel: "icon", href: cfg.favicon, type: "image/png" });
    addLink({ rel: "shortcut icon", href: cfg.favicon, type: "image/png" });

    // Apple touch icon (single)
    removeLinks('link[rel="apple-touch-icon"]');
    addLink({ rel: "apple-touch-icon", href: cfg.apple });

    // Single theme-color meta.
    const themes = Array.from(document.head.querySelectorAll('meta[name="theme-color"]'));
    let theme = themes[0];
    if (!theme) { theme = document.createElement("meta"); theme.name = "theme-color"; document.head.appendChild(theme); }
    theme.content = "#5A2D8A";
    themes.slice(1).forEach((el) => el.remove());

    window.__cpAppIcon = { id: key, ...cfg };
    if (opts.emit !== false) {
      window.dispatchEvent(new CustomEvent("classen-app-icon-changed", { detail: { id: key, config: cfg } }));
    }
    return cfg;
  }

  window.CP_APP_ICONS = ICONS;
  window.getCurrentAppIcon = () => normalize(localStorage.getItem(KEY));
  window.applyAppIcon = (id, opts) => apply(id, opts);
  window.setAppIcon = (id) => apply(id, { emit: true });

  apply(current(), { emit: false });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => apply(current(), { emit: true }), { once: true });
  } else {
    apply(current(), { emit: true });
  }
  // Re-apply after load in case static tags were parsed after the script.
  window.addEventListener("load", () => apply(current(), { emit: false }), { once: true });
})();
