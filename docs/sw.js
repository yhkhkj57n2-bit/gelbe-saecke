// Legt die Karte auf dem Handy ab: Sie startet immer von dort, also sofort und auch ohne Netz.
// Eine neue Fassung gilt erst, wenn alle Dateien mit passender Prüfsumme da sind; alte und neue Dateien mischen sich nie.
// Kartendaten sind groß: Jedes Handy legt nur die Bezirke ab, die es geöffnet oder aus der Nähe angesehen hat (KARTEN), und hält sie bei jeder neuen Fassung mit aktuell.
// Listen und Kennung schreibt skripte/fassung.js. Nur eigene Zwischenspeicher anfassen: auf derselben Adresse liegen noch andere Seiten.
const VORSATZ = 'gelbe-saecke-', /*<*/ FASSUNG = '15e33114b2', DATEIEN = {
  './': 'hzpDGvjtwqV2phvZou6KxCpwlkr9evO/U8LiS6CIRPo=',
  'programm/app.js': 'ajfy3913gqRKK82QHvwSsStOo/lU6blbIWsk5PfNerY=',
  'programm/bezirke.js': 'EiVlOavC+Tw/siNgRAq3/Qo9zS2SBsddK+qK2IpCRxY=',
  'programm/logik.js': 'w1k7R8josMTp5aPtGnlSdWLlMJmRJnvtMIfE4bbJsKc=',
  'programm/formen.js': '53Mns0DPIFra0nPiLmmIo2x9bdC5hrNOSCci145/0kk=',
  'programm/marker.js': 'EvlbfL6G/LayqwK5QWJeLjWqk4ejOzOwEfIPCBWZs5U=',
  'programm/team.js': 'wteVR/0q1tKVIYl/YxtwlD4u2WNwXp+sChmx7IxxtsY=',
  'programm/luftbild.js': 'JzpQGRc4qVSBcN5SQAJ5IbdMtQvtPjCZYJyyRdlNUHE=',
  'programm/stadt.js': 'IgwX9GLKpIjbepezHerNbbHlm8dEVsXVXwzE25zyx4M=',
  'programm/uebersicht.js': 'cMNadvl/ma8pz2h+QbLM5Id0kKY4knzCWxqhpYYuWiU=',
  'programm/dienst.js': 'gpzMvGjyfZn/0W+MkZfDoc/5OOCF4r5mEnmwzHOKbrc=',
  'programm/konto.js': 'xGUiQ4v7cQOnLx+hqtsOfhThnPJDMeZrpf81EeoCfp0=',
  'programm/verein.js': 'hOfpkBuNgTzOhPtkQhCNSQQTKxVkUtWLL7q3ma14Xv0=',
  'programm/saison.js': 'tWDVzalz/Uco9VkzM57m//cOD8la86JlftTyItlOUB4=',
  'programm/feedback.js': '8Osf1MOLsp1e8WSS8iQh1yoPeoZZL8G2ikSGXgZnlzU=',
  'programm/verlauf.js': 'A+nwnEMR95UEH/yHU6Z1WLJFRZyUGmd+DbVAtuQjJbE=',
  'programm/stil.css': '1BPrHJoOoGDLQKoeH/df0nkL7u8QL03HyrNiCJA0inc=',
  'manifest.webmanifest': 'RT+JxKEszMSjUshlB92/dsWDfsSV3VKcOf2fB11mrbU=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.js': '6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=',
  'lib/maplibre-gl-5.24.2/maplibre-gl.css': 'qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI=',
  'bild/zeichen-192.png': 'zbxFf43w8YqeCGOn0gc5pb3sE5sb6TxPxd7RDLLUyz0=',
  'bild/dino.svg': 'AhfETaETftcCh3Fn4Ai+j39WzvMAeBrlveyJdScEiR0=',
  'daten/uebersicht.json': '7JABBGdFmjoAmesZ4SS6areKolAJFVpphrMzEeyhMJo=',
  'schrift/roboto-condensed-latin-400-normal.woff2': 'kDwc0WkG2EklhnNBgeezPJgqkBZWr7Zc/Y4BZ8ODSqQ=',
  'schrift/roboto-condensed-latin-500-normal.woff2': 'CxqmWbwB2sq9bAi/TDS4vNUbSIF9oP29N+Z8mS4SESY=',
  'schrift/roboto-condensed-latin-600-normal.woff2': 'sz8M/ImUlz0qRtRxKJdtLXZLyyt/ViGlvaQsxnLA96o=',
  'schrift/roboto-condensed-latin-700-normal.woff2': 'vG/Yss1/2GPl2m/E5ZQhwxtXes2RuE2T1n9bLg7JX9k=',
}, KARTEN = {
  'daten/bezirk-1_nord.json': 'lmEJROzSypDcxxBZWTReM84uSKCmuSv53dwR8zpKZJw=',
  'daten/bezirk-1_sued.json': 'qKynHKfq/nVwPkorL2P3ERXVDYWqekPI2HVrdvTzUyg=',
  'daten/bezirk-2_ost.json': 'nxzq2/ouxMsm36RAVhlGBkgCbjcsSl75uLtnxwnSm1E=',
  'daten/bezirk-2_west.json': 'DrtRCySGXTRYdD+IWD6rCF8EnLHmNj9Un2VGim/qP74=',
  'daten/bezirk-3.json': '3hwPSHa+Gi8/bgMKLwu3K00qXKwNhXqEyv89OCv7ZSo=',
  'daten/bezirk-4_ost.json': 'fbOWb1nDXojFqPR8SZVl+uwZyogcfG33xodbdyJB+O4=',
  'daten/bezirk-4_west.json': 'PaVCSYerP4qBZxEJ/EQNzGbAQwzAfutwQLcqNa2G0Oc=',
  'daten/bezirk-5_ost.json': 'oH2Fl7sa69f8wN9CqKJARz5KNEOEcCyxVJD9Urqj7FI=',
  'daten/bezirk-5_west.json': 'hQ91RVzL2SJWjOw28jRxRrX0oj1YDwFRlbYup/QLHJ4=',
  'daten/bezirk-6_ost.json': 'UOc6JR2nnTux8tSA64ksPjbK5dF8bwCMhfCvth+ecis=',
  'daten/bezirk-6_west.json': 'Ot8ygpFI+GvJuboI6z9WYoGpYMun3oiIwDIqhI8l1xY=',
  'daten/bezirk-7_ost.json': 'ipSGQozenvCpcUHF06Ns2C+693cTKS8HPpREPc7LAXY=',
  'daten/bezirk-7_west.json': 'vrxSVOWK9OfYp9JWQJLYdjay+8uXW9Kug9Dp4UBwO2Y=',
  'daten/bezirk-8_mitte.json': 'LlDh3DgxOv9MWMb7Xlm3P3JdGUrtc19bHaL0jXLWSRk=',
  'daten/bezirk-8_ost.json': 'j1no27UW3uIctKmbUy1phhcoi2/OPmEppWPGf7OLNK8=',
  'daten/bezirk-8_west.json': 'DsAMfS/5jfa8Oo1jJiybWHN+cRSaIoeqAJ4u6b7hIiQ=',
  'daten/bezirk-9.json': 'TMawEqFMpYvqG7UNdgZ/VAHel4J81Tdqaib8vo41w24=',
  'daten/bezirk-hagelloch.json': 'bC2XpxtSgk49fRkwCnbuTdUcOZ3OwOsB/nNvpEY5fFY=',
  'daten/bezirk-hirschau.json': 'diR1tJfI5QPFD8cntgCMEmjjUsGKndv5ZRtj0LoT89o=',
  'daten/bezirk-sulzau.json': 't9uFVzo5LiIipaooS1Y2PgX9z7KS45ZeZvpLR6Jus+0=',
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
