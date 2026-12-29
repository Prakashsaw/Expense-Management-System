/* eslint-disable no-restricted-globals */
/**
 * ExpensePro Security-First Service Worker (PWA)
 *
 * Security Guarantees:
 * - Strictly NEVER caches `/api/*`, auth endpoints, Authorization-bearing requests,
 *   or cross-origin API calls so sensitive financial data never persists in CacheStorage.
 * - Only caches same-origin static UI shell assets and serves an instant,
 *   guaranteed inline offline fallback page (immune to SPA `-s` fallback & `.html` redirects).
 */

const CACHE_VERSION = "expensepro-shell-v5";
const PRECACHE_URLS = [
  "/manifest.json",
  "/logo192.png",
  "/logo512.png",
  "/apple-touch-icon.png",
  "/favicon-32x32.png",
  "/favicon.ico",
];

const INLINE_OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#0F2557" />
    <title>Offline — ExpensePro</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: linear-gradient(135deg, #0b1936 0%, #0f2557 55%, #0c354c 100%);
        color: #f8fafc;
      }
      .card {
        max-width: 420px;
        width: 100%;
        padding: 32px 26px;
        border-radius: 18px;
        background: rgba(17, 21, 28, 0.92);
        border: 1px solid rgba(96, 165, 250, 0.28);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
        text-align: center;
      }
      img {
        width: 68px;
        height: 68px;
        border-radius: 16px;
        margin-bottom: 16px;
        box-shadow: 0 8px 20px rgba(15, 37, 87, 0.5);
      }
      h1 { margin: 0 0 8px; font-size: 1.4rem; font-weight: 800; color: #f8fafc; }
      p { margin: 0 0 22px; font-size: 0.92rem; line-height: 1.55; color: #cbd5e1; }
      button {
        height: 44px;
        padding: 0 26px;
        border-radius: 10px;
        border: none;
        background: linear-gradient(135deg, #2563eb 0%, #059669 100%);
        color: #ffffff;
        font-size: 0.92rem;
        font-weight: 700;
        cursor: pointer;
      }
      button:hover { filter: brightness(1.08); }
    </style>
  </head>
  <body>
    <main class="card">
      <img src="/logo192.png" alt="ExpensePro logo" />
      <h1>You&rsquo;re Offline</h1>
      <p>
        ExpensePro needs an internet connection to sync your latest transactions,
        budgets, and group balances securely. Please reconnect and try again.
      </p>
      <button type="button" onclick="window.location.reload()">Try Again</button>
    </main>
  </body>
</html>`;

const makeOfflineResponse = () =>
  new Response(INLINE_OFFLINE_HTML, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((staleKey) => caches.delete(staleKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

const isCacheableStaticAsset = (url) => {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  return /\.(?:js|css|png|jpg|jpeg|svg|webp|ico|woff2?|json)$/i.test(url.pathname);
};

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Never intercept non-GET requests or requests carrying auth headers
  if (request.method !== "GET") return;
  if (request.headers.has("authorization")) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly bypass cross-origin and all API endpoints
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  // HTML page navigations: Network-first with cache:"no-store" so deployments take effect
  // immediately and offline reloads instantly show the branded ExpensePro offline card.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(() => makeOfflineResponse())
    );
    return;
  }

  // Same-origin static assets: Stale-while-revalidate
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === "basic" && !response.redirected) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkPromise;
      })
    );
  }
});

// ============================================================
// Web Push Notification Handlers (W3C VAPID — Zero Firebase)
// ============================================================
const sanitizeTargetPath = (rawUrl) => {
  if (typeof rawUrl !== "string") return "/user";
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/user";
  return trimmed;
};

self.addEventListener("push", (event) => {
  let payload = {
    title: "ExpensePro Alert",
    body: "You have a new update in ExpensePro.",
    url: "/user",
    tag: "expensepro-alert",
    icon: "/logo192.png",
    badge: "/favicon-32x32.png",
    requireInteraction: false,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        title: String(parsed.title || payload.title).slice(0, 100),
        body: String(parsed.body || payload.body).slice(0, 260),
        url: sanitizeTargetPath(parsed.url),
        tag: String(parsed.tag || payload.tag).slice(0, 80),
        icon: parsed.icon || "/logo192.png",
        badge: parsed.badge || "/favicon-32x32.png",
        requireInteraction: Boolean(parsed.requireInteraction),
      };
    } catch {
      payload.body = String(event.data.text() || payload.body).slice(0, 260);
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      renotify: true,
      vibrate: [120, 60, 120],
      requireInteraction: payload.requireInteraction,
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath = sanitizeTargetPath(event.notification?.data?.url);
  const fullTargetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            return client.focus().then(() => {
              if ("navigate" in client) {
                return client.navigate(fullTargetUrl).catch(() => {});
              }
              return undefined;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(fullTargetUrl);
        }
        return undefined;
      })
  );
});
