// HorseGPT service worker. Plain script, no libraries.
// Caches only the app shell: the signed-out home page, the offline page, built CSS/JS/fonts and the logos.
// Never caches /api/* or the HTML of signed-in pages. When a page can't load offline, shows /offline.
const CACHE = "horsegpt-shell-v1";
const SHELL = [
  "/", "/offline", "/manifest.webmanifest",
  "/logo-48.png", "/logo-96.png", "/logo-192.png", "/logo-512.png", "/apple-touch-icon.png", "/favicon-32.png",
];
const STATIC = /^\/(_next\/static\/|logo-[0-9]+\.png$|apple-touch-icon\.png$|favicon-32\.png$|manifest\.webmanifest$)/;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const path of SHELL) {
      // credentials "omit": the home page is fetched signed out, so no signed-in HTML is ever stored.
      const res = await fetch(new Request(path, { credentials: "omit", cache: "reload" })).catch(() => null);
      if (res && res.ok && !res.redirected) await cache.put(path, res);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // always the network

  if (req.mode === "navigate") {
    // Pages always come from the network and are never stored. Offline: the offline page.
    event.respondWith(fetch(req).catch(async () => (await caches.match("/offline")) || Response.error()));
    return;
  }

  if (STATIC.test(url.pathname)) {
    // Built files have unique names, so the first copy stays good.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === "basic") await cache.put(req, res.clone());
      return res;
    })());
  }
});
