/* Pro Max service worker: admin new-order / delivery notifications and customer order updates. No offline caching. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "طلب جديد", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "طلب جديد";
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: data.body || "",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: data.tag || undefined,
        dir: "rtl",
        lang: "ar",
        vibrate: [120, 60, 120],
        data: { url: data.url || "/admin" },
      }),
      self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(() => {}) : null,
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/admin", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      // reuse an open window of the same part of the site (admin, order tracking or the store)
      const part = (p) => (p.startsWith("/track") ? "/track" : p.startsWith("/admin") ? "/admin" : "/");
      const area = part(url.pathname);
      for (const c of list) {
        if (part(new URL(c.url).pathname) === area && "focus" in c) {
          c.navigate(url.href);
          return c.focus();
        }
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
