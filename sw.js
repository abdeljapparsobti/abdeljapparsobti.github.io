/* Pixel Farm service worker (tools/site/sw.js, filled in by make_public_site.py). The whole game lives on the phone: it opens without the network.
   Every publish has a new V; only the files whose content changed are downloaded again (names carry a content hash). */
const V = '96feb6b8ad18', NAME = 'pf-' + V, FILES = ["f/p.b92354c7206f.bin", "f/p.91cc7fda3eb2.bin", "f/p.2d6db0d79563.bin", "f/p.5c22fe611bae.bin", "f/p.605ea7efdfed.bin", "f/p.549eebf753ad.bin", "f/p.251fc1f01290.bin", "f/p.33023c1856f1.bin", "f/p.384e8c890e5f.bin", "f/p.929f21f0f222.bin", "f/p.9c8ef0cf0fd1.bin", "f/p.b8a42259518a.bin", "f/p.03089dfccc38.bin", "f/p.46020c7fe5b0.bin", "f/p.0a363629f58e.bin", "f/p.ba7ea96d10ae.bin", "f/p.f30e00e5d3c0.bin", "f/p.743bdbac5e32.bin", "f/p.a9d331fe03d5.bin", "f/p.31406e103105.bin", "f/p.09c47f9752a7.bin", "f/p.bde345d93b7c.bin", "f/p.9babf6fcc2f0.bin", "f/p.7b8891c74801.bin", "f/p.cf6bac1314e5.bin", "f/g.cae71559bf03.js", "f/w.04947ec0b8b4.gz", "f/t.42144b97bd29.woff2", "f/t.17bb6d80eeea.woff2", "f/t.30ad65d8dff3.woff2"], HOME = self.registration.scope;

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
