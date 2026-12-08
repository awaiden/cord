const CACHE_VERSION = "__CORD_BUILD_VERSION__";
const SHELL_CACHE = `cord-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `cord-assets-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  "/",
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => {
      return cache.addAll(PRECACHE_URLS);
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("cord-") && key !== SHELL_CACHE && key !== ASSET_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

async function handleNavigate(request, url) {
  try {
    const response = await fetch(request);
    const contentType = response.headers.get("content-type") || "";
    if (response.ok && contentType.includes("text/html")) {
      const shellCache = await caches.open(SHELL_CACHE);
      const targetKey = url.pathname === "/offline.html" ? "/offline.html" : "/";
      await shellCache.put(targetKey, response.clone());
    }
    return response;
  } catch {
    const shellCache = await caches.open(SHELL_CACHE);
    if (url.pathname === "/offline.html") {
      const offline = await shellCache.match("/offline.html");
      if (offline) return offline;
    }
    const cachedShell = await shellCache.match("/");
    if (cachedShell) return cachedShell;
    const offlineFallback = await shellCache.match("/offline.html");
    if (offlineFallback) return offlineFallback;
    return Response.error();
  }
}

async function handleHashedAsset(request) {
  const assetCache = await caches.open(ASSET_CACHE);
  const cached = await assetCache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    await assetCache.put(request, response.clone());
  }
  return response;
}

async function handleStaleWhileRevalidate(request) {
  const shellCache = await caches.open(SHELL_CACHE);
  const cached = await shellCache.match(request);
  const networkPromise = fetch(request)
    .then(async (response) => {
      if (response.ok && response.type === "basic") {
        await shellCache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) return cached;
  const networkResponse = await networkPromise;
  return networkResponse || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname === "/gateway" || url.pathname.startsWith("/gateway/")) return;
  if (url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigate(request, url));
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(handleHashedAsset(request));
    return;
  }

  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(handleStaleWhileRevalidate(request));
  }
});
