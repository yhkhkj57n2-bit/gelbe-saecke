// Legt die Karte auf dem Handy ab: Sie startet immer von dort, also sofort und auch ohne Netz.
// Eine neue Fassung gilt erst, wenn alle Dateien mit passender Prüfsumme da sind; alte und neue Dateien mischen sich nie.
// Kartendaten sind groß: Jedes Handy legt nur die Bezirke ab, die es geöffnet hat (KARTEN), und hält sie bei jeder neuen Fassung mit aktuell.
// Listen und Kennung schreibt skripte/fassung.js. Nur eigene Zwischenspeicher anfassen: auf derselben Adresse liegen noch andere Seiten.
const VORSATZ = 'gelbe-saecke-', /*<*/ FASSUNG = '548d95d18e', DATEIEN = {
  './': '+v0TrcHvXs48VZ54zTVQtxtFIH6uwANF19aW3scRYRI=',
  'programm/app.js': 'CeA72hQ7PcCRSC00GZKd1SPkyjwoITZP9r3rFOjcTds=',
  'programm/bezirke.js': 'azAcGzc98hdGgfpkYGod3QozOlUCVIKfbaRPNFLhjvc=',
  'programm/logik.js': 'y4JXxJkXSXujaYKaFmws5YQjeT8ChxA0a3QL9s3qo+g=',
  'programm/formen.js': '53Mns0DPIFra0nPiLmmIo2x9bdC5hrNOSCci145/0kk=',
  'programm/marker.js': 'CGzwGTq2LXKldqlcqbCByqiIe6uuB8ZMIXDgBPF2hiM=',
  'programm/team.js': 'ucTrkIzRb6+mSBPRvUqkjwz4hOofrUIj/r0dg5DytqE=',
  'programm/luftbild.js': 'JzpQGRc4qVSBcN5SQAJ5IbdMtQvtPjCZYJyyRdlNUHE=',
  'programm/uebersicht.js': 'Ly56pdf0fbPfbSvHE6p6ohsb4dF4pHPnZnElhRjQIms=',
  'programm/dienst.js': '/CsfUNRtRhuuavUSme3OsuhY37jS0GMHpmA5T5KQo+4=',
  'programm/konto.js': 'SWRu8O4P2CaTtKONuSw3pfMpF52k0Q4+DaH4JaWysr8=',
  'programm/verein.js': 'BWjPGnbqSVmVrrnXeaGI+L+2oxOSvhrC3G7Nd/y+3QM=',
  'programm/feedback.js': 'k17wl7OknqfM265mjfE8KAgJfLTDQP1znQ53KyfMR7U=',
  'programm/verlauf.js': 'QDO9NGalVR2VHhrfo8BX8wRZostH3Cj7Y+Oxi2RByO4=',
  'programm/stil.css': '3mL9+IOnNQ+CRQoXyzRhEbZNPA/+M0HBVfFtLUn8ovw=',
  'manifest.webmanifest': 'RT+JxKEszMSjUshlB92/dsWDfsSV3VKcOf2fB11mrbU=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.js': '6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.css': 'qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI=',
  'bild/zeichen-192.png': 'zbxFf43w8YqeCGOn0gc5pb3sE5sb6TxPxd7RDLLUyz0=',
  'bild/dino.svg': 'AhfETaETftcCh3Fn4Ai+j39WzvMAeBrlveyJdScEiR0=',
  'daten/uebersicht.json': 'P21IAYtaeKduqlhLgbqqpo7uItvqJE+drKSEdXEtNAY=',
  'schrift/roboto-condensed-latin-400-normal.woff2': 'kDwc0WkG2EklhnNBgeezPJgqkBZWr7Zc/Y4BZ8ODSqQ=',
  'schrift/roboto-condensed-latin-500-normal.woff2': 'CxqmWbwB2sq9bAi/TDS4vNUbSIF9oP29N+Z8mS4SESY=',
  'schrift/roboto-condensed-latin-600-normal.woff2': 'sz8M/ImUlz0qRtRxKJdtLXZLyyt/ViGlvaQsxnLA96o=',
  'schrift/roboto-condensed-latin-700-normal.woff2': 'vG/Yss1/2GPl2m/E5ZQhwxtXes2RuE2T1n9bLg7JX9k=',
}, KARTEN = {
  'daten/bezirk-1_nord.json': 'PKqbDvrVwnBlGG2NnDl2k/fylrt74TuZDZtGSf3ZSLU=',
  'daten/nachbarn-1_nord.json': 'PSE5jiZhQ0PknQK7JGuQKAf2z+s9F94pptxgQv5n76w=',
  'daten/bezirk-1_sued.json': '6131foKZ74QxBnrWBPiUNBUYFwUEiFn8Y2RmniA5VCk=',
  'daten/nachbarn-1_sued.json': '09pnHclvMgVeIqVJS0EoO8KZ7Ol764rLaS3oSYFORYM=',
  'daten/bezirk-2_ost.json': 'r+2cFXsIHpCWXUN4TtHtZ0BvNYJgVEVfVukdsB2R8dA=',
  'daten/nachbarn-2_ost.json': 'HSn4+o4/26oeO1yN9HewB6eZy6uA1Uj9eqrJbHc0kLU=',
  'daten/bezirk-2_west.json': 'VBBoHGazm5a1f7QAtcZJJPr8ws5DvF8TqfJKm6GCOPQ=',
  'daten/nachbarn-2_west.json': 'GazePRi1q+wGd5M39qZi/rVgN+pYDs36hK3nK3s1OsY=',
  'daten/bezirk-3.json': 'G4Piyz1z+IicG3rllwOIc/exipA0lfNhYbBroUzmTiA=',
  'daten/nachbarn-3.json': 'ArUCPKOpK9sKVnFAyxZjB3DLbf081hdKs+MS8IWmkn4=',
  'daten/bezirk-4_ost.json': 'omYDz0dkue+0mth4aioNqPazrVPPEu8d9BlgGGS/Y2Q=',
  'daten/nachbarn-4_ost.json': 'IbFoBOZFkQYS05DgfLy3vg909haIONF92Rs34XoNPCE=',
  'daten/bezirk-4_west.json': 'p3a2ZGQaUcDP83hDzDVSR3uAO9bvj7+L/M5ItyryAS4=',
  'daten/nachbarn-4_west.json': 'zK76YgTG6feDvjpvrEWbEiYtANcuL0Q9ljBjYdFZnlk=',
  'daten/bezirk-5_ost.json': 'qJGVVo2aq60cnKhEI80Wite6kPsHZIysYR6iPJ6ThvI=',
  'daten/nachbarn-5_ost.json': 'j/hUzu1GiFYSK3teslNuWHBSpQPD/wChly86WnyBF84=',
  'daten/bezirk-5_west.json': 'Z71fymhii7t3hmn/NEX2mSA7BE5xq6uC5MyC04c1S78=',
  'daten/nachbarn-5_west.json': '2yYyu54jTipDskwDC+TMHxaR9XG52aDlafx2y0wKX58=',
  'daten/bezirk-6_ost.json': 'kAkejwg/iXcAyc7Z4fNNOBTU0dJadkdIclHSlI6IjTw=',
  'daten/nachbarn-6_ost.json': '1JU9SN8nf5qKMwCk3UEZ5/gOV7EFr9TnhFNvR14TvU8=',
  'daten/bezirk-6_west.json': 'o9U0cf3iBRnvoIdN6YfoS4C0hxVqdjyTOayMOxbxE4Y=',
  'daten/nachbarn-6_west.json': '3uRKsIIfSlKgo2BmehLQ6PqY1iDZj7CNUHI+AvvP7mk=',
  'daten/bezirk-7_ost.json': 'LpdDs1+yoKLl43TPT4N9msa1/NpbP78huYmh/jpT/N8=',
  'daten/nachbarn-7_ost.json': 'C74eFNH1EV65srFEyju1kkTaiVkI+0c864hiLpzRNN4=',
  'daten/bezirk-7_west.json': 'StRjXW+DwJIjVoY9zvHG+rmfM38f2E4ogMll+X6GsYI=',
  'daten/nachbarn-7_west.json': '0ccshxBtsI/4alIb3BdnkhXHN5nTIclXuMm7jOJbHD0=',
  'daten/bezirk-8_mitte.json': '0SjKU2KX9c6bmnNQK+taAXbw0ovUAT0cbtBzJhAvyzo=',
  'daten/nachbarn-8_mitte.json': '07h05C48hwt0oJDyr3kXyf9qiA+3emz59pq20elXbs4=',
  'daten/bezirk-8_ost.json': '3fv1ZieOm18KpMQu0CsR/oplUvNX8ywQ/DWINeUtEl4=',
  'daten/nachbarn-8_ost.json': 'eGMrKegxhI96fT1v6lhkpXGY/4xlu9dxekUp3LpUcwA=',
  'daten/bezirk-8_west.json': 'kDnFFc20iVpGC84+I2QFSYYuoiEtWK85Pj3lsM/Me0s=',
  'daten/nachbarn-8_west.json': 'KGjcXNlMjgPlkWxaRT8y4zy+ci4fkBNjCp/vc8PvhRw=',
  'daten/bezirk-9.json': 'yKUBp8hcUYNpqVm7yKFt+Spl/WSZTe6mDJcCmqC2C5s=',
  'daten/nachbarn-9.json': '1sA9T+33taWljo67EiOkH6w6WMxqtjA6B23i/S4H1nY=',
  'daten/bezirk-hagelloch.json': 'aO1klU4OU3COhspw5JuaHo5zabrl85MXKEU3cvjeCX0=',
  'daten/nachbarn-hagelloch.json': 'rm8vS9rAHf4nm72t49cFoY3zt1E1MPcW3XO54rwTwdE=',
  'daten/bezirk-hirschau.json': 'acau02UaauV8LLS28Bo0TKxbwHK7tKb51GjYHF1RCXw=',
  'daten/nachbarn-hirschau.json': 'T1PNoYwrqgwDVLtfmj7L5e0Sq02OEbqHPC8RFhICuUU=',
  'daten/bezirk-sulzau.json': 'k8A94frDTU7Jt7pyIZel354KvvPoUM18WsA20Ge5i68=',
  'daten/nachbarn-sulzau.json': 'T1PNoYwrqgwDVLtfmj7L5e0Sq02OEbqHPC8RFhICuUU=',
}; /*>*/
const LUFT = VORSATZ + 'luftbild';          // Ablage der Luftbilder (luftbild.js), bleibt beim Wechsel der Fassung
const ganz = (d) => new URL(d, self.location).href, NAME = VORSATZ + FASSUNG, ALLE = { ...DATEIEN, ...KARTEN }, ORTE = new Map(Object.keys(ALLE).map((d) => [ganz(d), d]));
const summe = async (r) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))));

