// BuildLead AI Production PWA Service Worker (v3)
// - Auto-activates immediately (skipWaiting + clients.claim) to evict stale caches.
// - Never interferes with redirects, /api/*, auth, or authenticated pages.
// - Only serves /offline when a navigation request genuinely fails while offline.
const CACHE_VERSION = "buildlead-ai-v3";
const OFFLINE_URL = "/offline";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-192-maskable.png",
  "/icons/icon-512-maskable.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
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

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Strictly NEVER intercept APIs, auth, OTP, or binary downloads
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/downloads/")
  ) {
    return;
  }

  // Navigation requests: network-first; follow redirects cleanly and only show /offline on real network failure
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => {
        // Retry once with standard fetch before falling back to /offline
        try {
          return await fetch(req.url, {
            credentials: "same-origin",
            cache: "no-store",
            redirect: "follow",
          });
        } catch {
          const cached = await caches.match(OFFLINE_URL);
          return (
            cached ||
            new Response(
              "<!doctype html><html><body style='background:#080B14;color:#F1F5F9;font-family:sans-serif;padding:2rem;text-align:center'><h1>BuildLead AI — Offline</h1><p>Please check your internet connection and reload.</p></body></html>",
              { headers: { "Content-Type": "text/html; charset=utf-8" } }
            )
          );
        }
      })
    );
    return;
  }

  // Safe public static assets: icons, Next.js hashed static bundles, fonts
  const isSafeStatic =
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/_next/static/") ||
    /\.(woff2?|ttf|otf|png|svg|ico)$/i.test(url.pathname);

  if (isSafeStatic) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((networkRes) => {
          if (networkRes.ok && networkRes.type === "basic") {
            const copy = networkRes.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        });
      })
    );
  }
});
