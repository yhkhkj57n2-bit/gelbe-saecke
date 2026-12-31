// Tests des Rechenteils ohne Browser.  node test/logik.js
const GS = require('../docs/programm/logik.js'), FORM = require('../docs/programm/formen.js'), fs = require('fs'), a = require('assert');
const D = JSON.parse(fs.readFileSync(__dirname + '/../docs/daten/bezirk-6_west.json')), E = GS.einheiten(D), je = (s, n) => E.find((e) => e.s === s && e.n === n); let n = 0;
const t = (name, f) => { f(); n++; console.log('ok      ' + name); };
const ordne = (z) => (Array.isArray(z) ? z.map(ordne) : z && typeof z === 'object' ? Object.fromEntries(Object.keys(z).sort().map((k) => [k, ordne(z[k])])) : z), gleich = (x, y) => a.deepStrictEqual(ordne(x), ordne(y));
// Beliebiger, aber wiederholbarer Stand
function zufallsstand(saat) {
  let x = saat; const r = () => (x = (x * 48271) % 2147483647) / 2147483647, zt = () => Math.floor(r() * 5000), s = GS.leer();
  for (const e of E) if (r() < .5) s.h[e.k] = [r() < .7 ? 1 : 0, r() < .5 ? zt() : 77];
  for (let i = 0; i < 6; i++) if (r() < .7) { const v = Math.floor(r() * 700); s.a['a0b8a' + i] = [r() < .8 ? E.slice(v, v + 1 + Math.floor(r() * 30)).map((e) => e.k) : null, zt()]; }
  for (const p of ['1', '3', 'n0b8aaa']) {
    const q = s.p[p] = { k: {} }; if (r() < .7) q.n = [r() < .8 ? 'Name ' + Math.floor(r() * 99) : null, zt()]; if (r() < .4) q.w = [r() < .5 ? 1 : 0, zt()];
    if (r() < .7) q.u = [r() < .8 ? [[[9.05, 48.5], [9.051, 48.5], [9.051, 48.501], [9.05, 48.501]].map(([v, w]) => [Math.round((v + r() / 1000) * 1e5) / 1e5, Math.round((w + r() / 1000) * 1e5) / 1e5])] : null, zt()];
    for (let i = 0; i < 3; i++) if (r() < .6) q.k['k' + i] = r() < .3 ? [7 + i, '', 1] : [7 + i, 'Text ' + i, 0]; if (!q.n && !q.u && !q.w && !Object.keys(q.k).length) delete s.p[p];
  }
  return s;
}
const nachStrasse = (l) => l && l.slice().sort(), sortiert = (s) => ({ ...s, a: Object.fromEntries(Object.entries(s.a).map(([k, v]) => [k, [nachStrasse(v[0]), v[1]]])) });

