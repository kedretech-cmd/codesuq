/* CodeMen service worker — Web Push only.
   Shows phone notifications (pop-up + sound + vibration) for orders,
   approvals and verification decisions, even when codemen.cv is
   closed. Deliberately NO fetch caching: app.js/styles.css must
   never be served stale. Served with Cache-Control: no-cache
   (vercel.json) so updates to this file land immediately. */

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (err) { data = {}; }
  const title = data.title || "CodeMen";
  const options = {
    body: data.body || "You have a new notification on CodeMen.",
    icon: "/icon.svg",
    badge: "/icon.svg",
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
