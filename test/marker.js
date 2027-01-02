// Erkennt der Marker aus einer zittrigen Fingerspur die richtige Straße und das richtige Haus?  node test/marker.js [Bezirk] [--tafel]      ohne Bezirk: alle mit Handy-Karte
const BEZIRK = process.argv.slice(2).find((a) => !a.startsWith('--')); if (!BEZIRK) {      // alle Bezirke, vier gleichzeitig
  let schlecht = 0; const offen = [...require('../docs/programm/bezirke.js').KARTEN], eine = () => { const b = offen.shift(); return b && new Promise((ok) => { let t = ''; const k = require('child_process').spawn('node', [__filename, b, ...process.argv.slice(2)]); k.stdout.on('data', (d) => { t += d; }); k.stderr.on('data', (d) => { t += d; }); k.on('close', (c) => { if (c) { schlecht++; console.log(`${b}: ${t}`); } ok(); }); }).then(eine); };
  Promise.all([1, 2, 3, 4].map(eine)).then(() => { console.log(schlecht ? `${schlecht} Bezirke mit Fehlern` : 'Markertests in allen Bezirken gut'); process.exit(schlecht ? 1 : 0); }); return;
}
const fs = require('fs'), path = require('path'), GS = require('../docs/programm/logik.js'), FORM = require('../docs/programm/formen.js'), MARKER = require('../docs/programm/marker.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, `../docs/daten/bezirk-${BEZIRK}.json`))), E = GS.einheiten(D), M = FORM.meter(D.rahmen), ort = []; let gut = 0, schlecht = 0;
const pruefe = (name, ok, mehr) => { if (ok) gut++; else { schlecht++; console.log('FEHLER  ' + name + '  -> ' + JSON.stringify(mehr)); } };
for (const f of D.nummern.features) { const q = f.properties; if (q.r < 3 && (!ort[q.e] || (!q.r && ort[q.e].r))) ort[q.e] = { r: q.r, p: M.hin(f.geometry.coordinates) }; }
const stuecke = D.strecken.flatMap((q) => q.t.map((t, i) => ({ li: t[1], re: t[2], n: q.n, l: q.c.slice(t[0], (q.t[i + 1] ? q.t[i + 1][0] : q.c.length - 1) + 1).map(M.hin) }))), wege = [...D.wege.features.filter((f) => ['strasse', 'haupt', 'zufahrt'].includes(f.properties.art)).flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates)), ...D.rundum].map((c) => { const l = c.map(M.hin); return { l, k: FORM.kasten(l) }; });
const netz = (st, o, s, w) => MARKER.netz(st, o, s, w), N = netz(stuecke, ort.map((o) => o.p), E, wege);
pruefe('Jedes Haus liegt genau einmal an der Straße', N.haeuser.flat().length === E.length && new Set(N.haeuser.flat().map((h) => h.i)).size === E.length, [N.haeuser.flat().length, E.filter((_, i) => !N.haeuser.flat().some((h) => h.i === i)).map((e) => `${e.s} ${e.n}`)]);

// --- Kleines Dorf: Hauptstraße von links nach rechts, in der Mitte ein Stichweg nach oben, an seinem Ende geht es nicht weiter
const haeuser = [[10, 9], [10, -9], [30, 9], [30, -9], [50, 9], [50, -9], [70, 9], [70, -9], [90, 9], [90, -9], [51, 30], [69, 30], [51, 50], [69, 50]], teile = []; for (let i = 0; i < 5; i++) { const a = [i * 20, 0], b = [i * 20 + 20, 0]; if (i === 2) teile.push({ li: 4, re: 5, l: [a, [60, 0]] }); else teile.push({ li: 2 * i, re: 2 * i + 1, l: [a, b] }); } teile.push({ li: 10, re: 11, l: [[60, 0], [60, 40]] }, { li: 12, re: 13, l: [[60, 40], [60, 60]] });
const dorf = netz(teile, haeuser, haeuser.map((_, i) => ({ s: i < 10 ? 'Haupt' : 'Stich' })), []), zieh = (punkte, opt, n = dorf) => { const s = MARKER.strich(n); for (let i = 1; i < punkte.length; i++) for (let k = i > 1 ? 1 : 0; k <= 10; k++) s.weiter([0, 1].map((j) => punkte[i - 1][j] + (punkte[i][j] - punkte[i - 1][j]) * k / 10), 12); const r = s.ergebnis({ kurz: 4, luft: 4, ...opt }); return [...r.haeuser].sort((a, b) => a - b).join(); };
pruefe('Nur so weit wie gewischt', zieh([[2, 2], [52, 1]]) === '0,1,2,3,4,5', zieh([[2, 2], [52, 1]])); pruefe('Zurückwischen kürzt', zieh([[2, 0], [92, 2], [32, -2]]) === '0,1,2,3', zieh([[2, 0], [92, 2], [32, -2]])); pruefe('Am Stichweg vorbei bleibt er offen', zieh([[2, 0], [92, 0]]) === '0,1,2,3,4,5,6,7,8,9', zieh([[2, 0], [92, 0]]));
pruefe('In den Stichweg hinein und wieder heraus: er bleibt markiert', zieh([[2, 0], [60, 0], [60, 57], [60, 0], [92, 0]]) === '0,1,2,3,4,5,6,7,8,9,10,11,12,13', zieh([[2, 0], [60, 0], [60, 57], [60, 0], [92, 0]])); pruefe('Nur versehentlich angetippter Stichweg zählt nicht', zieh([[2, 0], [60, 0], [60, 9], [60, 0], [92, 0]]) === '0,1,2,3,4,5,6,7,8,9', zieh([[2, 0], [60, 0], [60, 9], [60, 0], [92, 0]]));
pruefe('Nur die linke Seite', zieh([[2, 7], [92, 7]], { einseitig: true }) === '0,2,4,6,8', zieh([[2, 7], [92, 7]], { einseitig: true })); pruefe('Gegenrichtung, andere Seite', zieh([[92, -7], [2, -7]], { einseitig: true }) === '1,3,5,7,9', zieh([[92, -7], [2, -7]], { einseitig: true })); pruefe('Weit neben der Straße passiert nichts', zieh([[2, -40], [92, -40]]) === '');

