// Legt die Karte auf dem Handy ab: Sie startet immer von dort, also sofort und auch ohne Netz.
// Eine neue Fassung gilt erst, wenn alle Dateien mit passender Prüfsumme da sind; alte und neue Dateien mischen sich nie.
// Liste und Kennung schreibt skripte/fassung.js. Nur eigene Zwischenspeicher anfassen: auf derselben Adresse liegen noch andere Seiten.
const VORSATZ = 'gelbe-saecke-', /*<*/ FASSUNG = '5cbb1cafed', DATEIEN = {
  './': 'WQt2W2/YTjVQPB1USYS1tPeBJSNYTJ8u8u2Jy9Oy5wY=',
  'programm/app.js': 'htI+1rXWBTNHKh8BF1sM3sjAh8l5Lkiur3JS/13hcNw=',
  'programm/logik.js': '8OHjkhESfDxy64W5p+HK7TC0ZxslTk1flky9wSDib4A=',
  'programm/formen.js': '53Mns0DPIFra0nPiLmmIo2x9bdC5hrNOSCci145/0kk=',
  'programm/marker.js': 'qmyWQnQAaiVtNxbFVHXZXobP68xdVNbz3r23ZaXOKec=',
  'programm/team.js': 'ucTrkIzRb6+mSBPRvUqkjwz4hOofrUIj/r0dg5DytqE=',
  'programm/luftbild.js': 'JzpQGRc4qVSBcN5SQAJ5IbdMtQvtPjCZYJyyRdlNUHE=',
  'programm/dienst.js': '6KHL0GCEkOEK9ONFDLf7SAibDl83m2e8s0aUfj7QP8w=',
  'programm/konto.js': 'hel5HicpCEJy3rAbm48NYPGqEfdFW1OiNlrMBwZB2Go=',
  'programm/verein.js': 'LULnQ6Y/xioWkxIKd6mtn4CiYZm6Terg4+W5ntE0lnQ=',
  'programm/stil.css': 'jxIXEROpNzZR5Z+TRVv7zGG7UY20Fiuoyvzn0BesQuk=',
  'daten/bezirk-6_west.json': 'nLORoqRRwK4SuFtE1RveLqk8rfhAnSa6GZZeO/hqsz4=',
  'manifest.webmanifest': 'RT+JxKEszMSjUshlB92/dsWDfsSV3VKcOf2fB11mrbU=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.js': '6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.css': 'qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI=',
  'bild/zeichen-192.png': 'zbxFf43w8YqeCGOn0gc5pb3sE5sb6TxPxd7RDLLUyz0=',
  'bild/dino.svg': 'AhfETaETftcCh3Fn4Ai+j39WzvMAeBrlveyJdScEiR0=',
  'schrift/roboto-condensed-latin-400-normal.woff2': 'kDwc0WkG2EklhnNBgeezPJgqkBZWr7Zc/Y4BZ8ODSqQ=',
  'schrift/roboto-condensed-latin-500-normal.woff2': 'CxqmWbwB2sq9bAi/TDS4vNUbSIF9oP29N+Z8mS4SESY=',
  'schrift/roboto-condensed-latin-600-normal.woff2': 'sz8M/ImUlz0qRtRxKJdtLXZLyyt/ViGlvaQsxnLA96o=',
  'schrift/roboto-condensed-latin-700-normal.woff2': 'vG/Yss1/2GPl2m/E5ZQhwxtXes2RuE2T1n9bLg7JX9k=',
}; /*>*/
const LUFT = VORSATZ + 'luftbild';          // Ablage der Luftbilder (luftbild.js), bleibt beim Wechsel der Fassung
const ganz = (d) => new URL(d, self.location).href, NAME = VORSATZ + FASSUNG, ORTE = new Map(Object.keys(DATEIEN).map((d) => [ganz(d), d]));
const summe = async (r) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))));

// Unveränderte Dateien kommen aus der alten Ablage, das spart Datenvolumen. Bricht es ab, macht der nächste Versuch dort weiter.
async function hole(c, d) {
  const u = ganz(d), alt = await caches.match(u); if (alt && await summe(alt.clone()) === DATEIEN[d]) return c.put(u, alt);
  const r = await fetch(u, { cache: 'no-cache', integrity: 'sha256-' + DATEIEN[d] }); if (!r.ok) throw new Error(d + ' ' + r.status); return c.put(u, r);
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(NAME); await Promise.all(Object.keys(DATEIEN).map((d) => hole(c, d)));
  if (await caches.has(VORSATZ + '1')) await self.skipWaiting();          // die allererste Fassung kann noch nicht fragen; ihre Dateien heißen anders, da mischt sich nichts
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((k) => k.startsWith(VORSATZ) && k !== NAME && k !== LUFT).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// Die Seite entscheidet, wann gewechselt wird (siehe app.js, Neue Fassung)
self.addEventListener('message', (e) => { if (e.data === 'fassung') e.ports[0].postMessage(FASSUNG); else if (e.data === 'uebernimm') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return; const u = new URL(e.request.url), a = (u.origin + u.pathname).replace(/\/index\.html$/, '/'); if (!ORTE.has(a)) return;
  e.respondWith(caches.open(NAME).then((c) => c.match(a)).then((r) => r || fetch(e.request)));
});
