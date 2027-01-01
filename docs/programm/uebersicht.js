// Gesamtkarte: alle Bezirke auf einen Blick und die Nachbarn rund um den eigenen Bezirk, jeweils mit Bearbeitungsstand.
// Es ist dieselbe Karte: Wer weit genug herauszoomt (unter die Schwelle z0) oder „Alle“ antippt, sieht statt Häusern und Häkchen die Gebiete aller Bezirke.
// Daten: daten/uebersicht.json (Gebiete je Straßenabschnitt) und daten/nachbarn-<Kennung>.json (welches graue Haus gehört welchem Nachbarn), beides aus skripte/uebersicht.py.
(function (g) {
  'use strict';
  const FARBE = { 0: '#eadfcd', 1: '#c6e4b2', 2: '#62b768' }, LEER = { type: 'FeatureCollection', features: [] }, sammlung = (features) => ({ type: 'FeatureCollection', features }), kurz = (n) => n.replace('Bezirk ', ''), spanne = (n) => (n.length > 1 ? `${Math.min(...n)}–${Math.max(...n)}` : n[0]);
  const innen = ([x, y], r) => { let da = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) da = !da; return da; };
  // Linie am Rechteck teilen: was liegt drinnen, was draußen? Im eigenen Umfeld zeichnet die genaue Karte des Bezirks, sonst lägen die Straßen doppelt.
  function teile(l, [w, s, o, n]) {
    const drin = (p) => p[0] >= w && p[0] <= o && p[1] >= s && p[1] <= n, aus = { i: [], a: [] }; let st = [l[0]];
    for (let i = 1; i < l.length; i++) { const a = drin(l[i - 1]), b = drin(l[i]); st.push(l[i]); if (a !== b || i === l.length - 1) { aus[a ? 'i' : 'a'].push(st); st = [l[i]]; } } return aus;
  }
  // H: was die Karte beisteuert (app.js): map, D, kennung, eigen() = Stand des offenen Bezirks, stand(b) = {h, t} eines anderen Bezirks oder null, el, taste, satz, leise, blatt, zu, oeffne, polster, kopf, auf
  async function anlegen(H) {
    const { map, D, kennung, el } = H, hol = async (d) => { const r = await fetch(`daten/${d}.json?f=${H.fassung}`); if (!r.ok) throw new Error(d); return r.json(); };
    const [U, nachbarn] = await Promise.all([hol('uebersicht'), hol('nachbarn-' + kennung)]), ich = U.bezirke.findIndex((b) => b.b === kennung), name = (i) => U.bezirke[i].name;
    for (const b of U.bezirke) { b.e = b.ab.flatMap((q, z) => q.n.map((n, j) => ({ k: q.s + '|' + n, w: q.w[j], z }))); b.kasten = b.g.reduce((k, p) => [Math.min(k[0], p[0]), Math.min(k[1], p[1]), Math.max(k[2], p[0]), Math.max(k[3], p[1])], [180, 90, -180, -90]); }
    const fern = (b) => b.b === 'sulzau', alle = U.bezirke.filter((b) => !fern(b)).reduce((k, b) => [Math.min(k[0], b.kasten[0]), Math.min(k[1], b.kasten[1]), Math.max(k[2], b.kasten[2]), Math.max(k[3], b.kasten[3])], [180, 90, -180, -90]);

    // ---------------------------------------------------------------- Stand je Bezirk: wie viele Wohneinheiten, welche Abschnitte
    const lage = [];
    function rechne(i) {
      const b = U.bezirke[i], s = i === ich ? { h: H.eigen().h, t: 0 } : H.stand(b.b), h = s ? s.h : {}, ab = b.ab.map(() => [0, 0]); let e = 0, t = s ? s.t : 0; const da = b.e.map((q) => { const v = h[q.k], ja = !!(v && v[0]); ab[q.z][1]++; if (v) t = Math.max(t, v[1]); if (ja) { ab[q.z][0]++; e += q.w; } return ja; });
      lage[i] = { e, g: b.w, t, da, f: ab.map(([x, n]) => (x === n ? 2 : x ? 1 : 0)), ohne: !da.some(Boolean) };
    }
    const anteil = (i) => { const l = lage[i]; return l.ohne ? 'kein Stand' : l.f.every((f) => f === 2) ? 'fertig' : GS.prozent(l.e, l.g) + ' %'; }, punkt = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } });
    function male() {
      U.bezirke.forEach((_, i) => rechne(i)); map.getSource('u-gebiete').setData(sammlung(U.bezirke.flatMap((b, i) => b.ab.map((q, z) => q.f && { type: 'Feature', properties: { b: i, f: lage[i].ohne ? -1 : lage[i].f[z] }, geometry: q.f }).filter(Boolean))));
      map.getSource('u-namen').setData(sammlung(U.bezirke.map((b, i) => punkt(b.m, { n: kurz(b.name), p: lage[i].ohne ? '' : anteil(i), ich: i === ich ? 1 : 0 })))); map.getSource('u-nachbarn').setData(sammlung(U.bezirke[ich].nb.map(([b, c]) => { const i = U.bezirke.findIndex((q) => q.b === b); return punkt(c, { n: name(i), p: anteil(i) }); })));
      for (const [j, i, e] of nachbarn) { const n = e.filter((q) => lage[i].da[q]).length; map.setFeatureState({ source: 'haeuser', id: j }, { f: n === e.length ? 2 : n ? 1 : 0 }); } if (an) H.kopf(); zeigeLegende();
    }

    // ---------------------------------------------------------------- Ebenen. Die Schwelle steckt in den Zoomgrenzen der Ebenen, umschalten muss nichts.
    const grenzen = sammlung(U.bezirke.map((b, i) => ({ type: 'Feature', properties: { b: i }, geometry: { type: 'LineString', coordinates: b.g } }))), q = (data) => ({ type: 'geojson', data }), st = (...z) => ['interpolate', ['linear'], ['zoom'], ...z], rund = { 'line-cap': 'round', 'line-join': 'round' }, innenDrin = [], draussen = [];
    for (const f of U.wege.features) { const l = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates, t = l.map((c) => teile(c, D.rahmen)), m = (c) => ({ type: 'Feature', properties: f.properties, geometry: { type: 'MultiLineString', coordinates: c } }); innenDrin.push(m(t.flatMap((x) => x.i))); draussen.push(m(t.flatMap((x) => x.a))); }
    const [w, s, o, n] = D.rahmen; for (const [id, d] of [['u-flaechen', U.flaechen], ['u-gebiete', LEER], ['u-innen', sammlung(innenDrin)], ['u-aussen', sammlung(draussen)], ['u-grenzen', grenzen], ['u-namen', LEER], ['u-nachbarn', LEER], ['u-schleier', { type: 'Polygon', coordinates: [[[5, 46], [13, 46], [13, 51], [5, 51], [5, 46]], ...U.hof] }], ['u-maske', { type: 'Polygon', coordinates: [[[w, s], [o, s], [o, n], [w, n], [w, s]]] }]]) map.addSource(id, q(d));
    { const k = 24, c = document.createElement('canvas'); c.width = c.height = k; const x = c.getContext('2d'); x.fillStyle = '#e9e6df'; x.fillRect(0, 0, k, k); x.strokeStyle = '#bdb7ab'; x.lineWidth = 3.4; for (const d of [-k, 0, k]) { x.beginPath(); x.moveTo(d - 3, k + 3); x.lineTo(d + k + 3, -3); x.stroke(); } map.addImage('u-schraffur', x.getImageData(0, 0, k, k), { pixelRatio: 3 }); }
    let z0 = 12; const vorher = map.getStyle().layers.filter((l) => !['grund', 'luft', 'grenze', 'grenze-hof'].includes(l.id)).map((l) => [l.id, l.minzoom || 0, l.maxzoom || 24]), neu = [];
    const dazu = (vor, wo, l) => { map.addLayer(l, vor); neu.push([l.id, wo]); }, farbe = ['match', ['get', 'f'], 2, FARBE[2], 1, FARBE[1], FARBE[0]], art = (...a) => ['in', ['get', 'art'], ['literal', a]];
    dazu('flaechen', 'immer', { id: 'u-flaechen', type: 'fill', source: 'u-flaechen', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['match', ['get', 'art'], 'wald', '#cfe0bd', 'wasser', '#a5cfe8', '#e6eed8'], 'fill-opacity': ['match', ['get', 'art'], 'wasser', 1, .62] } });
    dazu('flaechen', 'immer', { id: 'u-fluss', type: 'line', source: 'u-flaechen', filter: ['==', ['geometry-type'], 'LineString'], layout: rund, paint: { 'line-color': '#7fb7d8', 'line-width': st(11, 1.6, 14, 4) } });
    dazu('flaechen', 'nah', { id: 'u-maske', type: 'fill', source: 'u-maske', paint: { 'fill-color': '#fbf9f4', 'fill-antialias': false } });
    dazu('wege', 'weit', { id: 'u-schleier', type: 'fill', source: 'u-schleier', paint: { 'fill-color': '#fff', 'fill-opacity': .5, 'fill-antialias': false } });
    dazu('wege', 'nah', { id: 'u-nachbargebiet', type: 'fill', source: 'u-gebiete', filter: ['all', ['!=', ['get', 'b'], ich], ['>', ['get', 'f'], 0]], paint: { 'fill-color': farbe, 'fill-opacity': st(14, .72, 16, .3) } });
    dazu('wege', 'weit', { id: 'u-gebiet', type: 'fill', source: 'u-gebiete', filter: ['>=', ['get', 'f'], 0], paint: { 'fill-color': farbe } }); dazu('wege', 'weit', { id: 'u-gebiet-naht', type: 'line', source: 'u-gebiete', filter: ['>=', ['get', 'f'], 0], paint: { 'line-color': farbe, 'line-width': .8 } });
    dazu('wege', 'weit', { id: 'u-ohne', type: 'fill', source: 'u-gebiete', filter: ['<', ['get', 'f'], 0], paint: { 'fill-pattern': 'u-schraffur' } });
    for (const [quelle, wo] of [['u-innen', 'weit'], ['u-aussen', 'immer']]) {
      dazu('wege', wo, { id: quelle + '-strasse', type: 'line', source: quelle, filter: art('strasse'), layout: rund, paint: { 'line-color': '#fff', 'line-width': st(11, .5, 13, 1.4, 15, 5), 'line-opacity': .9 } });
      dazu('wege', wo, { id: quelle + '-haupt', type: 'line', source: quelle, filter: art('haupt'), layout: rund, paint: { 'line-color': '#f2c95c', 'line-width': st(11, 1.1, 13, 2.6, 15, 7) } }); dazu('wege', wo, { id: quelle + '-bahn', type: 'line', source: quelle, filter: art('bahn'), paint: { 'line-color': '#8c8c8c', 'line-width': st(11, .8, 14, 1.6), 'line-dasharray': [4, 2] } });
    }
    dazu('grenze', 'immer', { id: 'u-grenzen', type: 'line', source: 'u-grenzen', filter: ['!=', ['get', 'b'], ich], layout: { 'line-join': 'round' }, paint: { 'line-color': '#4b4b4b', 'line-width': st(11, 1.1, 13, 1.8, 17, 3) } });
    const schrift = (gross, klein) => ['format', ['get', 'n'], { 'font-scale': gross }, ['case', ['==', ['get', 'p'], ''], '', ['concat', '\n', ['get', 'p']]], { 'font-scale': klein }];
    dazu(undefined, 'weit', { id: 'u-namen', type: 'symbol', source: 'u-namen', layout: { 'text-field': schrift(1.1, .94), 'text-font': ['Karte Bold'], 'text-size': st(10.6, 12.3, 13, 17), 'text-line-height': 1.05, 'text-allow-overlap': ['step', ['zoom'], false, 10.4, true], 'text-padding': 0 }, paint: { 'text-color': ['case', ['==', ['get', 'ich'], 1], '#000', '#2b2b2b'], 'text-halo-color': '#fffffff2', 'text-halo-width': 1.9 } });
    dazu(undefined, 'nah', { id: 'u-nachbarn', type: 'symbol', source: 'u-nachbarn', layout: { 'text-field': schrift(1, .86), 'text-font': ['Karte Bold'], 'text-size': st(12, 13, 16, 18), 'text-line-height': 1.05, 'text-padding': 4 }, paint: { 'text-color': '#4b4b4b', 'text-halo-color': '#fffffff2', 'text-halo-width': 2 } });

    // ---------------------------------------------------------------- Ausschnitt und Umschalten
    const legende = el('div', { id: 'legende', hidden: true }), knopf = el('button', { id: 'k-alle', type: 'button' }); knopf.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21zM9 3v15.5M15 5.5V21"/></svg><span>Alle</span>'; document.body.insertBefore(legende, document.getElementById('leiste')); document.getElementById('tasten').prepend(knopf);
    const platz = () => { const k = document.getElementById('kopf').getBoundingClientRect(), l = document.getElementById('leiste').getBoundingClientRect(), hoch = innerHeight > innerWidth; return { top: k.bottom + 14, bottom: innerHeight - l.top + (hoch ? 120 : 14), left: 14, right: hoch ? 14 : 84 }; };
    const ecken = (k) => [[k[0], k[1]], [k[2], k[3]]], passt = (k, p) => map.cameraForBounds(ecken(k), { padding: p }).zoom; let an = false;
    function schwelle() {
      const za = passt(alle, platz()), zb = passt(D.bezirk, H.polster(D.bezirk)); z0 = (za + zb) / 2; map.setMinZoom(Math.min(za - .4, 11.5));
      for (const [id, a, b] of vorher) map.setLayerZoomRange(id, Math.max(a, z0), b); for (const [id, wo] of neu) map.setLayerZoomRange(id, wo === 'nah' ? z0 : 0, wo === 'weit' ? z0 : 24); pruefe();
    }
    function pruefe() { const neuAn = map.getZoom() < z0; if (neuAn === an) return; an = neuAn; document.body.classList.toggle('alle', an); knopf.lastElementChild.textContent = an ? 'Bezirk' : 'Alle'; legende.hidden = !an; if (an) { H.zu(); male(); } H.kopf(); }
    const hinaus = () => { H.zu(); male(); map.fitBounds(ecken(alle), { padding: platz(), duration: 700 }); }, hinein = () => { H.zu(); map.fitBounds(ecken(D.bezirk), { padding: H.polster(D.bezirk), duration: 700 }); };
    knopf.onclick = () => (an ? hinein() : hinaus()); map.on('zoom', pruefe); map.on('resize', schwelle); map.setMinZoom(9); { const k = U.bezirke[ich].kasten; map.setMaxBounds([[Math.min(alle[0] - .3, k[0] - .15), Math.min(alle[1] - .16, k[1] - .1)], [alle[2] + .2, alle[3] + .14]]); }
    const feld = (f) => el('i', { style: f === -1 ? 'background:repeating-linear-gradient(135deg,#e9e6df 0 3px,#bdb7ab 3px 5px)' : 'background:' + FARBE[f] });
    function zeigeLegende() { const i = U.bezirke.findIndex(fern); legende.replaceChildren(el('p', {}, ...[[2, 'erledigt'], [1, 'angefangen'], [0, 'offen'], [-1, 'kein Stand']].map(([f, t]) => el('span', {}, feld(f), t))), el('button', { type: 'button', onclick: () => zeige(i) }, `← ${name(i)}: ${anteil(i)}`)); }

    // ---------------------------------------------------------------- Antippen
    const bezirkBei = (p) => U.bezirke.findIndex((b) => innen(p, b.g));
    function zeige(i, p) {
      const b = U.bezirke[i], l = lage[i], n = [0, 1, 2].map((f) => l.f.filter((x) => x === f).length), proz = GS.prozent(l.e, l.g); let strasse = null;
      if (p && !l.ohne) { const z = b.ab.findIndex((a) => a.f && (a.f.type === 'Polygon' ? [a.f.coordinates] : a.f.coordinates).some((r) => innen(p, r[0]))); if (z >= 0) strasse = el('p', { className: l.f[z] === 2 ? 'gut' : '' }, `${b.ab[z].s} ${spanne(b.ab[z].n)}: ${['noch offen', 'angefangen', 'erledigt'][l.f[z]]}`); }
      H.blatt(b.name, [strasse, l.ohne ? [H.satz(`ca. ${GS.zahl(l.g)} Wohneinheiten`), H.satz('Hier ist noch nichts abgehakt. Entweder geht es erst los, oder das Team arbeitet mit der Papierkarte.')] : [el('div', { className: 'lauf', role: 'img', ariaLabel: proz + ' % erledigt' }, el('i', { style: `width:${proz}%` })), H.satz(`✓ ${GS.zahl(l.e)} von ca. ${GS.zahl(l.g)} Wohneinheiten (${proz} %)`), H.leise(`Straßenabschnitte: ${n[2]} erledigt, ${n[1]} angefangen, ${n[0]} offen. Letzter Eintrag: ${GS.wann(l.t)}.`)],
        i === ich ? H.taste('blau', 'Zu meinem Bezirk', hinein) : H.taste('blau', b.name + ' öffnen', () => H.oeffne(b.b))], { art: 'uebersicht' });
    }
    function tippe(ll) { const p = [ll.lng, ll.lat], i = bezirkBei(p); if (i < 0 || (i === ich && !an)) return false; rechne(i); zeige(i, an ? null : p); return true; }
    male(); schwelle();
    return { an: () => an, tippe, male, hinaus, hinein, kopf: () => { const s = lage.reduce((a, l) => [a[0] + l.e, a[1] + l.g], [0, 0]); return { titel: 'Alle Bezirke', text: `✓ ${GS.prozent(s[0], s[1])} % von ca. ${GS.zahl(s[1])} Wohneinheiten`, prozent: GS.prozent(s[0], s[1]) }; } };
  }
  g.UEBERSICHT = { anlegen };
})(window);
