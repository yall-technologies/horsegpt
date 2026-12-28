// HorseGPT service worker. Plain script, no libraries.
// 1. App shell: the signed-out home page, the offline page, built CSS/JS/fonts and the logos (kept for good).
// 2. Recent pages: the signed-in pages a member opens most away from signal (their horses, records, Today,
//    chats, riding, tools, travel, health and papers, and the barn's work screens but not its money or client lists).
//    Always fetched fresh when there is signal; the last good copy opens when there is none. Kept only for the member
//    signed in on this phone: cleared on sign-out and when a
//    different member signs in. Never /api/*, never other signed-in pages.
// 3. Alerts: shows a notice sent to this phone, also when HorseGPT is closed, and opens it when tapped.
// When a page can't load offline and has no saved copy, shows /offline.
const CACHE = "horsegpt-shell-v2";
const PAGES = "horsegpt-pages-v1";
const META = "horsegpt-meta-v1";
const SHELL = [
  "/", "/offline", "/manifest.webmanifest",
  "/logo-48.png", "/logo-96.png", "/logo-192.png", "/logo-512.png", "/logo-maskable-192.png", "/logo-maskable-512.png",
  "/apple-touch-icon.png", "/favicon-32.png",
];
const STATIC = /^\/(_next\/static\/|logo-[a-z0-9-]+\.png$|apple-touch-icon\.png$|favicon-32\.png$|manifest\.webmanifest$)/;
const KEEP = /^\/(horses|records|chat|today|ride|tools|travel|health|care|events|barn(?!\/(billing|clients|charges|requests|orders|reports|waivers|settings|tablet|join)(\/|$)))(\/|$)/;
const MAX_PAGES = 80;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const path of SHELL) {
      // credentials "omit": the home page is fetched signed out, so no signed-in HTML is stored here.
      const res = await fetch(new Request(path, { credentials: "omit", cache: "reload" })).catch(() => null);
      if (res && res.ok && !res.redirected) await cache.put(path, res);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (![CACHE, PAGES, META].includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

// A page we may keep: same site, one of the kept areas, a real page (HTML) or its React data (RSC).
function keepable(url, res) {
  if (!KEEP.test(url.pathname) || !res || !res.ok || res.redirected || res.type !== "basic") return false;
  const type = res.headers.get("content-type") || "";
  return type.includes("text/html") || type.includes("text/x-component");
}

async function remember(req, res) {
  const cache = await caches.open(PAGES);
  await cache.put(req, res);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_PAGES; i++) await cache.delete(keys[i]);
}

async function keepFiles(urls) {
  const cache = await caches.open(CACHE);
  for (const u of urls) {
    const url = new URL(u, self.location.origin);
    if (url.origin !== self.location.origin || !STATIC.test(url.pathname)) continue;
    if (await cache.match(url.href)) continue;
    const res = await fetch(url.href).catch(() => null);
    if (res && res.ok) await cache.put(url.href, res);
  }
}

async function clearPages() { await caches.delete(PAGES); }

// The next person on this phone must never get the last member's alerts.
async function stopAlerts() {
  const sub = await self.registration.pushManager?.getSubscription();
  if (sub) await sub.unsubscribe();
  for (const n of await self.registration.getNotifications()) n.close();
}

self.addEventListener("push", (event) => {
  const msg = event.data ? event.data.json() : {};
  // A phone requires something to show for every alert, so there is always a title.
  event.waitUntil(self.registration.showNotification(msg.title || "HorseGPT", {
    body: msg.body || "", tag: msg.id, icon: "/logo-192.png", badge: "/logo-96.png", data: { link: msg.link || "/notifications" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || "/notifications", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    // Never moves a page the member may be typing on: goes to one already showing this, or opens it.
    const open = await self.clients.matchAll({ type: "window" });
    const there = open.find((page) => page.url === url.href);
    if (there) { await there.focus(); return; }
    await self.clients.openWindow(url.href);
  })());
});

// Messages from the app, handled one at a time in the order they came.
let queue = Promise.resolve();
self.addEventListener("message", (event) => {
  const msg = event.data || {};
  const job = async () => {
    if (msg.type === "signed-out") {
      await clearPages();
      await stopAlerts();
      await (await caches.open(META)).delete("/__member");
    } else if (msg.type === "member" && typeof msg.id === "string") {
      const meta = await caches.open(META);
      const had = await meta.match("/__member");
      const prev = had ? await had.text() : null;
      if (prev !== msg.id) {
        if (prev !== null) { await clearPages(); await stopAlerts(); } // someone else signed in on this phone
        await meta.put("/__member", new Response(msg.id));
      }
    } else if (msg.type === "warm") {
      // The first visit ran before this worker: keep that page and the files it loaded.
      // A barn also asks for the screens people work from, so they open in a barn with no signal.
      for (const page of [msg.page, ...(Array.isArray(msg.pages) ? msg.pages.slice(0, 12) : [])]) {
        if (typeof page !== "string") continue;
        const url = new URL(page, self.location.origin);
        if (url.origin !== self.location.origin || !KEEP.test(url.pathname)) continue;
        const res = await fetch(url.href, { credentials: "same-origin" }).catch(() => null);
        if (!keepable(url, res)) continue;
        const words = await res.clone().text();
        await remember(new Request(url.href), res);
        await keepFiles([...new Set(words.match(/\/_next\/static\/[^"'\\ )]+/g) || [])]);
      }
      if (Array.isArray(msg.files)) await keepFiles(msg.files.slice(0, 200));
    }
  };
  queue = queue.then(job, job).catch(() => {});
  event.waitUntil(queue);
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // always the network

  const rsc = req.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if ((req.mode === "navigate" || rsc) && KEEP.test(url.pathname)) {
    // Network first; keep the good copy; with no signal, the last good copy of this page.
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (keepable(url, res)) {
          const copy = res.clone();
          event.waitUntil(remember(req, copy).catch(() => {}));
        }
        return res;
      } catch {
        const cache = await caches.open(PAGES);
        const hit = await cache.match(req, { ignoreVary: true });
        if (hit) return hit;
        if (rsc) return Response.error(); // the app then loads the whole page, which comes back here
        const same = await cache.matchAll(url.pathname, { ignoreVary: true, ignoreSearch: true });
        const page = same.find((r) => (r.headers.get("content-type") || "").includes("text/html"));
        return page || (await caches.match("/offline")) || Response.error();
      }
    })());
    return;
  }

  if (req.mode === "navigate") {
    // Other pages always come from the network and are never stored. Offline: the offline page.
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
