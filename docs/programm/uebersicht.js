// Gesamtkarte: alle Bezirke auf einen Blick, jeweils mit Bearbeitungsstand.
// Es ist dieselbe Karte: Wer weit genug herauszoomt (unter die Schwelle z0) oder „Alle“ antippt, sieht statt Häusern und Häkchen die Gebiete aller Bezirke.
// Darüber, also näher dran, kommen die Häuser aller Bezirke (stadt.js). Daten: daten/uebersicht.json aus skripte/uebersicht.py.
(function (g) {
  'use strict';
  const FARBE = { [-2]: '#b9b6b0', 0: '#eadfcd', 1: '#c6e4b2', 2: '#62b768' }, LEER = { type: 'FeatureCollection', features: [] }, sammlung = (features) => ({ type: 'FeatureCollection', features }), kurz = (n) => n.replace('Bezirk ', ''), spanne = (n) => (n.length > 1 ? `${Math.min(...n)}–${Math.max(...n)}` : n[0]);
  const innen = ([x, y], r) => { let da = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) da = !da; return da; };
  // Stände der anderen Bezirke. Aus der gemeinsamen Datenbank, sparsam: erst die kleine Liste fortschritt (wann hat sich wo etwas geändert?), dann nur, was neu ist.
  // Was einmal da war, liegt auf dem Handy und geht auch ohne Netz; beim Abmelden ist es weg (raeume). Ohne Konten (Tests) zählt nur, was auf diesem Handy selbst abgehakt wurde.
  // H: merke, angemeldet(), fortschritte() -> {Bezirk: {t, e, g}}, lies(Bezirk) -> {t, d} oder null
  function staende(H, bezirke) {
    const abl = (b) => `gelbe-saecke/${b}/2`, ZEIT = 'gelbe-saecke/alle/2/verein', gelesen = new Map(), vereint = new Map(), karte = new Map(bezirke.map((b) => [b.b, { kennung: b.b, rahmen: b.rahmen, abschnitte: b.ab.map((q) => ({ s: q.s, n: q.n, w: q.w, o: [], g: [] })), probleme: [] }]));
    const lies = (ort, f) => { const t = H.merke(ort), ab = GS.beginn(), k = gelesen.get(ort); if (k && k.t === t && k.ab === ab) return k.w; let w = null; try { w = t ? f(JSON.parse(t)) : null; } catch (e) { /* unlesbar: wie nichts */ } gelesen.set(ort, { t, ab, w }); return w; };      // ab: Beginnt eine neue Saison, zählen die alten Häkchen auch hier nicht mehr
    const leer = GS.leer(), hier = (ort) => lies(ort, (j) => (j.v === 2 ? GS.saison({ h: j.h || {}, a: j.a || {}, p: j.p || {}, ...(j.alt ? { alt: j.alt } : {}) }) : null));
    // f 2: der ganze Stand. Bis Januar 2027 lagen hier nur die Häkchen, die werden beim nächsten Mal neu geholt.
    const dort = (b) => lies(abl(b) + '/verein/blick', (j) => { let s = leer; try { s = GS.lesen(j.d, karte.get(b), true); } catch (e) { /* neuere Fassung */ } return { t: j.f === 2 ? j.t : 0, s }; });
    // Was auf diesem Handy schon abgehakt, aber noch nicht übertragen ist, zählt mit
    function stand(b) {
      if (!H.angemeldet()) return hier(abl(b)) || leer; const x = hier(abl(b) + '/verein'), y = dort(b), k = vereint.get(b); if (!x || !y) return x || (y && y.s) || leer;
      if (k && k.x === x && k.y === y) return k.s; const s = GS.zusammen(x, y.s); vereint.set(b, { x, y, s }); return s;
    }
    const raeume = () => { if (!H.angemeldet()) for (const ort of [ZEIT, ...bezirke.map((b) => abl(b.b) + '/verein/blick')]) H.merke(ort, null); }; raeume();
    let laeuft = null, netz = true; const gefragt = new Map();      // gefragt: wann zuletzt nach diesem Bezirk gesehen wurde
    async function neues(welche) {
      const f = await H.fortschritte(); for (const b of welche) gefragt.set(b, Date.now()); const faellig = welche.filter((b) => f[b] && f[b].t > ((dort(b) || {}).t || 0)); let n = 0;
      await Promise.all(faellig.map(async (b) => { const r = await H.lies(b); if (!r || typeof r.d !== 'string' || !H.angemeldet()) return; H.merke(abl(b) + '/verein/blick', JSON.stringify({ t: r.t, f: 2, d: r.d })); n++; }));
      if (H.angemeldet()) H.merke(ZEIT, String(GS.jetzt())); return n;
    }
    // -> true, wenn es etwas Neues zu zeichnen gibt
    const hole = (welche) => (laeuft = (laeuft || Promise.resolve()).then(async () => { if (!H.angemeldet()) return false; const war = netz; try { const n = await neues(welche); netz = true; return n > 0 || !war; } catch (e) { netz = false; return war; } }));
    return { stand, hole, raeume, frisch: (b, ms) => Date.now() - (gefragt.get(b) || 0) < ms, zeit: () => +H.merke(ZEIT) || 0, netz: () => netz };
  }

  // H: was die Karte beisteuert (app.js): map, D, kennung, eigen() = Stand des offenen Bezirks, el, taste, satz, leise, blatt, zu, frischen, oeffne, polster, kopf, meldet(b) = darf diesen Bezirk auf einmal als erledigt melden,
  // gesperrt(b) = {grund} oder null, frei(b) = hat noch keine Leitung, leitung(b) = wer leitet, als Text, kisten(b) = gemeldete Kisten, team(b) öffnet die Seite des Teams, probe = erfundene Stände; dazu, was staende() und stadt.js brauchen
  async function anlegen(H) {
    const { map, D, kennung, el } = H, hol = async (d) => { const r = await fetch(`daten/${d}.json?f=${H.fassung}`); if (!r.ok) throw new Error(d); return r.json(); };
    const U = await hol('uebersicht'), nr = (b) => U.bezirke.findIndex((q) => q.b === b), ich = nr(kennung), name = (i) => U.bezirke[i].name;
    for (const b of U.bezirke) { b.e = b.ab.flatMap((q, z) => q.n.map((n, j) => ({ k: q.s + '|' + n, w: q.w[j], z }))); b.kasten = b.g.reduce((k, p) => [Math.min(k[0], p[0]), Math.min(k[1], p[1]), Math.max(k[2], p[0]), Math.max(k[3], p[1])], [180, 90, -180, -90]); }
    const fern = (b) => b.b === 'sulzau', ecken = (k) => [[k[0], k[1]], [k[2], k[3]]], alle = U.bezirke.filter((b) => !fern(b)).reduce((k, b) => [Math.min(k[0], b.kasten[0]), Math.min(k[1], b.kasten[1]), Math.max(k[2], b.kasten[2]), Math.max(k[3], b.kasten[3])], [180, 90, -180, -90]);

    // ---------------------------------------------------------------- Stand je Bezirk: wie viele Wohneinheiten, welche Abschnitte
    const bezirkBei = (p) => U.bezirke.findIndex((b) => innen(p, b.g));
    let stadt = null; const lage = [], S = staende(H, U.bezirke), andere = U.bezirke.map((b) => b.b).filter((b) => b !== kennung), nebenan = U.bezirke[ich].nb.map(([b]) => b), allein = () => !H.probe && !H.angemeldet();      // allein: ohne Konto, die anderen Teams sind nicht zu sehen
    function rechne(i) {
      const b = U.bezirke[i], { h } = i === ich ? H.eigen() : S.stand(b.b), ab = b.ab.map(() => [0, 0]); let e = 0, t = 0, n = 0; for (const q of b.e) { const v = h[q.k]; ab[q.z][1]++; if (v) t = Math.max(t, v[1]); if (v && v[0]) { n++; ab[q.z][0]++; e += q.w; } }
      lage[i] = { zu: H.gesperrt(b.b), e, g: b.w, t, f: ab.map(([x, n]) => (x === n ? 2 : x ? 1 : 0)), ohne: !n };
    }
    // Wo die Namen aus der Nähe stehen: bei den Nachbarn an der Grenze des offenen Bezirks, bei den übrigen in ihrer Mitte. Ist das nicht im Bild oder steht dort eine rote Nummer oder ein „bis“-Schild, dann am nächsten
    // freien Platz im sichtbaren Teil des Bezirks. Von ganz nah bleiben sie, wo sie sind; dafür stehen sie dann auch an den anderen Grenzen (weitere), aber nie zweimal dicht beieinander.
    let namen = [], weitere = []; const kante = (id, seite) => document.getElementById(id).getBoundingClientRect()[seite], dicht = (c, d) => Math.hypot((c[0] - d[0]) * 73800, (c[1] - d[1]) * 111200) < 450, stellen = U.bezirke.flatMap((b, i) => (i === ich ? [] : [[i, b.m], ...b.nb.filter(([k]) => k !== kennung).map(([k, c]) => [nr(k), c])]));
    function verteile() {
      const o = kante('kopf', 'bottom'), u = kante('leiste', 'top'), z = map.getZoom(), gross = 13 + 5 * Math.max(0, Math.min(1, (z - 12) / 4)), voll = ['tasten', 'blick', 'quelle'].map((id) => document.getElementById(id)).filter((e) => e && e.offsetHeight).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), um = (q, w, h) => [q.x - w, q.y - h, q.x + w, q.y + h];
      for (const [x, y, bis] of [...H.nummern(), ...(stadt ? stadt.nummern() : [])]) if (z >= (bis ? 14 : H.abNummer)) { const q = map.project([x, y]); voll.push(bis ? [q.x - 24, q.y - 28, q.x + 24, q.y] : um(q, 15, 15)); } const schild = (i, c) => um(map.project(c), name(i).length * gross * .27, gross * 1.1 + 3), frei = (i, c) => { const k = schild(i, c); return k[0] > 4 && k[2] < innerWidth - 4 && k[1] > o + 4 && k[3] < u - 4 && !voll.some((r) => r[0] < k[2] && r[2] > k[0] && r[1] < k[3] && r[3] > k[1]); };
      let raster = null; const sichtbar = (i) => { if (!raster) { raster = new Map(); for (let y = o + 20; y < u - 10; y += 14) for (let x = 20; x < innerWidth - 10; x += 14) { const c = map.unproject([x, y]).toArray(), j = bezirkBei(c); if (!raster.has(j)) raster.set(j, []); raster.get(j).push({ x, y, c }); } } return raster.get(i) || []; };
      const suche = (i, wunsch) => {
        const war = namen.find(([j, c]) => j === i && frei(i, c)); if (war) return [war[1]]; const r = sichtbar(i); if (r.length < 30) return null; const q = wunsch.map((c) => map.project(c)).find((p) => p.x > 0 && p.x < innerWidth && p.y > o && p.y < u) || { x: r.reduce((a, p) => a + p.x, 0) / r.length, y: r.reduce((a, p) => a + p.y, 0) / r.length }, weit = (p) => Math.hypot(p.x - q.x, p.y - q.y);
        const p = r.filter((p) => frei(i, p.c)).sort((a, b) => weit(a) - weit(b))[0]; return p && [p.c];
      };
      const neu = []; U.bezirke.forEach((b, i) => { if (i === ich) return; const g = U.bezirke[ich].nb.filter(([k]) => k === b.b).map(([, c]) => c), da = g.filter((c) => frei(i, c)), platz = da.length ? da : frei(i, b.m) ? [b.m] : z < 15 && suche(i, [...g, b.m]); for (const c of platz || (g.length ? g : [b.m])) { neu.push([i, c, !!platz]); voll.push(schild(i, c)); } });
      if (neu.length === namen.length && neu.every((q, j) => q.every((x, k) => x === namen[j][k]))) return false; namen = neu; weitere = []; for (const [i, c] of stellen) if (![...namen, ...weitere].some(([j, d]) => j === i && dicht(c, d))) weitere.push([i, c]); return true;
    }
    const anteil = (i) => { const l = lage[i]; return l.zu ? 'gesperrt' : l.ohne ? 'kein Stand' : l.f.every((f) => f === 2) ? 'fertig' : GS.prozent(l.e, l.g) + ' %'; }, punkt = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } });
    function male() {
      U.bezirke.forEach((_, i) => rechne(i)); map.getSource('u-gebiete').setData(sammlung(U.bezirke.flatMap((b, i) => b.ab.map((q, z) => q.f && { type: 'Feature', properties: { b: i, f: lage[i].zu ? -2 : lage[i].ohne ? -1 : lage[i].f[z] }, geometry: q.f }).filter(Boolean))));
      map.getSource('u-namen').setData(sammlung(U.bezirke.map((b, i) => punkt(b.m, { n: kurz(b.name), p: lage[i].ohne && !lage[i].zu ? '' : anteil(i), ...(sucht(i) ? { frei: lage[i].ohne ? 'frei' : ' · frei' } : {}), ich: i === ich ? 1 : 0, b: i }))));
      gezeigt = zeichen(); verteile(); beschrifte(); if (an) H.kopf(); zeigeLegende(); if (stadt) stadt.male();
    }
    // frei: hier fehlt noch eine Leitung und es gibt noch etwas zu tun. zeichen: woran sich die Gesamtkarte erneuern muss, auch wenn sich an den Häkchen nichts getan hat
    let gezeigt = ''; const sucht = (i) => H.frei(U.bezirke[i].b) && !lage[i].zu && !lage[i].f.every((f) => f === 2), zeichen = () => JSON.stringify([GS.beginn(), U.bezirke.map((b) => [!!H.gesperrt(b.b), H.frei(b.b)])]);
    const ordne = () => { if (!an && verteile()) beschrifte(); };
    function beschrifte() { const schild = ([i, c, fest]) => punkt(c, { n: name(i), p: anteil(i), fest: !!fest }); map.getSource('u-nachbarn').setData(sammlung(namen.map(schild))); map.getSource('u-grenznamen').setData(sammlung(weitere.map(schild))); }

    // ---------------------------------------------------------------- Ebenen. Die Schwelle steckt in den Zoomgrenzen der Ebenen, umschalten muss nichts.
    const grenzen = sammlung(U.bezirke.map((b, i) => ({ type: 'Feature', properties: { b: i }, geometry: { type: 'LineString', coordinates: b.g } }))), q = (data) => ({ type: 'geojson', data }), st = (...z) => ['interpolate', ['linear'], ['zoom'], ...z], rund = { 'line-cap': 'round', 'line-join': 'round' }, ausser = [[5, 46], [13, 46], [13, 51], [5, 51], [5, 46]];
    for (const [id, d] of [['u-flaechen', U.flaechen], ['u-gebiete', LEER], ['u-wege', U.wege], ['u-grenzen', grenzen], ['u-namen', LEER], ['u-nachbarn', LEER], ['u-grenznamen', LEER], ['u-schleier', { type: 'Polygon', coordinates: [ausser, ...U.hof] }]]) map.addSource(id, q(d)); map.addSource('u-maske', { ...q(LEER), tolerance: 0 });
    // Blass: das Niemandsland und, nur leicht, die anderen Bezirke. So hebt sich der offene Bezirk ab, und überall lässt sich alles lesen.
    map.getSource('blass').setData(sammlung([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ausser, ...U.hof] } }, ...U.bezirke.flatMap((b, i) => (i === ich ? [] : [{ type: 'Feature', properties: { b: i }, geometry: { type: 'Polygon', coordinates: [b.g] } }]))]));
    { const k = 24, c = document.createElement('canvas'); c.width = c.height = k; const x = c.getContext('2d'); x.fillStyle = '#e9e6df'; x.fillRect(0, 0, k, k); x.strokeStyle = '#bdb7ab'; x.lineWidth = 3.4; for (const d of [-k, 0, k]) { x.beginPath(); x.moveTo(d - 3, k + 3); x.lineTo(d + k + 3, -3); x.stroke(); } map.addImage('u-schraffur', x.getImageData(0, 0, k, k), { pixelRatio: 3 }); }
    let z0 = 12; const vorher = map.getStyle().layers.filter((l) => !['grund', 'luft', 'grenze', 'grenze-hof'].includes(l.id)).map((l) => [l.id, l.minzoom || 0, l.maxzoom || 24]), neu = [];
    const dazu = (vor, wo, l) => { map.addLayer(l, vor); neu.push([l.id, wo]); }, farbe = ['match', ['get', 'f'], 2, FARBE[2], 1, FARBE[1], FARBE[0]], art = (...a) => ['in', ['get', 'art'], ['literal', a]];
    dazu('flaechen', 'immer', { id: 'u-flaechen', type: 'fill', source: 'u-flaechen', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['match', ['get', 'art'], 'wald', '#cfe0bd', 'wasser', '#a5cfe8', '#e6eed8'], 'fill-opacity': ['match', ['get', 'art'], 'wasser', 1, .62] } });
    dazu('flaechen', 'immer', { id: 'u-fluss', type: 'line', source: 'u-flaechen', filter: ['==', ['geometry-type'], 'LineString'], layout: rund, paint: { 'line-color': '#7fb7d8', 'line-width': st(11, 1.6, 14, 4) } });
    dazu('flaechen', 'weit', { id: 'u-schleier', type: 'fill', source: 'u-schleier', paint: { 'fill-color': '#fff', 'fill-opacity': .5, 'fill-antialias': false } });
    dazu('flaechen', 'nah', { id: 'u-nachbargebiet', type: 'fill', source: 'u-gebiete', filter: ['all', ['!=', ['get', 'b'], ich], ['>', ['get', 'f'], 0]], paint: { 'fill-color': farbe, 'fill-opacity': st(14, .72, 16, .3) } });
    dazu('flaechen', 'weit', { id: 'u-gebiet', type: 'fill', source: 'u-gebiete', filter: ['>=', ['get', 'f'], 0], paint: { 'fill-color': farbe } }); dazu('flaechen', 'weit', { id: 'u-gebiet-naht', type: 'line', source: 'u-gebiete', filter: ['>=', ['get', 'f'], 0], paint: { 'line-color': farbe, 'line-width': .8 } });
    dazu('flaechen', 'weit', { id: 'u-ohne', type: 'fill', source: 'u-gebiete', filter: ['==', ['get', 'f'], -1], paint: { 'fill-pattern': 'u-schraffur' } });
    dazu('flaechen', 'weit', { id: 'u-gesperrt', type: 'fill', source: 'u-gebiete', filter: ['==', ['get', 'f'], -2], paint: { 'fill-color': FARBE[-2] } }); dazu('flaechen', 'weit', { id: 'u-gesperrt-naht', type: 'line', source: 'u-gebiete', filter: ['==', ['get', 'f'], -2], paint: { 'line-color': FARBE[-2], 'line-width': .8 } });
    dazu('flaechen', 'immer', { id: 'u-strasse', type: 'line', source: 'u-wege', filter: art('strasse'), layout: rund, paint: { 'line-color': '#fff', 'line-width': st(11, .5, 13, 1.4, 15, 5), 'line-opacity': .9 } });
    dazu('flaechen', 'immer', { id: 'u-haupt', type: 'line', source: 'u-wege', filter: art('haupt'), layout: rund, paint: { 'line-color': '#f2c95c', 'line-width': st(11, 1.1, 13, 2.6, 15, 7) } }); dazu('flaechen', 'immer', { id: 'u-bahn', type: 'line', source: 'u-wege', filter: art('bahn'), paint: { 'line-color': '#8c8c8c', 'line-width': st(11, .8, 14, 1.6), 'line-dasharray': [4, 2] } });
    dazu('flaechen', 'nah', { id: 'u-maske', type: 'fill', source: 'u-maske', paint: { 'fill-color': '#fbf9f4', 'fill-antialias': false } });      // deckt alles Grobe zu, wo das genaue Stück da ist (stadt.js)
    dazu('grenze', 'immer', { id: 'u-grenzen', type: 'line', source: 'u-grenzen', filter: ['!=', ['get', 'b'], ich], layout: { 'line-join': 'round' }, paint: { 'line-color': '#4b4b4b', 'line-width': st(11, 1.1, 13, 1.8, 17, 3) } });
    const schrift = (gross, klein) => ['format', ['get', 'n'], { 'font-scale': gross }, ['case', ['==', ['get', 'p'], ''], '', ['concat', '\n', ['get', 'p']]], { 'font-scale': klein }];
    const mitFrei = [...schrift(1.1, .94), ['case', ['has', 'frei'], ['concat', ['case', ['==', ['get', 'p'], ''], '\n', ''], ['get', 'frei']], ''], { 'font-scale': .94, 'text-color': '#b5101d' }];
    dazu(undefined, 'weit', { id: 'u-namen', type: 'symbol', source: 'u-namen', layout: { 'text-field': mitFrei, 'text-font': ['Karte Bold'], 'text-size': st(10.6, 12.3, 13, 17), 'text-line-height': 1.05, 'text-allow-overlap': ['step', ['zoom'], false, 10.4, true], 'text-padding': 0 }, paint: { 'text-color': ['case', ['==', ['get', 'ich'], 1], '#000', '#2b2b2b'], 'text-halo-color': '#fffffff2', 'text-halo-width': 1.9 } });
    // Die Namen aus der Nähe weichen den roten Nummern aus, statt sie zu verdecken. fest: Der Platz ist geprüft frei (verteile), dann bleibt der Name genau dort und geht vor
    for (const [id, ab, bis] of [['u-grenznamen', 14.6, 17], ['u-nachbarn', 0, 24]]) dazu('f-marken-weitere', [ab, bis], { id, type: 'symbol', source: id, layout: { 'text-field': schrift(1, .86), 'text-font': ['Karte Bold'], 'text-size': st(12, 13, 16, 18), 'text-line-height': 1.05, 'text-padding': 2, 'symbol-sort-key': ['case', ['get', 'fest'], 0, 1], 'text-variable-anchor-offset': ['case', ['get', 'fest'], ['literal', ['center', [0, 0]]], ['literal', ['center', [0, 0], 'top', [0, 1.4], 'bottom', [0, -1.4], 'left', [1.4, 0], 'right', [-1.4, 0]]]], 'text-justify': 'center' }, paint: { 'text-color': '#4b4b4b', 'text-halo-color': '#fffffff2', 'text-halo-width': 2 } });

    // ---------------------------------------------------------------- Ausschnitt und Umschalten
    const legende = el('div', { id: 'legende', hidden: true }), knopf = el('button', { id: 'k-alle', type: 'button' }); knopf.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21zM9 3v15.5M15 5.5V21"/></svg><span>Alle</span>'; document.body.insertBefore(legende, document.getElementById('leiste')); document.getElementById('tasten').prepend(knopf);
    const platz = () => { const k = document.getElementById('kopf').getBoundingClientRect(), l = document.getElementById('leiste').getBoundingClientRect(), hoch = innerHeight > innerWidth; return { top: k.bottom + 14, bottom: innerHeight - l.top + (hoch ? 120 : 14), left: 14, right: hoch ? 14 : 84 }; };
    // Auf demselben Bildschirm immer dieselbe Schwelle, egal welcher Bezirk offen ist, und jeder Bezirk passt als Ganzes noch in die nahe Karte
    const passt = (k, p) => map.cameraForBounds(ecken(k), { padding: p }).zoom; let an = false;
    function schwelle() {
      const za = passt(alle, platz()), zb = Math.min(...U.bezirke.map((b) => passt(b.kasten, H.polster(b.kasten)))); z0 = (za + zb) / 2; map.setMinZoom(Math.min(za - .4, 11.5));
      for (const [id, a, b] of vorher) map.setLayerZoomRange(id, Math.max(a, z0), b); for (const [id, wo] of neu) map.setLayerZoomRange(id, wo === 'nah' ? z0 : wo[1] > 1 ? Math.max(z0, wo[0]) : 0, wo === 'weit' ? z0 : wo[1] > 1 ? wo[1] : 24); pruefe();
    }
    function pruefe() { const neuAn = map.getZoom() < z0; if (neuAn === an) return; an = neuAn; document.body.classList.toggle('alle', an); knopf.lastElementChild.textContent = an ? 'Bezirk' : 'Alle'; legende.hidden = !an; if (an) { H.zu(); male(); hole(); } H.kopf(); }
    // Neues holen: in der Gesamtkarte von allen, sonst von den Nachbarn und allem, was aus der Nähe zu sehen war
    let wecker = null, zuletzt = 0; const TAKT = 180000, sichtbar = () => document.visibilityState === 'visible';
    function hole() { clearTimeout(wecker); if (!H.angemeldet()) return Promise.resolve(); zuletzt = Date.now(); return S.hole(an || !stadt ? andere : [...new Set([...nebenan, ...stadt.geladen()])]).then((neu) => { if (neu) { male(); H.frischen(); } else zeigeLegende(); }).finally(() => { clearTimeout(wecker); if (sichtbar()) wecker = setTimeout(hole, TAKT); }); }
    document.addEventListener('visibilitychange', () => { if (!sichtbar()) clearTimeout(wecker); else if (Date.now() - zuletzt > TAKT) hole(); }); window.addEventListener('online', hole);
    let warDa = H.angemeldet(); const wechsel = () => { if (H.angemeldet() === warDa) { if (zeichen() !== gezeigt) male(); return; } warDa = !warDa; S.raeume(); male(); hole(); };      // an- oder abgemeldet
    const hinaus = () => { H.zu(); male(); map.fitBounds(ecken(alle), { padding: platz(), duration: 700 }); }, hinein = () => { H.zu(); map.fitBounds(ecken(D.bezirk), { padding: H.polster(D.bezirk), duration: 700 }); };
    const heran = (i) => { H.zu(); const k = U.bezirke[i].kasten, c = map.cameraForBounds(ecken(k), { padding: H.polster(k, true) }); map.easeTo({ center: c.center, zoom: Math.max(c.zoom, z0 + .3), duration: 700 }); stadt.ziel(i); };      // einen anderen Bezirk aus der Nähe ansehen, ohne ihn zu öffnen
    knopf.onclick = () => (an ? hinein() : hinaus()); map.on('zoom', pruefe); map.on('moveend', () => { if (!stadt) ordne(); }); map.on('resize', schwelle); map.setMinZoom(9); { const k = U.bezirke[ich].kasten; map.setMaxBounds([[Math.min(alle[0] - .3, k[0] - .15), Math.min(alle[1] - .16, k[1] - .1)], [alle[2] + .2, alle[3] + .14]]); }
    const feld = (f) => el('i', { style: f === -1 ? 'background:repeating-linear-gradient(135deg,#e9e6df 0 3px,#bdb7ab 3px 5px)' : 'background:' + FARBE[f] });
    function zeigeLegende() { const i = U.bezirke.findIndex(fern); legende.replaceChildren(el('p', {}, ...[[2, 'erledigt'], [1, 'angefangen'], [0, 'offen'], [-1, 'kein Stand'], ...(lage.some((l) => l.zu) ? [[-2, 'gesperrt']] : [])].map(([f, t]) => el('span', {}, feld(f), t)), lage.some((_, j) => sucht(j)) ? el('span', {}, el('b', {}, 'frei'), 'ohne Leitung') : ''), el('button', { type: 'button', onclick: () => zeige(i) }, `← ${name(i)}: ${anteil(i)}`), allein() ? el('small', {}, 'Nur, was auf diesem Handy steht') : H.angemeldet() ? el('small', {}, `${S.netz() ? '' : 'Gerade keine Verbindung. '}Stand: ${S.zeit() ? GS.wann(S.zeit()) : 'wird geladen …'}`) : ''); }

    // ---------------------------------------------------------------- Antippen
    function zeige(i, p) {
      const b = U.bezirke[i], l = lage[i], n = [0, 1, 2].map((f) => l.f.filter((x) => x === f).length), proz = GS.prozent(l.e, l.g); let strasse = null;
      if (p && !l.ohne) { const z = b.ab.findIndex((a) => a.f && (a.f.type === 'Polygon' ? [a.f.coordinates] : a.f.coordinates).some((r) => innen(p, r[0]))); if (z >= 0) strasse = el('p', { className: l.f[z] === 2 ? 'gut' : '' }, `${b.ab[z].s} ${spanne(b.ab[z].n)}: ${['noch offen', 'angefangen', 'erledigt'][l.f[z]]}`); }
      const k = H.kisten(b.b), wer = H.angemeldet() ? H.leise([sucht(i) ? 'Hier fehlt noch eine Leitung' : H.leitung(b.b), k ? `${GS.zahl(k)} Kiste${k === 1 ? '' : 'n'} gemeldet` : ''].filter(Boolean).join(' · ') + '.') : null;
      H.blatt(b.name, [l.zu ? null : strasse, l.zu ? [H.satz(`Gesperrt${l.zu.grund ? ': ' + l.zu.grund : ''}.`), H.leise(`Hier hakt gerade niemand etwas ab. Die ca. ${GS.zahl(l.g)} Wohneinheiten zählen im Gesamtstand nicht mit.`)] : l.ohne ? [H.satz(`ca. ${GS.zahl(l.g)} Wohneinheiten`), H.satz('Hier ist noch nichts abgehakt. Entweder geht es erst los, oder das Team arbeitet mit der Papierkarte.')] : [el('div', { className: 'lauf', role: 'img', ariaLabel: proz + ' % erledigt' }, el('i', { style: `width:${proz}%` })), H.satz(`✓ ${GS.zahl(l.e)} von ca. ${GS.zahl(l.g)} Wohneinheiten (${proz} %)`), H.leise(`Straßenabschnitte: ${n[2]} erledigt, ${n[1]} angefangen, ${n[0]} offen. Letzter Eintrag: ${GS.wann(l.t)}.`)], wer,
        H.angemeldet() && H.meldet(b.b) && !l.f.every((x) => x === 2) ? H.leise('Mit der Papierkarte fertig? Unter „Team“ beim Bezirk lässt sich alles auf einmal melden.') : null,
        i === ich ? H.taste('blau', 'Zu meinem Bezirk', hinein) : H.taste('blau', b.name + ' öffnen', () => H.oeffne(b.b, an ? undefined : {})), H.angemeldet() ? H.taste('rand', 'Zum Team', () => H.team(b.b)) : null, i !== ich && an ? H.taste('rand', 'Hineinzoomen', () => heran(i)) : null], { art: 'uebersicht' });
    }
    // In der Gesamtkarte zählt zuerst der Name: Viele sind größer als ihr Bezirk und ragen über die Grenze
    const nameBei = (ll, rand) => { const q = map.project(ll), f = an && map.queryRenderedFeatures([[q.x - rand, q.y - rand], [q.x + rand, q.y + rand]], { layers: ['u-namen'] })[0]; return f ? f.properties.b : -1; };
    function tippe(ll) { const p = [ll.lng, ll.lat], i = [() => nameBei(ll, 1), () => bezirkBei(p), () => nameBei(ll, 12)].reduce((i, f) => (i < 0 ? f() : i), -1); if (i < 0 || (i === ich && !an)) return false; rechne(i); zeige(i, an ? null : p); return true; }
    male(); schwelle(); let nachsehen = 0;
    stadt = STADT({ ...H, U, ich, hol, ordne, stand: S.stand, anteil: (i) => anteil(i), nah: () => !an, bezirkBei, haeuser: D.nummern.features.filter((f) => f.properties.r === 0).map((f) => f.geometry.coordinates), frisch: (b) => { if (!S.frisch(b, TAKT)) { clearTimeout(nachsehen); nachsehen = setTimeout(hole, 300); } } }); hole();
    return { an: () => an, einheiten: (b) => (U.bezirke[nr(b)] || {}).w || 0, tippe, male, hole, wechsel, hinaus, hinein, fremd: () => stadt.fremd(), treffer: stadt.treffer, schild: stadt.schild, strasse: stadt.strasse, stelle: stadt.stelle, problemBei: stadt.problemBei, umfeld: stadt.umfeld, kopf: () => { if (allein()) return { titel: 'Alle Bezirke', text: `ca. ${GS.zahl(U.bezirke.reduce((a, b) => a + b.w, 0))} Wohneinheiten`, prozent: 0 }; const s = lage.filter((l) => !l.zu).reduce((a, l) => [a[0] + l.e, a[1] + l.g], [0, 0]); return { titel: 'Alle Bezirke', text: `✓ ${GS.prozent(s[0], s[1])} % von ca. ${GS.zahl(s[1])} Wohneinheiten`, prozent: GS.prozent(s[0], s[1]) }; } };
  }
  g.UEBERSICHT = { anlegen };
})(window);
