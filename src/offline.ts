/** Keeps a copy of the page and the files it loaded, for playing without a connection. Files of older releases are dropped. */
export async function keepOffline() {
  await navigator.serviceWorker.register("/sw.js");
  const files = performance.getEntriesByType("resource").map(e => new URL(e.name))
    .filter(u => u.origin === location.origin && u.pathname.startsWith("/_build/")).map(u => u.pathname);
  const keep = new Set(["/", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", ...files]), cache = await caches.open("creek-harbour");
  await cache.addAll([...keep]);
  for (const old of await cache.keys()) if (!keep.has(new URL(old.url).pathname)) await cache.delete(old);
}