// --- Kleine Stichwege mit eigener Nummer: Ihre Linie kann in Stücke mit 10 cm Lücke zerlegt sein (gerundete Koordinaten). Hinein und weiter, nur hinein und zurück, nur darin hin und her: Das Haus am Ende ist immer dabei.
{
  const orte = [[30, 9], [90, -9], [66, 25]], n = netz([{ li: 0, re: 1, l: [[0, 0], [60, 0]] }, { li: 0, re: 1, l: [[60, 0], [120, 0]] }, { li: 2, re: 2, n: 7, l: [[60.1, 1], [60, 7]] }, { li: 2, re: 2, n: 7, l: [[60.08, 7.06], [60, 25]] }], orte, [{ s: 'Haupt' }, { s: 'Haupt' }, { s: 'Haupt', r: 7 }], [{ l: [[60, 0], [60, 25]] }]), G = { 'hinein und weiter': [[2, 0], [60, 0], [60, 23], [60, 0], [118, 0]], 'hinein und zurück': [[2, 0], [60, 0], [60, 23], [60, 4]], 'hin und her': [[60, 6], [60, 23], [60, 8]], 'mitten heraus': [[60, 23], [60, 2]] };
  for (const [name, l] of Object.entries(G)) pruefe('Stichweg in zwei Stücken: ' + name, zieh(l, {}, n).split(',').includes('2'), zieh(l, {}, n)); pruefe('Stichweg: daran vorbei bleibt offen', zieh([[2, 0], [118, 0]], {}, n) === '0,1', zieh([[2, 0], [118, 0]], {}, n)); pruefe('Stichweg: nur ein Stück hinein zählt nicht', zieh([[2, 0], [60, 0], [60, 8], [60, 0], [118, 0]], {}, n) === '0,1', zieh([[2, 0], [60, 0], [60, 8], [60, 0], [118, 0]], {}, n));
  pruefe('Nur eine Seite: der Stichweg bleibt nicht von allein', !zieh([[2, -5], [60, -5], [60, 23], [60, 0], [40, -5]], { einseitig: true }, n).split(',').includes('1'), zieh([[2, -5], [60, -5], [60, 23], [60, 0], [40, -5]], { einseitig: true }, n));
}
// Dasselbe an allen kleinen Stichwegen des Bezirks, und keine doppelten Verbindungen im Straßennetz
{
  const paare = N.K.map((k) => Math.min(k.a, k.b) + ' ' + Math.max(k.a, k.b)), stelle = (k, t) => { const K = N.K[k], A = N.ecken[K.a], B = N.ecken[K.b]; return [A[0] + (B[0] - A[0]) * t / K.l, A[1] + (B[1] - A[1]) * t / K.l]; }; pruefe('Keine zwei Verbindungen zwischen denselben Ecken', new Set(paare).size === paare.length, paare.filter((x, i) => paare.indexOf(x) !== i)); let zahl = 0; const fehlt = [];
  N.an.forEach((l, ende) => {
    if (l.length !== 1 || !N.K[l[0]].n) return; const w = []; let k = l[0], e = ende; for (let i = 0; i < 80; i++) { const K = N.K[k], vor = K.a === e; w.push([k, vor ? 0 : K.l, vor ? K.l : 0]); e = vor ? K.b : K.a; if (N.an[e].length !== 2) break; k = N.an[e].find((x) => x !== k); if (!N.K[k].ohne && N.K[k].n !== N.K[l[0]].n) break; }
    const h = w.flatMap(([q]) => N.haeuser[q].map((x) => x.i)); if (!h.length) return; zahl++; const heraus = w.flatMap(([q, a, b]) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / 2)); return Array.from({ length: n + 1 }, (_, i) => stelle(q, a + (b - a) * i / n)); }), S = MARKER.strich(N); for (const p of [...heraus.slice().reverse(), ...heraus]) S.weiter(p, 12); const r = new Set(S.ergebnis({ kurz: 5, luft: 4, grob: 9 }).haeuser); if (h.some((i) => !r.has(i))) fehlt.push(h.map((i) => `${E[i].s} ${E[i].n}`).join(', '));
  });
  pruefe('Jeder kleine Stichweg: hinein und wieder heraus', !fehlt.length, [zahl, fehlt]);
}

