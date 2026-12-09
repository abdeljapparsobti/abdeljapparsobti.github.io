/* Pixel Farm service worker (tools/site/sw.js, filled in by make_public_site.py). The whole game lives on the phone: it opens without the network.
   Every publish has a new V; only the files whose content changed are downloaded again (names carry a content hash). */
const V = '4f6aa273040d', NAME = 'pf-' + V, FILES = ["f/p.91cc7fda3eb2.bin", "f/p.ed3874c773ad.bin", "f/p.f9283e7f58e4.bin", "f/p.93974a23ebee.bin", "f/p.6ccf470c4cae.bin", "f/p.929f21f0f222.bin", "f/p.1446906943cd.bin", "f/p.f4efe3499c58.bin", "f/p.a4d5baa37276.bin", "f/p.ba7ea96d10ae.bin", "f/p.f9efa670afb2.bin", "f/p.c5d5e0a69da8.bin", "f/g.48f9f9c09fdc.js", "f/w.657c3ff01740.gz", "f/t.42144b97bd29.woff2", "f/t.17bb6d80eeea.woff2", "f/t.30ad65d8dff3.woff2"], HOME = self.registration.scope;

async function install() {
  const c = await caches.open(NAME);
  await Promise.all(FILES.map(async (f) => {
    const u = new URL(f, HOME).href;
    const old = await caches.match(u);                      // same name = same content: keep the copy we have
    if (old) { await c.put(u, old); return; }
    const r = await fetch(u);
    if (!r.ok) throw new Error(f + ' ' + r.status);
    await c.put(u, r);
  }));
  const r = await fetch(HOME, { cache: 'reload' }), html = await r.text();
  if (!r.ok || !html.includes("'" + V + "'")) throw new Error('the page is not version ' + V + ' yet');   // try again later
  await c.put(HOME, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  await self.skipWaiting();
}
self.addEventListener('install', (e) => {
  e.waitUntil(install());
  // Chrome 123+: the browser answers from the cache by itself, without even starting this worker
  try {
    if (e.addRoutes) e.waitUntil(e.addRoutes([
      { condition: { urlPattern: new URLPattern({ pathname: new URL(HOME).pathname, search: '' }), requestMode: 'navigate' }, source: { cacheName: NAME } },
      { condition: { urlPattern: new URLPattern({ pathname: new URL('f/', HOME).pathname + '*' }) }, source: { cacheName: NAME } }
    ]).catch(() => {}));
  } catch (err) { /* older browser: the fetch handler below does it */ }
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('pf-') && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  const home = r.mode === 'navigate' && u.pathname === new URL(HOME).pathname;
  if (!home && !u.pathname.startsWith(new URL('f/', HOME).pathname)) return;
  e.respondWith(caches.open(NAME).then((c) => c.match(home ? HOME : r)).then((x) => x || fetch(r)));
});
