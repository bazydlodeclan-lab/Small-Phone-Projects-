// Keeps the game's files on the phone, so it opens fast and the missions you have played work without internet.
// Change the number with every new version: old files are then thrown away
const BOX = 'shooter-36';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('shooter-') && k !== BOX).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// the page tells us what it loaded before we were awake
self.addEventListener('message', e => e.waitUntil(self.clients.claim().then(() => caches.open(BOX)).then(box => Promise.all(e.data.map(u => u.split(/[?#]/)[0]).filter(u => u.startsWith(self.registration.scope)).map(async u => await box.match(u) || box.add(new Request(u, { cache: 'no-cache' })).catch(() => {}))))));
self.addEventListener('fetch', e => {
  const q = e.request, url = new URL(q.url); if (q.method !== 'GET' || url.origin !== location.origin) return;
  const code = q.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(url.pathname) && !/vendor/.test(url.pathname); // code: always the newest when there is internet
  e.respondWith(caches.open(BOX).then(async box => {
    const kept = await box.match(q, { ignoreSearch: true }); if (kept && !code) return kept;
    try { const r = await fetch(q, { cache: 'no-cache' }); if (r.status === 200) box.put(url.origin + url.pathname, r.clone()); return r.status >= 500 && kept ? kept : r; } catch (err) { if (kept) return kept; throw err; }
  }));
});