t('Jede Hausnummer in genau einem Abschnitt, Summe der Wohneinheiten stimmt', () => { a.strictEqual(new Set(E.map((e) => e.k)).size, 829); a.strictEqual(new Set(D.abschnitte.map((x) => x.id)).size, 93); const Z = JSON.parse(fs.readFileSync(__dirname + '/../bezirke/6_west_zahlen.json')); a.strictEqual(GS.summe(E), Z.wohneinheiten); a.strictEqual(GS.fortschritt(D, GS.leer()).w, Z.wohneinheiten); a(E.every((e) => Number.isInteger(e.w) && e.w >= 0)); });
t('Karte: Häuser, Nummern und Straßenstücke zeigen auf passende Hausnummern', () => { for (const f of D.haeuser.features) for (const i of f.properties.e || []) a(E[i]); for (const f of D.nummern.features) if (f.properties.r < 3) { const e = E[f.properties.e]; a.strictEqual(e.s, f.properties.s); a.strictEqual(e.n, parseInt(f.properties.t, 10)); } for (const q of D.strecken) { a.strictEqual(q.t[0][0], 0); q.t.forEach((z, i) => { a(z[0] < q.c.length - 1 && (!i || z[0] > q.t[i - 1][0])); a.strictEqual(E[z[1]].z, E[z[2]].z); }); } });
t('Verpacken und Auspacken verändert nichts', () => { for (let i = 1; i < 40; i++) { const s = zufallsstand(i * 7919); gleich(sortiert(GS.auspacken(GS.packen(s, D), D)), sortiert(s)); a.strictEqual(GS.alsText(GS.lesen(GS.alsText(s, D), D), D), GS.alsText(s, D)); } });
t('Zusammenführen: Reihenfolge egal, doppelt schadet nicht', () => { for (let i = 1; i < 40; i++) { const x = zufallsstand(i * 31), y = zufallsstand(i * 77 + 5), z = zufallsstand(i * 131 + 9), xy = GS.zusammen(x, y); gleich(GS.zusammen(xy, y), xy); gleich(GS.zusammen(x, x), x); gleich(GS.zusammen(y, x), xy); gleich(GS.zusammen(xy, z), GS.zusammen(x, GS.zusammen(y, z))); } });
t('Der neuere Eintrag gilt; bei gleicher Zeit gewinnt „erledigt“', () => { const z = GS.zusammen({ h: { a: [1, 10], b: [1, 10], c: [0, 5] }, a: {}, p: {} }, { h: { a: [0, 11], b: [0, 9], c: [1, 5] }, a: {}, p: {} }); gleich(z.h, { a: [0, 11], b: [1, 10], c: [1, 5] }); });
t('Gelöschter Kommentar bleibt gelöscht', () => { const x = { h: {}, a: {}, p: { 3: { k: { a: [1, 'Hallo', 0] } } } }, y = { h: {}, a: {}, p: { 3: { k: { a: [1, '', 1] } } } }; for (const z of [GS.zusammen(x, y), GS.zusammen(y, x)]) a.strictEqual(z.p[3].k.a[2], 1); });
t('Rückgängig setzt sich auch bei den anderen durch', () => {
  for (let i = 1; i < 25; i++) {
    const vor = zufallsstand(i * 13), nach = JSON.parse(JSON.stringify(vor)); for (const e of E.slice(i, i + 9)) nach.h[e.k] = [1, 6000]; nach.a.a0neu1 = [[E[3].k], 6000]; nach.p['1'] = { ...nach.p['1'], n: ['Neu', 6000], u: [null, 6000], w: [1, 6000], k: { ...(nach.p['1'] || {}).k, z: [6000, 'Neuer Kommentar', 0], k0: [7, '', 1] } };
    const anderer = GS.zusammen(nach, zufallsstand(i * 17 + 1)), ich = GS.zuruecknehmen(vor, nach, JSON.parse(JSON.stringify(nach))), z = GS.zusammen(anderer, ich); for (const e of E.slice(i, i + 9)) a.strictEqual(GS.da(z, e), GS.da(vor, e)); a.strictEqual(z.a.a0neu1[0], null);
    const p = GS.probleme(D, z)[0], q = GS.probleme(D, vor)[0]; a.strictEqual(p.name, q.name); gleich(p.umriss, q.umriss); a.strictEqual(p.weg, q.weg); a(!p.kommentare.some((k) => k.text === 'Neuer Kommentar')); a.strictEqual(p.kommentare.some((k) => k.text === 'Text 0'), q.kommentare.some((k) => k.text === 'Text 0') || anderer.p['1'].k.k0[2] === 0);
  }
});
t('Stand und Link aus Fassung 1 werden umgerechnet', () => {
  const ab = D.abschnitte.find((x) => x.s === 'Marienstraße'), zu = D.abschnitte.find((x) => x.s === 'Asterweg'), ring = [[9.05, 48.5], [9.051, 48.5], [9.051, 48.501], [9.05, 48.501]], alt = { e: { [ab.id]: [1, 100], [zu.id]: [0, 90] }, p: { 3: { u: [[ring], 80], k: { x: [70, 'Hallo', 0] } } } }, z = GS.ausFassung1(alt, D);
  a.strictEqual(Object.values(z.h).filter((v) => v[0]).length, ab.n.length); a.strictEqual(z.h['Marienstraße|' + ab.n[0]][1], 6000); a.strictEqual(z.h['Asterweg|' + zu.n[0]][0], 0); gleich(z.p[3], { u: [[ring], 4800], k: { x: [4200, 'Hallo', 0] } });
});
t('Link und Einladung in ganzen, auch umbrochenen Nachrichten', () => { const p = GS.packen(zufallsstand(5), D); for (const w of ['https://x.y/#s=' + p, 'Hallo\nhttps://x.y/gelbe-saecke/#s=' + p + '\n', 'https://x.y/#s=' + p + ' Gruß']) a.strictEqual(GS.ausText(w), p); a.strictEqual(GS.ausText('nur Text'), null); a.strictEqual(GS.teamAusText('Los!\nhttps://x.y/gelbe-saecke/#g=ABCD-EFGH-JKMN-PQRS\nGruß'), 'ABCD-EFGH-JKMN-PQRS'); a.strictEqual(GS.teamAusText('https://x.y/#s=' + p), null); });
t('Fremde Daten: streng abgelehnt, im Team nur das Unpassende übersprungen', () => {
  const j = (o) => JSON.stringify({ v: 2, b: '6_west', h: [], a: [], p: [], ...o }), weit = GS.linieText([[1, 1], [2, 1], [2, 2], [1, 2]]);
  for (const o of [{ h: [['Asterweg', '5.1']] }, { h: [['Asterweg', '5:1-']] }, { h: [['Asterweg', 7]] }, { a: [['b7', 5, 0]] }, { a: [['a0b8a1', -5, 0]] }, { p: [{ s: '__proto__' }] }, { p: [{ s: '3', u: [[weit], 5] }] }, { p: [{ s: '3', n: [{ a: 1 }, 5] }] }, { p: [{ s: '3', k: [['<b>', 5, 'x', 0]] }] }, { v: 3 }, { b: '5_west' }]) a.throws(() => GS.lesen(j(o), D), undefined, JSON.stringify(o));
  const z = GS.lesen(j({ h: [['Asterweg', '5:1-999'], ['Gibtsnichtweg', '5:1'], ['Bernhalde', '5:1-']], a: [['b7', 5, 0]], p: [{ s: '3', u: [[weit], 5] }, { s: '4', n: ['Gut\u0007', 5] }] }), D, true); a.strictEqual(z.p[3], undefined); a.strictEqual(z.p[4].n[0], 'Gut '); a(Object.keys(z.h).every((k) => k.startsWith('Asterweg|')) && Object.keys(z.h).length === D.str.get('Asterweg').length);
  a(GS.lesen(j({ h: [['Asterweg', 'zzzzz:1-999']] }), D).h['Asterweg|' + D.str.get('Asterweg')[0]][1] <= GS.jetzt() + 90000, 'Zeit in der Zukunft wird gekappt');
});
t('Auch der größte Stand passt in den gemeinsamen Speicher', () => {
  const s = GS.leer(); E.forEach((e, i) => { s.h[e.k] = [i % 9 ? 1 : 0, 31000000 + i * 37]; }); for (let i = 0; i < 40; i++) s.a['a0b8a' + i] = [E.slice(i * 20, i * 20 + 20).map((e) => e.k), 31000000 + i]; const w = 'x'.repeat(100); for (let i = 1; i <= 16; i++) s.p[i > 8 ? 'n0b8a' + i : i] = { n: ['Name der Stelle', 5], u: [D.probleme[i % 8].umriss, 5], k: Object.fromEntries([1, 2, 3].map((k) => ['k' + k, [31000000, w, 0]])) };
  const l = Math.ceil((Buffer.byteLength(GS.alsText(s, D)) + 28) / 3) * 4; a(l < 29900, l); const eins = GS.leer(); for (const e of E) eins.h[e.k] = [1, 31000000 + e.z * 60]; a(GS.packen(eins, D).length < 3500, GS.packen(eins, D).length);
});
t('Eigene Abschnitte: der neueste gilt, zurück zur Grundeinteilung', () => {
  const s = GS.leer(), k = (str, ...l) => l.map((q) => str + '|' + q), wo = (str, q) => GS.abschnitte(D, s).find((x) => x.e.includes(je(str, q))); a.strictEqual(GS.abschnitte(D, s).length, 93); const grund = wo('Lange Furche', 12), alle = grund.e.map((e) => e.n);
  s.a.a0001x = [k('Lange Furche', 12, 14, 15, 16), 10]; a.strictEqual(GS.abschnitte(D, s).length, 94); a.strictEqual(wo('Lange Furche', 14).id, 'a0001x'); a.strictEqual(wo('Lange Furche', 17).e.length, alle.length - 4);
  s.a.a0002x = [[...k('Lange Furche', 15, 16), ...k('Danziger Straße', 19)], 20]; const b = wo('Lange Furche', 15); a.strictEqual(b.id, 'a0002x'); a.strictEqual(b.s, 'Lange Furche, Danziger Straße'); a.strictEqual(wo('Lange Furche', 14).e.length, 2); a.strictEqual(GS.nummern(D, b), 'Lange Furche Nr. 15 und 16; Danziger Straße Nr. 19');
  s.h['Lange Furche|14'] = [1, 30]; s.a.a0001x = [null, 40]; s.a.a0002x = [null, 40]; a.strictEqual(GS.abschnitte(D, s).length, 93); a.deepStrictEqual(wo('Lange Furche', 12).e.map((e) => e.n), alle); a.strictEqual(wo('Lange Furche', 14).nf, 1); const g = new Set(GS.abschnitte(D, zufallsstand(99)).flatMap((x) => x.e.map((e) => e.i))); a.strictEqual(g.size, 829);
});
t('Bis zu welcher Hausnummer: beide Seiten, eine Seite, vom anderen Ende', () => {
  const s = GS.leer(), ab = () => GS.abschnitte(D, s).find((x) => x.e.includes(je('Marienstraße', 28))), e = je('Marienstraße', 28), l = ab().e, letztes = l[l.length - 1], setz = (q) => { for (const x of q) s.h[x.k] = [1, 5]; }, text = () => GS.kantenText(ab(), s), leeren = () => { s.h = {}; };
  const [vor] = GS.bisHaus(ab(), e, {}, s), [hinten] = GS.bisHaus(ab(), e, { zurueck: true }, s), [seite] = GS.bisHaus(ab(), e, { seite: true }, s); a.strictEqual(vor.length + hinten.length, l.length + 1); a(vor.includes(e) && hinten.includes(e)); a(seite.every((q) => q.g === e.g) && seite.length < vor.length); a.deepStrictEqual(GS.vorschlag(ab(), e, s), { zurueck: false, seite: false });
  setz(vor); a.strictEqual(text(), 'bis Nr. 28'); a.deepStrictEqual(GS.kanten(ab(), s).map((q) => [q.e.n, q.zurueck, q.seite]), [[28, false, undefined]]); leeren(); setz(hinten); a.strictEqual(text(), `von Nr. ${letztes.n} bis Nr. 28`);
  leeren(); setz(seite); a.strictEqual(text(), 'gerade Seite bis Nr. 28'); setz(l.filter((q) => q.g !== e.g)); a.strictEqual(text().split(', ').sort().join(), 'gerade Seite bis Nr. 28,ungerade Seite ganz'); leeren(); setz(l.filter((q) => q.g === e.g)); a.strictEqual(text(), 'gerade Seite ganz'); a.strictEqual(GS.kanten(ab(), s).length, 0);
  leeren(); setz([l[1], l[4], l[7]]); a.strictEqual(text(), ''); a(GS.nachricht(D, s, 'https://x.y/').includes('Teilweise: Marienstraße (')); setz(l); a.strictEqual(text(), '');
});
t('Teilstand weiterführen und zurücknehmen', () => {
  const s = GS.leer(), l = GS.abschnitte(D, s).find((x) => x.e.includes(je('Marienstraße', 28))).e, A = { e: l, strassen: ['Marienstraße'] }, setz = (q, w = 1) => { for (const x of q) s.h[x.k] = [w, 5]; }, leeren = () => { s.h = {}; }, mach = (e, w = GS.vorschlag(A, e, s)) => { const [an, aus] = GS.bisHaus(A, e, w, s); setz(aus, 0); setz(an); }, sind = () => l.map((e) => (GS.da(s, e) ? 1 : 0)).join('');
  const soll = (k) => '1'.repeat(k) + '0'.repeat(l.length - k), um = (t) => t.split('').reverse().join(''); mach(l[6]); a.strictEqual(sind(), soll(7)); mach(l[9]); a.strictEqual(sind(), soll(10)); for (const i of [3, 0]) { mach(l[i]); a.strictEqual(sind(), soll(i + 1), 'zurück auf ' + i); }
  setz(l); mach(l[4]); a.strictEqual(sind(), soll(5), 'war schon ganz erledigt'); leeren(); setz(l.slice(-4)); mach(l[l.length - 7]); a.strictEqual(sind(), um(soll(7)), 'von hinten weiter'); mach(l[l.length - 2]); a.strictEqual(sind(), um(soll(2)));
  leeren(); setz(l.slice(-3)); mach(l[2], {}); a.strictEqual(sind(), '111' + '0'.repeat(l.length - 6) + '111', 'anderes Ende bleibt erledigt'); const g = l.filter((e) => e.g === l[0].g), u = l.filter((e) => e.g !== l[0].g); leeren(); setz(g); a.deepStrictEqual(GS.vorschlag(A, u[2], s), { zurueck: false, seite: true }); mach(u[2]); a.strictEqual(l.filter((e) => GS.da(s, e)).length, g.length + 3, 'andere Seite bleibt'); mach(u[1]); a.strictEqual(l.filter((e) => GS.da(s, e)).length, g.length + 2); mach(g[1]); a.strictEqual(l.filter((e) => GS.da(s, e)).length, 4);
});
t('Hausnummern lesbar: Läufe, gerade und ungerade', () => { const alle = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], X = { str: new Map([['X', alle]]) }; for (const [l, soll] of [[[1, 2, 3, 4], 'Nr. 1 bis 4'], [[1, 3, 5, 7], 'Nr. 1 bis 7 (ungerade)'], [[2, 4, 6], 'Nr. 2 bis 6 (gerade)'], [[5], 'Nr. 5'], [[5, 6], 'Nr. 5 und 6'], [[1, 2, 3, 4, 8, 12], 'Nr. 1 bis 4, 8, 12']]) a.strictEqual(GS.spanne(X, 'X', l), soll); });
t('Texte: Tausenderpunkt, Einzahl, unbekannt', () => { a.strictEqual(GS.zahl(2369), '2.369'); a.strictEqual(GS.zahl(369), '369'); a.strictEqual(GS.einheitenText(1), 'ca. 1 Wohneinheit'); a.strictEqual(GS.einheitenText(0), 'keine Wohneinheiten bekannt'); a.strictEqual(GS.prozent(2368, 2369), 99); a.strictEqual(GS.prozent(2369, 2369), 100); });
t('Übernommene Problemstelle erscheint nicht doppelt', () => { const X = { ...D, probleme: [...D.probleme, { nr: 9, kennung: 'n0b8abc', name: 'Baustelle', hinweis: 'Gesperrt', umriss: D.probleme[0].umriss }] }, s = { h: {}, a: {}, p: { n0b8abc: { n: ['Baustelle', 1], u: [D.probleme[0].umriss, 1], k: { a: [1, 'Gesperrt', 0], b: [2, 'Neu dazu', 0] } } } }, p = GS.probleme(X, s); a.strictEqual(p.length, 9); a.deepStrictEqual(p[8].kommentare.map((k) => k.text), ['Neu dazu']); });

