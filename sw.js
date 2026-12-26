// Service worker: keeps the whole app on the device. vite.config.js fills in the two values below at build time.
const VERSION = 'd08b31e306b7'
/** Every file of this release, as [path, integrity hash]. */
const FILES = [["assets/engine-2793NFtH.js","sha256-IOoy3QLnSUYudgnaxlVshACIrEi0lb3ty0w0EoQUCv0="],["assets/engine-test-CDLsgR0Y.js","sha256-YaTIaNIRPJ39+YOx8XptLqJ01J/+IuMECJb26r0Qb18="],["assets/index-BdFjaoKn.js","sha256-u6QcNms40Oi0lyqJA8LgdAUZMqgFVeuUGfyEkVKc6mY="],["assets/index-C8eWqfij.css","sha256-g/nzPpESYTzVMR2ELfoOQtSzWla46H9HpNkzkXoJ5Hg="],["assets/instrument-sans-BbzFLZTg.woff2","sha256-LuF1mKmNilnk34FS0BW+yauOTVZyzAq0K++Aa1aOOXE="],["assets/source-code-pro-DKwZGtZT.woff2","sha256-NPr1CfpBMHMwk/NhAPdmcP99k9SIl0beEaYqD+jYIIQ="],["assets/wix-madefor-display-CYhkuhL2.woff2","sha256-iN4l5tnJwkgXX7+OedS+L4y/swinNsXlRiilZVfW4dQ="],["engine-test.html","sha256-y4Ls3lQSIEXfruNZJP+fo/lfFmOeDUdlEuDAtBpvuaI="],["engine/stockfish-19-lite-single.js","sha256-Lsuod1DcTb1HCFwZdWEJgPDO26h+urLkepH0O6XDQEw="],["engine/stockfish-19-lite-single.wasm","sha256-7k8RW9stMsrflsraEEoFtewlfXrW9XWCGQtJvHHwlt4="],["icon-192.png","sha256-W3kqkchnYDlTNlqJ5vLU7/5kvShJWQr9BtxtvNQ2CfU="],["icon-512.png","sha256-pOVNVeU8+tA2BMMlSE98ziAiGakywvlfqffIYvr6A9s="],["icon-maskable-512.png","sha256-EDbykOWv75LuFUywGjMiNulK18LyEZQMMRoXgCIr4kM="],["icon.svg","sha256-G/EaZGX+99wu5oUz2ke2ZKrtjQcJsRQL9p7+1ZfD7Fc="],["index.html","sha256-SNK+15sDN6cU6JxtCbYJd/LW2z4FBDCLdRnZTt8pPE0="],["manifest.webmanifest","sha256-Rxfr4Bu5tnN9RYcPRXCRb89J1gnqp2EjaurT8uRM0ws="]]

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
