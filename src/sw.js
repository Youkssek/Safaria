/* Service worker de Safaria. __FILES__ et __VERSION__ sont remplis à la construction (voir vite.config.ts). */
const FILES = __FILES__
const APP = 'app-' + __VERSION__
const MAP = 'map-v1'
const MAP_MAX = 4000

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(APP)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      // La version précédente est gardée : une page encore ouverte peut en avoir besoin
      const old = (await caches.keys()).filter((k) => k.startsWith('app-') && k !== APP).sort()
      await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)))
      await self.clients.claim()
    })(),
  )
})

/** Réseau d'abord, mais pas plus de `ms` si une copie existe (réseau très lent). */
async function networkFirst(load, copy, ms) {
  const net = load()
  net.catch(() => {})
  const slow = new Promise((r) => setTimeout(r, ms, 'slow'))
  const first = await Promise.race([net.catch(() => 'down'), slow])
  if (first instanceof Response && first.ok) return first
  return (await copy()) ?? net
}

const tileKey = (url) => url.replace(/(\/planet\/)[^/]+\//, '$1') // l'adresse des tuiles change chaque semaine

let writes = 0
async function remember(key, res) {
  const c = await caches.open(MAP)
  await c.put(key, res)
  if (++writes % 200) return
  const keys = (await c.keys()).filter((r) => r.url.includes('/planet/'))
  for (const k of keys.slice(0, Math.max(0, keys.length - MAP_MAX))) await c.delete(k)
}

async function mapFile(e, url) {
  const key = tileKey(url)
  const copy = () => caches.open(MAP).then((c) => c.match(key, { ignoreVary: true }))
  const load = async () => {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit' })
    if (r.ok) e.waitUntil(remember(key, r.clone()).catch(() => {}))
    return r
  }
  // Le style et l'index des tuiles peuvent changer ; tuiles, polices, icônes et drapeaux non
  if (/\/styles\/|\/planet$/.test(url)) return networkFirst(load, copy, 3000)
  return (await copy()) ?? load()
}

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.hostname === 'tiles.openfreemap.org' || url.hostname === 'flagcdn.com') return e.respondWith(mapFile(e, request.url))
  if (url.origin !== location.origin) return
  if (request.mode === 'navigate') {
    const copy = () => caches.open(APP).then((c) => c.match('./', { ignoreVary: true }))
    return e.respondWith(networkFirst(() => fetch(request.url, { cache: 'no-cache' }), copy, 3000))
  }
  e.respondWith(caches.match(request, { ignoreVary: true }).then((r) => r ?? fetch(request)))
})
