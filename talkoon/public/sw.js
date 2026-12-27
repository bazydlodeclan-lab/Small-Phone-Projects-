// Keeps Talkoon working offline. Pages come from the network first; everything else is saved once and reused.
const CACHE = 'talkoon-1'
const mine = u => new URL(u).origin === self.location.origin
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('message', e => { if (Array.isArray(e.data)) e.waitUntil(caches.open(CACHE).then(c => Promise.all(e.data.filter(mine).map(async u => { if (!(await c.match(u, { ignoreVary: true }))) await c.add(u).catch(() => {}) })))) })
async function keep(req, res) {
  if (!res.ok || res.status === 206) return
  const c = await caches.open(CACHE), u = new URL(req.url)
  // A newer version of a course or voice file replaces the older one.
  if (u.search) for (const k of await c.keys(req, { ignoreSearch: true, ignoreVary: true })) if (k.url !== req.url) await c.delete(k)
  await c.put(req, res)
}
self.addEventListener('fetch', e => {
  const r = e.request
  if (r.method !== 'GET' || !mine(r.url)) return
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { e.waitUntil(keep(new Request(r.url.split('?')[0]), res.clone())); return res }).catch(async () => (await caches.match(r, { ignoreSearch: true, ignoreVary: true })) ?? Response.error()))
    return
  }
  e.respondWith(caches.match(r, { ignoreVary: true }).then(hit => hit ?? fetch(r).then(res => { e.waitUntil(keep(r, res.clone())); return res })))
})
