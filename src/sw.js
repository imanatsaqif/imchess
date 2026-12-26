// Service worker: keeps the whole app on the device. vite.config.js fills in the two values below at build time.
const VERSION = '__VERSION__'
/** Every file of this release, as [path, integrity hash]. */
const FILES = __FILES__

// Other projects share this web address, so only caches with this prefix are ours.
const PREFIX = 'imchess-'
const CACHE = PREFIX + VERSION
const SCOPE = self.registration.scope

self.addEventListener('install', (e) => {
  // The hashes refuse a mix of old and new files while a release is still spreading. The browser tries again later.
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map(([path, integrity]) => new Request(SCOPE + path, { cache: 'no-cache', integrity })))))
})

// A new version waits until the app is closed, or until the owner taps "Update now".
self.addEventListener('message', (e) => {
  if (e.data === 'activate') self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
    // Lets the very first visit work offline too, without a reload.
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (e) => {
  // Chess.com and the AI services are outside the scope, so they are never touched.
  if (e.request.method !== 'GET' || !e.request.url.startsWith(SCOPE)) return
  const url = e.request.url.split(/[?#]/)[0]
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    return (await cache.match(url === SCOPE ? SCOPE + 'index.html' : url)) ?? fetch(e.request)
  })())
})
