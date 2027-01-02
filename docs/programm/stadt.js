// Nah dran sieht die Karte überall gleich aus: Häuser, Hausnummern, Wege, Problemstellen und Bearbeitungsstand aller Bezirke, egal welcher offen ist.
// Jeder Bezirk bringt dafür sein Stück der Stadt mit (daten/bezirk-<Kennung>.json, Zuschnitt: skripte/teilung.py). Geladen wird, was zu sehen ist, das Nächste zuerst,
// danach im Hintergrund die Nachbarn: So geht die Umgebung des offenen Bezirks auch ohne Netz. Solange ein Stück fehlt, steht dort die grobe Karte (uebersicht.js).
// Ändern lässt sich nur der offene Bezirk (app.js), die anderen sind hier zum Nachsehen.
(function (g) {
  'use strict';
  const JE = 100000, ZUGLEICH = 3, WIEDER = 15000, PAUSE = 500, SAMMELN = 1500;      // JE: Platz für die Nummern der Objekte eines Bezirks auf der Karte, WIEDER: Pause nach einem Fehlschlag, PAUSE: zwischen zwei Nachbarn im Hintergrund, SAMMELN: so lange wartet ein Stück höchstens auf die übrigen im Bild (ms)
  const QUELLEN = { flaechen: 'flaechen', wege: 'wege', haeuser: 'haeuser', nummern: 'nummern', namen: 'strassennamen', orte: 'orte', gruppen: 'gruppen' }, sammlung = (features) => ({ type: 'FeatureCollection', features });
  const { innen } = FORM, drin = ([x, y], [w, s, o, n]) => x >= w && x <= o && y >= s && y <= n, seite = (a, b, p) => Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), kreuzt = (a, b, c, d) => seite(a, b, c) !== seite(a, b, d) && seite(c, d, a) !== seite(c, d, b);
  // Berührt ein Stück t (eine oder mehrere Flächen) das Rechteck r?
  function beruehrt(t, r) {
    const [w, s, o, n] = r, e = [[w, s], [o, s], [o, n], [w, n]];
    return t.some(([l]) => l.some((p) => drin(p, r)) || e.some((p) => innen(p, l)) || l.some((p, i) => i && e.some((q, k) => kreuzt(l[i - 1], p, q, e[(k + 1) % 4]))));
  }
  const weit = (t, c) => (t.some(([l]) => innen(c, l)) ? 0 : t.reduce((m, [l]) => l.reduce((v, p) => Math.min(v, Math.hypot((p[0] - c[0]) * .66, p[1] - c[1])), m), Infinity));

  // H: von uebersicht.js map, U (uebersicht.json), ich (offener Bezirk), hol(Datei), stand(b), anteil(i), nah() = nah genug für Einzelheiten, frisch(b) = Stand nachsehen; von app.js die Zeichenhilfen für einen Bezirk K mit Maßen M
  g.STADT = function (H) {
    const { map, U, ich, el, satz, leise, taste } = H, X = [], laeuft = new Set(), bereit = new Map(), pech = new Map(), bez = (i) => U.bezirke[i], alle = U.bezirke.map((_, i) => i), nebenan = [...new Set(bez(ich).nb.map(([b]) => U.bezirke.findIndex((q) => q.b === b)))]; let ruhe = false, sammler = 0, baut = false;

    // ---------------------------------------------------------------- Laden
    const rand = (id, seite) => document.getElementById(id).getBoundingClientRect()[seite], oben = () => rand('kopf', 'bottom'), unten = () => rand('leiste', 'top');      // dazwischen ist die Karte zu sehen
    const sicht = () => { const a = map.unproject([-20, unten() + 20]), b = map.unproject([innerWidth + 20, oben() - 20]); return [a.lng, a.lat, b.lng, b.lat]; }, fehlt = (i) => i !== ich && !X[i] && !laeuft.has(i) && !bereit.has(i) && !(pech.get(i) > Date.now());
    const zuSehen = () => { const r = sicht(), c = map.getCenter().toArray(); return alle.filter((i) => beruehrt(bez(i).t, r)).map((i) => [weit(bez(i).t, c), i]).sort((p, q) => p[0] - q[0]).map(([, i]) => i); };
    function nachladen() {
      if (H.nah()) for (const i of zuSehen().filter(fehlt)) { if (laeuft.size >= ZUGLEICH) return; lade(i); }
      const i = ruhe && !laeuft.size && document.visibilityState === 'visible' ? nebenan.find(fehlt) : undefined; if (i !== undefined) lade(i);
    }
    async function lade(i) {
      laeuft.add(i); blick();
      try { const K = await H.hol('bezirk-' + bez(i).b); if (K.fassung !== U.fassung) throw new Error('Fassung'); bereit.set(i, K); pech.delete(i); } catch (e) { pech.set(i, Date.now() + WIEDER); setTimeout(nachladen, WIEDER + 50); }
      laeuft.delete(i); if (ruhe) setTimeout(nachladen, H.nah() && zuSehen().some(fehlt) ? 0 : PAUSE); else nachladen(); sammle(); blick();
    }
    // Das Stück in der Bildmitte kommt sofort auf die Karte, die übrigen gemeinsam: Für jedes einzelne müsste sie sonst alles im Bild neu zeichnen
    function sammle() {
      if (!bereit.size || baut) return; const l = H.nah() ? zuSehen() : [];
      if (!bereit.has(l[0]) && l.some((i) => laeuft.has(i) || fehlt(i))) { if (!sammler) sammler = setTimeout(haengeEin, SAMMELN); } else haengeEin();
    }
    // In kleinen Schritten: Nach 16 ms Rechnen kommt erst wieder jede Berührung zum Zug
    async function haengeEin() {
      clearTimeout(sammler); sammler = 0; if (baut) return; baut = true; const l = [...bereit].map(([i, K]) => ({ i, K, haus: [] })), luft = () => (performance.now() - t < 16 ? null : new Promise((ok) => setTimeout(() => { t = performance.now(); ok(); }))); let t = performance.now();
      try {
        for (const x of l) { x.M = H.vermessen(x.K, (x.i + 1) * JE); await luft(); } for (const q in QUELLEN) { const add = l.flatMap((x) => x.K[QUELLEN[q]].features); if (add.length) { map.getSource(q).updateData({ add }); await luft(); } }
        for (const x of l) { rechne(x); X[x.i] = x; await luft(); } zeichne(); decke(); H.ordne(); for (const x of l) H.frisch(bez(x.i).b);
      } catch (e) { console.warn('Stück', e); for (const x of l) pech.set(x.i, Date.now() + WIEDER); setTimeout(nachladen, WIEDER + 50); }
      for (const x of l) bereit.delete(x.i); baut = false; blick(); sammle();
    }
    // Die grobe Karte darunter verschwindet erst, wenn das genaue Stück wirklich zu sehen ist, sonst blitzt dort kurz der leere Grund auf
    let bedeckt = '', wartet = false;
    function decke() {
      if (!['flaechen', 'wege'].every((q) => map.isSourceLoaded(q))) { if (!wartet) { wartet = true; const f = () => { if (!['flaechen', 'wege'].every((q) => map.isSourceLoaded(q))) return; map.off('sourcedata', f); wartet = false; decke(); }; map.on('sourcedata', f); } return; }
      const da = alle.filter((i) => i === ich || X[i]), k = da.join(); if (k === bedeckt) return; bedeckt = k;
      map.getSource('u-maske').setData(sammlung(da.map((i) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: bez(i).t } })))); map.setFilter('u-nachbargebiet', ['all', ['!', ['in', ['get', 'b'], ['literal', da]]], ['>', ['get', 'f'], 0]]);
    }

    // ---------------------------------------------------------------- Stand: dasselbe Grün, dieselben Häkchen und Problemstellen wie im offenen Bezirk
    function rechne(x) {
      const b = bez(x.i).b, st = H.stand(b), zu = !!H.gesperrt(b); if (x.st === st && x.zu === zu) return false; x.st = st; x.zu = zu; const da = x.K.e.map((e) => !zu && GS.da(st, e));
      x.K.haeuser.features.forEach((h, k) => { const e = h.properties.e; if (!e) return; const n = e.filter((q) => da[q]).length, neu = n === e.length ? 2 : n ? 1 : 0; if ((x.haus[k] || 0) !== neu) { x.haus[k] = neu; map.setFeatureState({ source: 'haeuser', id: h.id }, { f: neu }); } });
      x.ab = GS.abschnitte(x.K, st); x.p = GS.probleme(x.K, st); const offen = x.ohne = !da.some(Boolean);
      const teil = (q, l) => { for (const f of l) f.properties.q = q; return l; }; x.bild = [...(offen ? [] : [...teil('gruen', H.streifen((i) => da[i], x.K)), ...teil('haken', H.haken(x.ab, x.K, x.M)), ...teil('bis', H.schilder(x.ab, st, x.M))]), ...teil('probleme', H.stellen(x.p, x.M, null, { b: x.i }))]; return true;
    }
    const zeichne = () => map.getSource('fremd').setData(sammlung(X.flatMap((x) => (x ? x.bild : []))));
    function male() { let neu = false; for (const x of X) if (x && rechne(x)) neu = true; if (neu) zeichne(); blick(); }

    // ---------------------------------------------------------------- Antippen: nachsehen, nicht ändern
    const nahBei = (x, [lng, lat]) => { const [w, s, o, n] = x.K.bezirk; return lng > w - .001 && lng < o + .001 && lat > s - .001 && lat < n + .001; };
    // Haus oder Straßenstück eines anderen Bezirks, näher dran als hoechstens (Meter) und höchstens weit Bildpunkte daneben
    function treffer(ll, hoechstens = Infinity, weit = 30) { let best = null; for (const x of X) if (x && nahBei(x, [ll.lng, ll.lat])) { const t = H.treffer(ll, null, weit, x.M); if (t && t.d < (best ? best.d : hoechstens)) best = { ...t, x }; } return best && { ...best, name: bez(best.x.i).name }; }
    // Für die Maus: was dort erledigt ist, von wem und wann -> [Ort, Text]
    function schild({ x, e, strasse: s }) { const q = x.K.e[e], h = x.zu ? null : x.st.h[q.k]; if (!h || !h[0]) return null; const a = x.ab.find((y) => y.e.includes(q)), von = H.wer([h[2]]), wann = GS.wann(h[1]); return [s ? `${q.s} ${GS.nummern(x.K, a)}` : `${q.s} ${q.n}`, `Erledigt ${von ? `von ${von}, ` : /^\d/.test(wann) ? 'am ' : ''}${wann}`]; }
    function problemBei(ll) { for (const x of X) if (x && nahBei(x, [ll.lng, ll.lat])) { const q = x.M.hin([ll.lng, ll.lat]), p = x.p.find((y) => !y.weg && H.ringe(y, x.M).some((r) => innen(q, r.map(x.M.hin)))); if (p) return { b: x.i, s: p.s }; } return null; }
    const oeffnen = (x, e) => [H.darf(bez(x.i).b) ? leise(`Zum ${e ? 'Abhaken' : 'Kommentieren'} den Bezirk öffnen.`) : null, taste('blau', `${bez(x.i).name} öffnen`, () => H.oeffne(bez(x.i).b, { e }))], sperre = (x) => { const s = H.gesperrt(bez(x.i).b); return satz(`${bez(x.i).name} ist gesperrt${s && s.grund ? ': ' + s.grund : ''}.`); };
    function strasse({ x, e }, still) {
      const haus = x.K.e[e], a = x.ab.find((q) => q.e.includes(haus)), stellen = x.p.filter((p) => !p.weg && H.ringe(p, x.M).some((r) => { const m = r.map(x.M.hin); return a.e.some((q) => innen(x.M.ort[q.i].p, m)); })); H.waehle(a.e, x.K, x.M);
      H.blatt(a.s, [leise(`${bez(x.i).name} · ${GS.nummern(x.K, a)} · ${GS.einheitenText(a.w)}`), x.zu ? sperre(x) : a.nf ? satz(H.standSatz(a, x.st), 'fertig') : satz(x.ohne ? `In ${bez(x.i).name} ist noch nichts abgehakt.` : 'Noch offen'), ...stellen.map((p) => H.stelleKnopf(p, () => stelle(x, p.s))), ...oeffnen(x, haus.k)], { art: 'fremd', still, neu: () => strasse({ x, e }, true) });
      if (!still) H.hin(H.kastenVon(a.e.map((q) => q.i), x.M), 17.4, false, x.M);
    }
    function stelle(x, s, still) {
      const p = x.p.find((q) => q.s === s); if (!p || p.weg) { H.zu(); return; } H.waehle(null, x.K, x.M, H.stellen([p], x.M, null, { b: x.i }));
      H.blatt(p.name, [leise(bez(x.i).name), p.hinweis ? satz(p.hinweis) : null, ...p.kommentare.map((k) => H.wort(k)), !p.hinweis && !p.kommentare.length ? satz('Noch kein Hinweis.') : null, ...oeffnen(x)], { nr: p.nr, art: 'fremd', still, neu: () => stelle(x, s, true) });
      if (!still) H.hin(H.huelle(H.ringe(p, x.M).map((r) => FORM.kasten(r.map(x.M.hin)))), 17.6, false, x.M);
    }
    // Häuser und Straßen der anderen Bezirke rund um einen Strich r (in den Metern M des offenen Bezirks): An der Grenze legt sich ein Umriss auch um sie
    function umfeld(r, M) {
      const k = FORM.kasten(r), aus = { gebaeude: [], wege: [] }; for (const x of X) if (x) {
        const [a, b] = [x.M.hin(M.her([k[0] - 40, k[1] - 40])), x.M.hin(M.her([k[2] + 40, k[3] + 40]))], nah = (q) => q[0] < b[0] && q[2] > a[0] && q[1] < b[1] && q[3] > a[1], um = (l) => l.map((p) => M.hin(x.M.her(p)));
        for (const h of x.M.gebaeude) if (nah(h.k)) { const q = um(h.r); aus.gebaeude.push({ ...h, r: q, k: FORM.kasten(q) }); } for (const w of x.M.wege) if (nah(w.k)) { const l = um(w.l); aus.wege.push({ l, k: FORM.kasten(l) }); }
      } return aus;
    }

    // ---------------------------------------------------------------- Wo schaut man gerade hin? Ist vom offenen Bezirk kaum noch etwas im Bild, steht unten links, wessen Straßen das sind
    const tafel = el('div', { id: 'blick', hidden: true }), titel = el('b', {}), lage = el('small', {}); let hier = -1, weg = false, ziel = -1; tafel.append(el('span', {}, titel, lage), taste('', 'Öffnen', () => H.oeffne(bez(hier).b, {}))); document.body.insertBefore(tafel, document.getElementById('leiste'));
    // weg: Der offene Bezirk füllt weniger als ein Achtel des Bildes, und von seinen Häusern ist nicht einmal jedes dritte zu sehen. ziel: ausgesuchter Bezirk („Hineinzoomen“), gilt bis zur nächsten Bewegung
    function blick() {
      let i = -1, w = false; if (H.nah()) {
        const o = oben(), h = unten() - o, l = []; for (let a = 0; a < 7; a++) for (let b = 0; b < 9; b++) { const q = map.unproject([innerWidth * (a + .5) / 7, o + h * (b + .5) / 9]); l.push(H.bezirkBei([q.lng, q.lat])); }
        const wieOft = (q) => l.filter((x) => x === q).length, mitte = l[31], r = sicht(); w = wieOft(ich) < l.length / 8 && H.haeuser.filter((p) => drin(p, r)).length * 3 < H.haeuser.length;
        if (w) { i = mitte >= 0 && mitte !== ich ? mitte : [...new Set(l)].filter((q) => q >= 0 && q !== ich).sort((a, b) => wieOft(b) - wieOft(a))[0] ?? -1; if (map.getZoom() < 14.5 && wieOft(i) * 4 < l.length) i = -1; }      // von Weitem steht jeder Name auf der Karte
      }
      if (ziel >= 0 && H.nah()) i = ziel; const anders = w !== weg; weg = w; hier = i; tafel.hidden = i < 0; if (i >= 0) { titel.textContent = bez(i).name; const s = H.anteil(i); lage.textContent = X[i] ? s.replace(/%$/, '% erledigt') : laeuft.has(i) || bereit.has(i) ? 'Häuser werden geladen …' : pech.has(i) ? 'Für die Häuser fehlt gerade das Netz' : s; } if (anders) H.kopf();
    }

    let uhr = 0; map.on('movestart', () => { ziel = -1; }); map.on('move', () => { if (!uhr) uhr = setTimeout(() => { uhr = 0; nachladen(); }, 250); }); map.on('moveend', () => { nachladen(); blick(); H.ordne(); });      // die Namen zuletzt: Sie weichen auch der Tafel aus
    window.addEventListener('online', () => { pech.clear(); nachladen(); }); document.addEventListener('visibilitychange', nachladen);
    decke(); nachladen(); blick(); setTimeout(() => { ruhe = true; nachladen(); }, 2500);
    const nummern = () => X.flatMap((x) => (x ? x.bild.filter((f) => f.properties.nr !== undefined || f.properties.q === 'bis').map((f) => [...f.geometry.coordinates, f.properties.q === 'bis']) : []));      // wo rote Nummern und gelbe „bis“-Schilder stehen
    return { male, nummern, treffer, schild, problemBei, strasse, stelle: ({ b, s }) => stelle(X[b], s), umfeld, ziel: (i) => { ziel = i; blick(); }, fremd: () => weg, geladen: () => alle.filter((i) => X[i]).map((i) => bez(i).b) };
  };
})(window);