// Formen: Strich eines Fingers mit Zittern
const kreis = (r, von, bis, z = 0) => Array.from({ length: 80 }, (_, i) => { const w = von + (bis - von) * i / 79, q = r * (1 + z * Math.sin(i * 1.9) * Math.cos(i * .7)); return [q * Math.cos(w), q * Math.sin(w)]; }), knick = (r) => Math.max(...r.map((p, i) => { const u = r[(i + r.length - 1) % r.length], v = r[(i + 1) % r.length], d = Math.atan2(v[1] - p[1], v[0] - p[0]) - Math.atan2(p[1] - u[1], p[0] - u[0]); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI; }));
t('Fingerstrich: offen, doppelt gefahren, zu klein, Schleifen', () => { const f = (l) => FORM.flaeche(FORM.strichFlaeche(l)) / Math.PI; a(Math.abs(f(kreis(30, 0, 5.6)) / 900 - 1) < .12); a(Math.abs(f(kreis(30, 0, 12.4)) / 900 - 1) < .15); a.strictEqual(FORM.strichFlaeche(kreis(3, 0, 6.28)), null); a.strictEqual(FORM.strichFlaeche([[0, 0], [1, 0]]), null); a(f(kreis(30, 6.28, .4)) > 0, 'im Uhrzeigersinn'); });
t('Schöne Form: ruhig, klein gespeichert, eingekreiste Häuser ganz drin', () => {
  const haus = (x, y, b = 10, h = 8) => { const r = [[x, y], [x + b, y], [x + b, y + h], [x, y + h]]; return { r, k: FORM.kasten(r) }; }, H = [haus(-20, -15), haus(5, 5), haus(24, -4), haus(80, 80)], W = [[[-60, 0], [60, 0]]].map((l) => ({ l, k: FORM.kasten(l) })), l = FORM.formen(FORM.strichFlaeche(kreis(30, 0, 6.1, .25)), H, W); a.deepStrictEqual(l.map((q) => q.art), ['strich', 'haeuser', 'oval']);
  for (const q of l) { a(q.ring.length <= 60 && FORM.flaeche(q.ring) > 0); a(knick(FORM.glatt(q.ring)) < 25, q.art + ' ' + knick(FORM.glatt(q.ring))); } for (const q of l.slice(0, 2)) for (const h of H.slice(0, 3)) a(h.r.every((p) => FORM.innen(p, FORM.glatt(q.ring))), q.art); a(!H[3].r.some((p) => FORM.innen(p, l[0].ring)));
});
t('Luftbild: Nachbarn stoßen aneinander, gröbere und feinere Bilder zeigen dieselbe Stelle', () => {
  const L = require('../docs/programm/luftbild.js'), box = (z, x, y) => L.adresse(z, x, y).split('BBOX=')[1].split(',').map(Number), fast = (u, v) => a(Math.abs(u - v) < .05, u + ' ' + v), z = 18, x = 137662, y = 90577, [w, s, o, n] = box(z, x, y);
  a(w > 1.0e6 && o < 1.02e6 && s > 6.1e6 && n < 6.2e6, 'liegt bei Tübingen'); fast(o, box(z, x + 1, y)[0]); fast(s, box(z, x, y + 1)[3]); fast(o - w, n - s);
  for (let i = 1; i < 5; i++) { const [gz, gx, gy, l, ob, b] = L.groeber(z, x, y, i), [gw, , go, gn] = box(gz, gx, gy), m = (go - gw) / 512; fast(gw + l * m, w); fast(gn - ob * m, n); fast(b * m, o - w); }
  for (const i of [1, 2]) { const l = L.feiner(z, x, y, i), m = (o - w) / 512; a.strictEqual(l.length, 4 ** i); a.strictEqual(new Set(l.map(String)).size, l.length); for (const [fz, fx, fy, li, ob, b] of l) { const [fw, , fo, fn] = box(fz, fx, fy); fast(w + li * m, fw); fast(n - ob * m, fn); fast(b * m, fo - fw); } }
});
console.log(`${n} Rechentests gut`);
