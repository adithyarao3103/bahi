// Keeps the app usable offline, and receives statements shared from other Android apps.
const C = 'ledger-app-10', FILES = ['./', 'index.html', 'app.css', 'app.js', 'core.js', 'look.js', 'manifest.webmanifest', 'icons/ba-192.png', 'icons/ba-512.png', 'icons/book-192.png', 'icons/book-512.png', 'icons/cloth-192.png', 'icons/cloth-512.png', 'icons/coins-192.png', 'icons/coins-512.png', 'icons/ring-192.png', 'icons/ring-512.png', 'icons/rupee-192.png', 'icons/rupee-512.png', 'manifest-book.webmanifest', 'manifest-cloth.webmanifest', 'manifest-coins.webmanifest', 'manifest-ring.webmanifest', 'manifest-rupee.webmanifest', 'fonts/anek-ext.woff2', 'fonts/anek.woff2', 'fonts/bricolage-ext.woff2', 'fonts/bricolage.woff2', 'fonts/fraunces-ext.woff2', 'fonts/fraunces.woff2', 'fonts/geist-ext.woff2', 'fonts/geist.woff2', 'fonts/inter-ext.woff2', 'fonts/inter.woff2', 'fonts/jetbrains.woff2', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'vendor/xlsx.full.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ledger-app-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) return e.respondWith((async () => {
    const f = (await e.request.formData()).get('file');
    if (f) await (await caches.open('ledger-shared')).put('file', new Response(f, { headers: { 'x-name': encodeURIComponent(f.name) } }));
    return Response.redirect('./?statement', 303);
  })());
  if (e.request.method !== 'GET') return;
  const bare = u.origin + u.pathname;
  e.respondWith(fetch(bare, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(bare, k))); } return r; }).catch(async () => (await caches.match(bare)) || Response.error()));
});
