// Legt die Karte auf dem Handy ab: Sie startet immer von dort, also sofort und auch ohne Netz.
// Eine neue Fassung gilt erst, wenn alle Dateien mit passender Prüfsumme da sind; alte und neue Dateien mischen sich nie.
// Kartendaten sind groß: Jedes Handy legt nur die Bezirke ab, die es geöffnet hat (KARTEN), und hält sie bei jeder neuen Fassung mit aktuell.
// Listen und Kennung schreibt skripte/fassung.js. Nur eigene Zwischenspeicher anfassen: auf derselben Adresse liegen noch andere Seiten.
const VORSATZ = 'gelbe-saecke-', /*<*/ FASSUNG = 'f82d31bd7e', DATEIEN = {
  './': 'VFJ6wYsGpjvnyIxmNjYQRfZpli/5G18/bq08Mg+Tex4=',
  'programm/app.js': 'PcGCLQiaE512J29VCTZ68o22xfG8dWDG/eFgNJkLcd4=',
  'programm/bezirke.js': 'm1igXe5eir5IY1wWBES5MTV3sB+2+L8aYfttd6FwqGI=',
  'programm/logik.js': 'y4JXxJkXSXujaYKaFmws5YQjeT8ChxA0a3QL9s3qo+g=',
  'programm/formen.js': '53Mns0DPIFra0nPiLmmIo2x9bdC5hrNOSCci145/0kk=',
  'programm/marker.js': 'CGzwGTq2LXKldqlcqbCByqiIe6uuB8ZMIXDgBPF2hiM=',
  'programm/team.js': 'ucTrkIzRb6+mSBPRvUqkjwz4hOofrUIj/r0dg5DytqE=',
  'programm/luftbild.js': 'JzpQGRc4qVSBcN5SQAJ5IbdMtQvtPjCZYJyyRdlNUHE=',
  'programm/dienst.js': '6KHL0GCEkOEK9ONFDLf7SAibDl83m2e8s0aUfj7QP8w=',
  'programm/konto.js': 'SWRu8O4P2CaTtKONuSw3pfMpF52k0Q4+DaH4JaWysr8=',
  'programm/verein.js': 'ZKXv90FIHBDrYsgElYuxTrpRUzOFN9FsB//h19M0kYI=',
  'programm/verlauf.js': 'mhzGcLa74SxVxVb7KdNIqLxz0lBSULw5zmDahdSvuT0=',
  'programm/stil.css': 'ee7gr9a2Fjh+4i1irGc4hbfDNqijXyIAwpujx+H1RII=',
  'manifest.webmanifest': 'RT+JxKEszMSjUshlB92/dsWDfsSV3VKcOf2fB11mrbU=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.js': '6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.css': 'qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI=',
  'bild/zeichen-192.png': 'zbxFf43w8YqeCGOn0gc5pb3sE5sb6TxPxd7RDLLUyz0=',
  'bild/dino.svg': 'AhfETaETftcCh3Fn4Ai+j39WzvMAeBrlveyJdScEiR0=',
  'schrift/roboto-condensed-latin-400-normal.woff2': 'kDwc0WkG2EklhnNBgeezPJgqkBZWr7Zc/Y4BZ8ODSqQ=',
  'schrift/roboto-condensed-latin-500-normal.woff2': 'CxqmWbwB2sq9bAi/TDS4vNUbSIF9oP29N+Z8mS4SESY=',
  'schrift/roboto-condensed-latin-600-normal.woff2': 'sz8M/ImUlz0qRtRxKJdtLXZLyyt/ViGlvaQsxnLA96o=',
  'schrift/roboto-condensed-latin-700-normal.woff2': 'vG/Yss1/2GPl2m/E5ZQhwxtXes2RuE2T1n9bLg7JX9k=',
}, KARTEN = {
  'daten/bezirk-1_sued.json': 'Y0/85pjoXuv/AYY/F5D7TkVjEj1timAWkGfJP/bzFWc=',
  'daten/bezirk-5_ost.json': 'qJGVVo2aq60cnKhEI80Wite6kPsHZIysYR6iPJ6ThvI=',
  'daten/bezirk-5_west.json': 'Z71fymhii7t3hmn/NEX2mSA7BE5xq6uC5MyC04c1S78=',
  'daten/bezirk-6_ost.json': 'kAkejwg/iXcAyc7Z4fNNOBTU0dJadkdIclHSlI6IjTw=',
  'daten/bezirk-6_west.json': 'o9U0cf3iBRnvoIdN6YfoS4C0hxVqdjyTOayMOxbxE4Y=',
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
self.addEventListener('message', (e) => { if (e.data === 'fassung') e.ports[0].postMessage(FASSUNG); else if (e.data === 'uebernimm') self.skipWaiting(); else if (e.data && e.data.karte) { const d = `daten/bezirk-${e.data.karte}.json`; if (d in KARTEN) e.waitUntil(ablegen(d).catch(() => {})); } });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return; const u = new URL(e.request.url), a = (u.origin + u.pathname).replace(/\/index\.html$/, '/'); if (!ORTE.has(a)) return;
  const d = ORTE.get(a); e.respondWith(caches.open(NAME).then((c) => c.match(a)).then((r) => r || (d in KARTEN ? ablegen(d).catch(() => fetch(e.request)) : fetch(e.request))));
});
