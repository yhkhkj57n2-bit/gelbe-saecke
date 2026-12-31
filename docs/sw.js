// Legt die Karte auf dem Handy ab, damit sie ohne Netz läuft. Mit Netz kommt immer die neueste Fassung.
// Nur eigene Zwischenspeicher anfassen: auf derselben Adresse liegen noch andere Seiten.
const VORSATZ = 'gelbe-saecke-', SPEICHER = VORSATZ + '1', LIB = 'lib/maplibre-gl-5.24.2/';
const DATEIEN = ['./', 'app.js', 'logik.js', 'stil.css', 'manifest.webmanifest', 'daten/6_west.json', LIB + 'maplibre-gl.js', LIB + 'maplibre-gl.css', 'bild/zeichen-192.png',
  ...[400, 500, 600, 700].map((w) => `schrift/roboto-condensed-latin-${w}-normal.woff2`)];
const FEST = /\/(lib|schrift)\//;                         // ändert sich nie unter gleichem Namen

self.addEventListener('install', (e) => e.waitUntil(caches.open(SPEICHER).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((k) => k.startsWith(VORSATZ) && k !== SPEICHER).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), hier = new URL('./', self.location).href;
  if (e.request.method !== 'GET' || !u.href.startsWith(hier) || u.pathname.includes('/druck/')) return;
  const schluessel = u.pathname.endsWith('/index.html') || e.request.mode === 'navigate' ? hier : u.origin + u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(SPEICHER), alt = await c.match(schluessel);
    if (alt && FEST.test(u.pathname)) return alt;
    const netz = fetch(schluessel, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(schluessel, r.clone()); return r; });
    if (!alt) return netz;
    netz.catch(() => {});
    const warten = new Promise((ok) => setTimeout(() => ok(null), 3500));         // schlechtes Netz: nicht ewig warten
    const r = await Promise.race([netz.catch(() => null), warten]);
    return r && r.ok ? r : alt;
  })());
});