// --- Stichwege: 8 m vor dem Ende loslassen reicht, um alle letzten Häuser mitzunehmen; deutlich früher aufhören lässt sie offen
{
  const stelle = (k, t) => { const K = N.K[k], A = N.ecken[K.a], B = N.ecken[K.b]; return [A[0] + (B[0] - A[0]) * t / K.l, A[1] + (B[1] - A[1]) * t / K.l]; }; let zahl = 0; const fehlt = [], zufrueh = [], name = (l) => l.map((x) => E[x.i].s + ' ' + E[x.i].n).join(', ');
  N.an.forEach((l, ende) => {
    if (l.length !== 1) return; const w = []; let k = l[0], e = ende, L = 0; for (let i = 0; i < 80; i++) { const K = N.K[k], vor = K.a === e; w.push({ k, vor, ab: L }); L += K.l; e = vor ? K.b : K.a; if (N.an[e].length !== 2) break; k = N.an[e].find((x) => x !== k); }
    const h = w.flatMap((q) => N.haeuser[q.k].map((x) => ({ i: x.i, w: q.ab + (q.vor ? x.t : N.K[q.k].l - x.t) }))); if (!h.length || L < 20) return; zahl++;
    const punkt = (x) => { const q = w.find((y) => x <= y.ab + N.K[y.k].l + 1e-6) || w[w.length - 1], t = Math.max(0, Math.min(N.K[q.k].l, x - q.ab)); return stelle(q.k, q.vor ? t : N.K[q.k].l - t); }, wisch = (rest) => { const S = MARKER.strich(N); for (let x = L; x > rest; x -= 3) S.weiter(punkt(x), 12); S.weiter(punkt(rest), 12); return new Set(S.ergebnis({ kurz: 5, luft: 4, grob: 9 }).haeuser); };
    const r = wisch(Math.min(8, L / 3)), f = h.filter((x) => !r.has(x.i)); if (f.length) fehlt.push(name(f));
    const rund = N.rund.get(ende).mind; if (L > rund + 12) { const r2 = wisch(rund + 8), z = h.filter((x) => x.w < rund - 1 && r2.has(x.i)); if (z.length) zufrueh.push(name(z)); }
  });
  pruefe('Jede Sackgasse: letzte Häuser dabei', zahl >= 10 && !fehlt.length, [zahl, fehlt]); pruefe('Jede Sackgasse: früher aufgehört, letzte Häuser offen', !zufrueh.length, zufrueh);
  if (BEZIRK === '6_west') {
  const nr = (s, n) => E.findIndex((e) => e.s === s && e.n === n), S = 'Sieben-Höfe-Straße', wo = (n) => { const i = nr(S, n), k = N.haeuser.findIndex((q) => q.some((x) => x.i === i)); return { k, t: N.haeuser[k].find((x) => x.i === i).t }; }, von = (a, b) => { const s = MARKER.strich(N); for (const q of MARKER.wege(N, wo(a), 2000)(wo(b)).schritte) for (let j = 0; j <= 6; j++) s.weiter(stelle(q.k, q.von + (q.bis - q.von) * j / 6), 14); return s.ergebnis({ kurz: 5, luft: 4, grob: 9 }).haeuser.map((i) => E[i].n); };
  const vorbei = von(100, 125), hinein = von(102, 104); pruefe('Hauptstraße: Häuser an kleinen Stichwegen bleiben offen', [102, 108, 112, 116, 124].every((n) => vorbei.includes(n)) && ![104, 106, 120, 122, 123].some((n) => vorbei.includes(n)), vorbei); pruefe('In den kleinen Stichweg hinein', hinein.includes(104) && hinein.includes(106), hinein);
  }
}

