// Service worker: notifiche push, azioni rapide dalle notifiche, cache dell'interfaccia.
const CACHE = 'mfadhd-v4';
const SHELL = [
  '/', '/css/app.css', '/manifest.webmanifest', '/icons/icon-192.png',
  '/js/app.js', '/js/api.js', '/js/config.js', '/js/charts.js', '/js/ui.js', '/js/components.js', '/js/child.js', '/js/parent.js', '/js/monster.js', '/js/guide.js',
  '/shared/game.js', '/shared/messages.js', '/shared/themes.js', '/js/theme-boot.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Rete prima (per avere sempre l'ultima versione), cache se offline. Le API mai in cache.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request)
    .then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    })
    .catch(() => caches.match(e.request).then((r) => r || caches.match('/'))));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: 'My F*cking ADHD', body: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'My F*cking ADHD', {
    body: d.body,
    tag: d.tag,
    renotify: true,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    vibrate: [120, 60, 120],
    requireInteraction: !!d.requireInteraction,
    actions: (d.actions || []).slice(0, 2),
    data: { runId: d.runId, kind: d.kind },
  }));
});

const ENDPOINT = { claim: 'claim', snooze: 'snooze', approve: 'validate' };

async function focusApp() {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of list) { c.postMessage({ type: 'refresh' }); if ('focus' in c) return c.focus(); }
  return self.clients.openWindow('/');
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { runId } = e.notification.data || {};
  const path = ENDPOINT[e.action];
  e.waitUntil((async () => {
    if (path && runId) {
      try {
        const res = await fetch(`/api/runs/${runId}/${path}`, {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-DQ': '1' }, body: '{}',
        });
        if (res.ok) {
          const msg = { claim: ['⏳ Inviata!', 'Aspettiamo la conferma. Bravo!'], snooze: ['⏰ Ok, 10 minuti', 'Ti ricordo tra poco.'], validate: ['👍 Confermata', 'XP inviati.'] }[path];
          await self.registration.showNotification(msg[0], { body: msg[1], tag: `ok-${runId}`, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png' });
          const list = await self.clients.matchAll({ type: 'window' });
          list.forEach((c) => c.postMessage({ type: 'refresh' }));
          return;
        }
      } catch { /* si apre l'app */ }
    }
    await focusApp();
  })());
});
