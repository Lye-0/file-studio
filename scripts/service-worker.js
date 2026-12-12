// Generated with the current build's hashed chunks. Never cache user files.
const prefix = "file-studio-";
const version = prefix + "__BUILD__";
const assets = ["__ASSETS__"];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll(
          assets.map((path) => new Request(path, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(prefix) && key !== version)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    request.headers.has("RSC")
  )
    return;
  if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(version);
        const tab = url.searchParams.get("tab");
        return (
          (await cache.match("/?tab=" + tab)) ||
          (await cache.match("/")) ||
          Response.error()
        );
      }),
    );
  } else if (assets.includes(url.pathname) && url.pathname !== "/") {
    event.respondWith(
      caches.open(version).then(async (cache) => {
        const cached = await cache.match(url.pathname);
        if (!cached) return fetch(request);
        // Turbopack reads the worker bootstrap parameters from location.href.
        // A cached response URL would replace the original query string.
        if (request.destination === "worker" || url.searchParams.has("params"))
          return new Response(cached.body, { headers: cached.headers });
        return cached;
      }),
    );
  }
});