// Unveränderte Dateien kommen aus der alten Ablage, das spart Datenvolumen. Bricht es ab, macht der nächste Versuch dort weiter.
async function hole(c, d) {
  const u = ganz(d), alt = await caches.match(u); if (alt && await summe(alt.clone()) === ALLE[d]) return c.put(u, alt);
  const r = await fetch(u, { cache: 'no-cache', integrity: 'sha256-' + ALLE[d] }); if (!r.ok) throw new Error(d + ' ' + r.status); return c.put(u, r);
}
const ablegen = async (d) => { const c = await caches.open(NAME); if (!(await c.match(ganz(d)))) await hole(c, d); return c.match(ganz(d)); };
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(NAME), benutzt = []; for (const d of Object.keys(KARTEN)) if (await caches.match(ganz(d))) benutzt.push(d); await Promise.all([...Object.keys(DATEIEN), ...benutzt].map((d) => hole(c, d)));
  if (await caches.has(VORSATZ + '1')) await self.skipWaiting();          // die allererste Fassung kann noch nicht fragen; ihre Dateien heißen anders, da mischt sich nichts
})()));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((k) => k.startsWith(VORSATZ) && k !== NAME && k !== LUFT).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// Die Seite entscheidet, wann gewechselt wird (siehe app.js, Neue Fassung)
self.addEventListener('message', (e) => { if (e.data === 'fassung') e.ports[0].postMessage(FASSUNG); else if (e.data === 'uebernimm') self.skipWaiting(); else if (e.data && e.data.karte) for (const art of ['bezirk', 'nachbarn']) { const d = `daten/${art}-${e.data.karte}.json`; if (d in KARTEN) e.waitUntil(ablegen(d).catch(() => {})); } });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return; const u = new URL(e.request.url), a = (u.origin + u.pathname).replace(/\/index\.html$/, '/'); if (!ORTE.has(a)) return;
  const d = ORTE.get(a); e.respondWith(caches.open(NAME).then((c) => c.match(a)).then((r) => r || (d in KARTEN ? ablegen(d).catch(() => fetch(e.request)) : fetch(e.request))));
});
