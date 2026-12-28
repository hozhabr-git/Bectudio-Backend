const CACHE_VERSION = "bextudio-pwa-v2";
const APP_SHELL = ["/manifest.webmanifest", "/pwa-icon/192", "/pwa-icon/512", "/pwa-icon/180"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("bextudio-pwa-") && key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", () => {
  // Keep authenticated workspace requests network-only so private or stale
  // application data is never written to the PWA cache.
});
