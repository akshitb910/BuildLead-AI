// BuildLead AI Production PWA Service Worker (v2)
// - Precaches only safe public shell assets (/offline + brand icons).
// - Caches immutable Next.js static bundles & fonts safely.
// - NEVER caches /api/*, auth/OTP endpoints, or authenticated HTML pages.
// - Serves /offline gracefully when navigation fails offline.
const CACHE_VERSION = "buildlead-ai-v2";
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

  // Strictly NEVER cache APIs, auth, OTP, or downloads
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/downloads/")
  ) {
    return;
  }

  // Navigation requests: always network-first, fall back to /offline if unreachable
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(OFFLINE_URL);
        return (
          cached ||
          new Response(
            "<!doctype html><html><body style='background:#050811;color:#fff;font-family:sans-serif;padding:2rem;text-align:center'><h1>BuildLead AI — Offline</h1><p>Please check your internet connection and reload.</p></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } }
          )
        );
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
