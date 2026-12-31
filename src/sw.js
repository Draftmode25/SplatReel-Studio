// Keep only the public app shell. Data files, statistics and user files bypass this worker.
const version = 'splatreel-shell-__VERSION__'
const files = [
  './',
  './manifest.webmanifest',
  './favicon.svg',
  './favicon.ico',
  './favicon.png',
  './charcoal-48.png',
  './charcoal-64.png',
  './charcoal-128.png',
  './charcoal-256.png',
  './charcoal-192.png',
  './charcoal-512.png',
  './charcoal-maskable-512.png',
  './charcoal-maskable-1024.png',
  './apple-touch-icon.png',
  './legal.html',
  './privacy.html',
  './licenses.txt',
]
const paths = new Set(files.map((f) => new URL(f, self.registration.scope).href))
self.addEventListener('install', (e) => e.waitUntil(caches.open(version).then((c) => c.addAll(files))))
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('splatreel-shell-') && key !== version) await caches.delete(key)
      await self.clients.claim()
    })()
  )
)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  const url = new URL(e.request.url)
  if (url.origin !== self.location.origin) return
  url.search = ''
  url.hash = ''
  if (url.pathname.endsWith('/index.html')) url.pathname = url.pathname.slice(0, -10)
  if (!paths.has(url.href)) return
  e.respondWith(
    fetch(e.request).catch(
      async () => (await (await caches.open(version)).match(url.href)) || Response.error()
    )
  )
})