// --- Echte Karte, zufällige Wege mit zitterndem Finger (Bildpunkte) in verschiedenen Zoomstufen
// Zufall mit festem Anfang (Mulberry32), damit jeder Lauf dieselben Striche prüft
let s = 7; const z = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, gz = () => Math.sqrt(-2 * Math.log(z() + 1e-9)) * Math.cos(2 * Math.PI * z()), proPx = (zoom) => 40075016.7 * Math.cos(48.5 * Math.PI / 180) / (512 * 2 ** zoom);
function zufallsweg(L) { let k; do k = Math.floor(z() * N.K.length); while (N.K[k].ohne); let hoch = z() < .5, l = 0, t = z() * N.K[k].l; const w = []; for (;;) { const K = N.K[k], d = Math.min(hoch ? K.l - t : t, L - l); w.push({ k, von: t, bis: hoch ? t + d : t - d }); l += d; if (l >= L - .01) return w; const e = hoch ? K.b : K.a, n = N.an[e].filter((x) => x !== k && !w.some((q) => q.k === x)); if (!n.length) return w; k = n[Math.floor(z() * n.length)]; hoch = N.K[k].a === e; t = hoch ? 0 : N.K[k].l; } }
const auf = (k, t) => { const K = N.K[k], A = N.ecken[K.a], B = N.ecken[K.b]; return [A[0] + (B[0] - A[0]) * t / K.l, A[1] + (B[1] - A[1]) * t / K.l]; }, punkte = (w, schritt) => w.flatMap((q, j) => { const n = Math.max(1, Math.ceil(Math.abs(q.bis - q.von) / schritt)), aus = []; for (let i = j ? 1 : 0; i <= n; i++) aus.push(auf(q.k, q.von + (q.bis - q.von) * i / n)); return aus; }), lage = new Map(N.haeuser.flatMap((l, k) => l.map((h) => [h.i, auf(k, h.t)])));
function miss(zittern, zoom, n = 600) {
  const px = proPx(zoom); let sauber = 0, soll = 0, falsch = 0;
  for (let i = 0; i < n; i++) {
    const w = zufallsweg(60 + z() * 260), e = new Set(w.flatMap((q) => N.haeuser[q.k].filter((h) => h.t >= Math.min(q.von, q.bis) - .01 && h.t <= Math.max(q.von, q.bis) + .01).map((h) => h.i))), S = MARKER.strich(N), l = punkte(w, 12 * px); let dx = gz() * zittern * .6, dy = gz() * zittern * .6;
    for (const [x, y] of l) { dx = dx * .9 + gz() * zittern * .42; dy = dy * .9 + gz() * zittern * .42; S.weiter([x + dx * px, y + dy * px], Math.max(12, 38 * px)); }
    const h = new Set(S.ergebnis({ kurz: Math.min(12, 12 * px), luft: Math.min(9, Math.max(4, 10 * px)), grob: Math.min(20, 24 * px) }).haeuser), mitten = (j) => [l[0], l[l.length - 1]].every((q) => Math.hypot(q[0] - lage.get(j)[0], q[1] - lage.get(j)[1]) > 18), f = [...[...e].filter((j) => !h.has(j)), ...[...h].filter((j) => !e.has(j))].filter(mitten).length;      // an den beiden Enden entscheidet ohnehin das Auge
    soll += e.size; falsch += f; if (!f) sauber++;
  }
  return { zittern, zoom, sauber: Math.round(1000 * sauber / n) / 10, haeuser: Math.round(1000 * falsch / soll) / 10 };
}
if (process.argv.includes('--tafel')) for (const zittern of [5, 10, 15]) for (const zoom of [15, 15.8, 16.4, 17, 18]) { const r = miss(zittern, zoom, 600); console.log(`Zittern ${zittern} px, Zoom ${zoom}: ${r.sauber} % der Striche ohne Fehler unterwegs, ${r.haeuser} % der Häuser falsch`); }
for (const [zittern, zoom, min] of [[8, 16.4, 94], [8, 17, 95], [14, 17, 93], [14, 18, 95]]) { const r = miss(zittern, zoom); pruefe(`Zittern ${zittern}, Zoom ${zoom}`, r.sauber >= min - (BEZIRK === '6_west' ? 0 : 3), r); }
console.log(`${gut} Markertests gut${schlecht ? `, ${schlecht} schlecht` : ''}`); process.exit(schlecht ? 1 : 0);
