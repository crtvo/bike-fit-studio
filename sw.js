// Bump the version on EVERY deploy: assets are served cache-first, so browsers keep old files until it changes.
const CACHE_PREFIX = 'bikefit-cad-studio-';
const CACHE_NAME = CACHE_PREFIX + 'v18';
const ASSETS = ['./', './index.html', './transfer.html', './manifest.json', './frames-db.json'];
const FRAMES_URL = new URL('./frames-db.json', self.location).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network first, so a frame added to the file shows up without a new cache version.
async function freshFrames(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    await cache.put(request, response.clone());
    return response;
  } catch (e) {
    return (await cache.match(request)) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Gemini, the Cloudflare Workers and web fonts go straight to the network.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.url === FRAMES_URL) {
    event.respondWith(freshFrames(request));
    return;
  }
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
