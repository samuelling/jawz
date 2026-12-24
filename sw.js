// Keeps the last tank you opened, so that it opens again without a connection. While there is one, everything comes fresh from the site.
const C = 'jawz';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data?.keep) e.waitUntil(keep(e.data.keep)); });
// the page says what it has loaded. A file that is no longer among them is let go
async function keep(list) { const c = await caches.open(C), want = new Set(list); for (const u of list) if (!await c.match(u)) try { await c.add(u); } catch { /* next time */ } for (const r of await c.keys()) if (!want.has(r.url)) await c.delete(r); }
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope) || u.pathname.includes('/v06/')) return;
  u.hash = ''; if (r.mode === 'navigate') u.search = '';
  e.respondWith((async () => { const c = await caches.open(C); try { const a = await fetch(r); if (a.ok) e.waitUntil(c.put(u.href, a.clone())); return a; } catch (x) { const b = await c.match(u.href, { ignoreSearch: r.mode === 'navigate' }); if (b) return b; throw x; } })());
});
