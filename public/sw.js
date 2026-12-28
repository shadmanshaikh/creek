// Always the network first, so a new release shows at once. Offline, the copy kept by src/offline.ts answers.
self.addEventListener("fetch", e => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  e.respondWith(fetch(request).catch(async () =>
    (await caches.match(request.mode === "navigate" ? "/" : request, { ignoreVary: true })) ?? Response.error()));
});
