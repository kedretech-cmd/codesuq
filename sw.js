/* CodeMen service worker — installable PWA + Web Push.
   - Push: phone notifications (pop-up + sound + vibration) for
     orders, approvals and verification decisions, even when
     codemen.cv is closed.
   - Offline: app shell precached; navigations network-first with
     cache fallback; JS/CSS network-first (cache fallback offline)
     so code updates — e.g. price-rate changes in app.js — apply
     on the very next load, never one load late; other static
     assets stale-while-revalidate. Asset tags carry ?v=25
     cache-bust queries. skipWaiting + clients.claim + the page's
     controllerchange reload guard finish the update.
   - NEVER cached: /api/* (except /api/icon), auth, non-GET.
   Served with Cache-Control: no-cache (vercel.json) so updates to
   this file land immediately. Bump CACHE_VERSION on shell changes. */

const CACHE_VERSION = "codemen-v25";
const SHELL_CACHE = CACHE_VERSION + "-shell";
const RUNTIME_CACHE = CACHE_VERSION + "-runtime";
const APP_SHELL = ["/", "/index.html", "/market.html", "/sell.html",
  "/orders.html", "/profile.html", "/help.html", "/seller.html",
  "/community.html", "/messages.html", "/explore.html",
  "/notifications.html",
  "/styles.css?v=25", "/lang.js?v=25", "/phase3.js?v=25",
  "/app.js?v=25", "/manifest.json", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {}) /* precache is best-effort; push still works */
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; /* never cache POST/auth/mutations */
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* fonts/Google: browser handles */
  if (url.pathname.startsWith("/api/") && url.pathname !== "/api/icon") return; /* API/auth: network only */

  /* Navigations: network-first, fall back to cached shell offline. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(url.pathname, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(url.pathname)
          .then((hit) => hit || caches.match(url.pathname + ".html"))
          .then((hit) => hit || caches.match("/index.html"))
          .then((hit) => hit || caches.match("/")))
    );
    return;
  }

  /* JS/CSS: network-first so deploys apply immediately; cached
     copy (query-insensitive, so ?v= bumps still hit) only offline. */
  if (/\.(?:js|css)$/.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  /* Other static assets + icons: stale-while-revalidate. */
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (err) { data = {}; }
  const title = data.title || "CodeMen";
  const options = {
    body: data.body || "You have a new notification on CodeMen.",
    icon: "/api/icon?s=192",
    badge: "/api/icon?s=192",
    vibrate: [200, 100, 200],
    silent: false, /* make a sound — owner's explicit direction */
    tag: data.tag || "codemen",
    renotify: true,
    data: { url: data.url || "/" }
  };
  event.waitUntil(
    self.registration.showNotification(title, options).then(() =>
      /* If CodeMen is open, refresh the bell + top toast right away
         instead of waiting for the 30s poll. */
      self.clients.matchAll({ type: "window", includeUncontrolled: true })
        .then((clients) => clients.forEach((c) => c.postMessage({ type: "codemen-push" })))
        .catch(() => {})
    )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if (new URL(client.url).origin === self.location.origin && "focus" in client) {
            if ("navigate" in client) client.navigate(url).catch(() => {});
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      })
  );
});
