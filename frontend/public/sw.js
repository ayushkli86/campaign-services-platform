/* Root-scoped service worker for Campaign Services Web Push. */

function safeNotificationPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin !== self.location.origin) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "You have a new update." };
  }

  const title = typeof payload.title === "string" ? payload.title.slice(0, 120) : "Campaign Services";
  const body = typeof payload.body === "string" ? payload.body.slice(0, 240) : "You have a new update.";
  const target = safeNotificationPath(payload.url);
  const notificationId = typeof payload.id === "number" || typeof payload.id === "string"
    ? String(payload.id).slice(0, 80)
    : String(Date.now());

  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/brand-mark.svg",
    badge: "/brand-mark.svg",
    // A stable per-job tag collapses duplicate delivery attempts without
    // replacing unrelated notifications for the same user.
    tag: `campaign-services-${notificationId}`,
    renotify: false,
    data: { url: target },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(safeNotificationPath(event.notification.data?.url), self.location.origin);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        if ("navigate" in client) await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
