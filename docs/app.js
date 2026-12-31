// Handy-Karte: Anzeige, Antippen, Standort, Problemstellen einkreisen, Stand teilen. Rechenteil in logik.js.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // Elemente bauen; Texte immer als Text, nie als HTML (Kommentare kommen auch aus fremden Links)
  function el(art, eig, ...kinder) {
    const e = document.createElement(art);
    for (const k in eig || {}) { const v = eig[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
    for (const k of kinder.flat()) if (k != null && k !== false) e.append(k);
    return e;
  }
  const BEZIRK = (/^[0-9a-z_]{1,30}$/.exec(new URLSearchParams(location.search).get('b') || '') || ['6_west'])[0];
  const ADRESSE = location.origin + location.pathname + (BEZIRK === '6_west' ? '' : '?b=' + BEZIRK), ABLAGE = 'gelbe-saecke/' + BEZIRK, ERSTER = 'gelbe-saecke/start';
  const FARBE = { rot: '#c1121f', gruen: '#1f7a33', blau: '#0b57d0' };
  let D, M, stand = GS.leer(), map, P = [], auswahl = null, offen = null, meldezeit, speicherfehler = false;

  // ---------------------------------------------------------------- Speichern
  function laden() { try { const j = JSON.parse(localStorage.getItem(ABLAGE)); return j && j.e && j.p ? j : GS.leer(); } catch (e) { return GS.leer(); } }
  function sichern() {
    try { localStorage.setItem(ABLAGE, JSON.stringify(stand)); speicherfehler = false; } catch (e) { if (!speicherfehler) melde('Achtung: Dieses Handy speichert den Stand nicht (privates Fenster?). Vor dem Schließen bitte „Teilen“.', null, 9000); speicherfehler = true; }
    malen();
  }
  const merke = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  window.addEventListener('storage', (e) => { if (e.key === ABLAGE) { stand = laden(); malen(); } });
  const neueZeit = (alt) => Math.max(GS.jetzt(), alt ? alt[1] + 1 : 0);

  // ---------------------------------------------------------------- Meldung unten
  function melde(text, knopf, dauer = 6000) {
    clearTimeout(meldezeit); const m = $('meldung'), b = m.querySelector('button'); m.querySelector('span').textContent = text;
    b.hidden = !knopf; if (knopf) { b.textContent = knopf[0]; b.onclick = () => { m.hidden = true; knopf[1](); }; }
    m.classList.toggle('oben', !$('blatt').hidden && !$('blatt').classList.contains('hoch')); m.hidden = false; meldezeit = setTimeout(() => { m.hidden = true; }, dauer);
  }

  // ---------------------------------------------------------------- Blatt von unten; Zurück-Taste schließt es
  // Ein offenes Blatt ist ein eigener Schritt im Verlauf. Schließt es die Karte selbst, geht sie den Schritt zurück (rueckweg).
  let rueckweg = false, malt = null, strich = null;
  const seiteMerken = () => { if (!rueckweg && !(history.state && history.state.blatt)) history.pushState({ blatt: 1 }, ''); };
  const seiteWeg = () => { if (rueckweg || !(history.state && history.state.blatt)) return; rueckweg = true; history.back(); setTimeout(() => { rueckweg = false; }, 500); };
  window.addEventListener('popstate', () => { if (rueckweg) { rueckweg = false; if (malt || !$('blatt').hidden) seiteMerken(); return; } if (malt) malEnde(); else zu(); });
  function blatt(titel, inhalt, opt = {}) {
    const b = $('blatt'); $('blatttitel').textContent = titel; if (opt.nr) $('blatttitel').prepend(el('span', { className: 'nr', style: 'margin-right:10px' }, String(opt.nr)));
    const i = $('blattinhalt'); i.replaceChildren(...inhalt.flat().filter(Boolean)); i.scrollTop = 0; b.classList.toggle('hoch', !!opt.hoch); $('meldung').hidden = true;
    b.hidden = false; seiteMerken(); offen = opt.art || 'text';
  }
  function zu() { if ($('blatt').hidden) return; $('blatt').hidden = true; offen = null; waehle(null); seiteWeg(); }
  const blattHoehe = () => { const b = $('blatt'); if (b.hidden || b.classList.contains('hoch')) return 0; const r = b.getBoundingClientRect(); return r.width > innerWidth * 0.8 ? r.height : 0; };
  const polster = () => { const r = $('blatt').getBoundingClientRect(), schmal = r.width > innerWidth * 0.8; return { top: 86, bottom: 84 + (blattHoehe() ? blattHoehe() - 64 : 0), left: !$('blatt').hidden && !schmal ? r.width + 16 : 24, right: 24 }; };

  // ---------------------------------------------------------------- Karte
  const meterbreit = (m, klein) => ['interpolate', ['exponential', 2], ['zoom'], 13, Math.max(klein, m / 6.33), 20, m / 0.0495];
  const LEER = { type: 'FeatureCollection', features: [] };
  const sammlung = (f) => ({ type: 'FeatureCollection', features: f });
  function stil() {
    const [w, s, o, n] = D.rahmen, weit = [[w - 1, s - 1], [o + 1, s - 1], [o + 1, n + 1], [w - 1, n + 1], [w - 1, s - 1]], art = (...a) => ['in', ['get', 'art'], ['literal', a]];
    const q = (d) => ({ type: 'geojson', data: d }), rund = { 'line-cap': 'round', 'line-join': 'round' };
    const text = (id, quelle, schrift, groesse, farbe, mehr = {}) => ({ id, type: 'symbol', source: quelle, minzoom: mehr.ab || 0, filter: mehr.filter || true, layout: { 'text-field': ['get', mehr.feld || 'name'], 'text-font': [schrift], 'text-size': groesse, 'text-padding': mehr.luft || 2, ...mehr.layout }, paint: { 'text-color': farbe, 'text-halo-color': '#fff', 'text-halo-width': mehr.hof || 1.6 } });
    const stufen = (...z) => ['interpolate', ['linear'], ['zoom'], ...z];
    return { version: 8, sources: { flaechen: q(D.flaechen), wege: q(D.wege), haeuser: q(D.haeuser), nummern: q(D.nummern), namen: q(D.strassennamen), orte: q(D.orte), gruppen: q(D.gruppen), abschnitte: q(sammlung(D.abschnitte.filter((a) => a.l.length).map((a) => ({ type: 'Feature', properties: { id: a.id }, geometry: { type: 'MultiLineString', coordinates: a.l } })))), blass: q({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [weit, D.grenze] } }), grenze: q({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: D.grenze } }), probleme: { ...q(LEER), tolerance: .08 }, haken: q(LEER), genau: q(LEER), entwurf: q(LEER) },
      layers: [
        { id: 'grund', type: 'background', paint: { 'background-color': '#fbf9f4' } },
        { id: 'flaechen', type: 'fill', source: 'flaechen', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['match', ['get', 'art'], 'wald', '#cfe0bd', 'friedhof', '#dfe6cf', 'sport', '#d9e8c4', 'wasser', '#a5cfe8', '#e6eed8'] } },
        { id: 'baeche', type: 'line', source: 'flaechen', filter: ['==', ['geometry-type'], 'LineString'], layout: rund, paint: { 'line-color': '#7fb7d8', 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, ['match', ['get', 'art'], 'fluss', 1.6, .8], 20, ['match', ['get', 'art'], 'fluss', 60, 30]] } },
        { id: 'wege', type: 'line', source: 'wege', minzoom: 14.5, filter: art('weg'), paint: { 'line-color': '#a5764c', 'line-width': stufen(14.5, .8, 17, 1.6, 20, 3), 'line-dasharray': [3, 1.8] } },
        { id: 'treppen', type: 'line', source: 'wege', minzoom: 14.5, filter: art('treppe'), paint: { 'line-color': '#a5764c', 'line-width': stufen(14.5, 1.6, 17, 3.5, 20, 9), 'line-dasharray': [.5, .4] } },
        { id: 'rand-zufahrt', type: 'line', source: 'wege', minzoom: 14, filter: art('zufahrt'), layout: rund, paint: { 'line-color': '#a79d8f', 'line-width': meterbreit(4.6, 1.2) } },
        { id: 'rand-strasse', type: 'line', source: 'wege', filter: art('strasse', 'haupt'), layout: rund, paint: { 'line-color': '#857b6d', 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, ['match', ['get', 'art'], 'haupt', 4.2, 2.4], 20, ['match', ['get', 'art'], 'haupt', 222, 158]] } },
        { id: 'zufahrt', type: 'line', source: 'wege', minzoom: 14, filter: art('zufahrt'), layout: rund, paint: { 'line-color': '#fff', 'line-width': meterbreit(3.8, .7) } },
        { id: 'strasse', type: 'line', source: 'wege', filter: art('strasse'), layout: rund, paint: { 'line-color': '#fff', 'line-width': meterbreit(7.2, 1.4) } },
        { id: 'haupt', type: 'line', source: 'wege', filter: art('haupt'), layout: rund, paint: { 'line-color': '#ffe08a', 'line-width': meterbreit(10.4, 3) } },
        { id: 'bahn', type: 'line', source: 'wege', filter: art('bahn'), paint: { 'line-color': '#333', 'line-width': stufen(13, 2, 17, 5, 20, 12) } },
        { id: 'bahn-weiss', type: 'line', source: 'wege', filter: art('bahn'), paint: { 'line-color': '#fff', 'line-width': stufen(13, .9, 17, 2.8, 20, 8), 'line-dasharray': [4, 4] } },
        { id: 'fertig', type: 'line', source: 'abschnitte', filter: ['in', ['get', 'id'], ['literal', []]], layout: rund, paint: { 'line-color': '#4caf50', 'line-opacity': .8, 'line-width': meterbreit(6.6, 4) } },
        { id: 'haeuser', type: 'fill', source: 'haeuser', minzoom: 13.5, paint: { 'fill-color': '#dccfba' } },
        { id: 'haeuser-rand', type: 'line', source: 'haeuser', minzoom: 15, paint: { 'line-color': ['case', ['has', 'k'], '#c9bfae', '#94866f'], 'line-width': stufen(15, .4, 17, 1, 20, 2) } },
        { id: 'blass', type: 'fill', source: 'blass', paint: { 'fill-color': '#fff', 'fill-opacity': .62, 'fill-antialias': false } },
        { id: 'grenze', type: 'line', source: 'grenze', layout: { 'line-join': 'round' }, paint: { 'line-color': '#000', 'line-width': stufen(13, 3.5, 17, 7, 20, 12) } },
        { id: 'wahl-strasse', type: 'line', source: 'abschnitte', filter: ['==', ['get', 'id'], -1], layout: rund, paint: { 'line-color': FARBE.blau, 'line-opacity': .45, 'line-width': meterbreit(8.4, 6) } },
        { id: 'wahl-haeuser', type: 'line', source: 'haeuser', filter: ['==', ['get', 'a'], -1], paint: { 'line-color': FARBE.blau, 'line-width': stufen(13, 1.5, 17, 3.5, 20, 6) } },
        { id: 'problem-flaeche', type: 'fill', source: 'probleme', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': FARBE.rot, 'fill-opacity': ['case', ['has', 'alt'], 0, .05] } },
        { id: 'problem-hof', type: 'line', source: 'probleme', filter: ['==', ['geometry-type'], 'Polygon'], layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-opacity': .75, 'line-width': stufen(13, 4.5, 17, 8, 20, 11) } },
        { id: 'problem-linie', type: 'line', source: 'probleme', filter: ['==', ['geometry-type'], 'Polygon'], layout: { 'line-join': 'round' }, paint: { 'line-color': FARBE.rot, 'line-opacity': ['case', ['has', 'alt'], .35, 1], 'line-width': stufen(13, 2.5, 17, 5, 20, 7) } },
        { id: 'genau', type: 'fill', source: 'genau', paint: { 'fill-color': FARBE.blau, 'fill-opacity': .13 } },
        { id: 'entwurf', type: 'line', source: 'entwurf', layout: { 'line-join': 'round' }, paint: { 'line-color': FARBE.rot, 'line-width': 5 } },
        // Beschriftung: weiter unten in der Liste = hat Vorrang beim Platz
        text('t-orte', 'orte', 'Karte Medium Italic', stufen(15, 11, 18, 15), '#4a4a4a', { ab: 15, layout: { 'text-max-width': 7 } }),
        text('t-bach', 'flaechen', 'Karte Medium', stufen(14, 11, 18, 15), '#1f6a94', { ab: 14, filter: ['all', ['==', ['geometry-type'], 'LineString'], ['has', 'name']], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420 } }),
        text('t-nachbar-nr', 'nummern', 'Karte Medium', stufen(16.5, 10, 20, 17), '#8b8b8b', { ab: 16.5, feld: 't', hof: 1.2, filter: ['==', ['get', 'r'], 3] }),
        text('t-neben', 'nummern', 'Karte Medium', stufen(18, 11, 20, 17), '#666', { ab: 18, feld: 't', hof: 1.4, filter: ['==', ['get', 'r'], 2] }),
        text('t-nachbar', 'namen', 'Karte Medium', stufen(13, 10, 17, 14, 20, 20), '#777', { ab: 14, filter: ['==', ['get', 'hier'], 0], layout: { 'symbol-placement': 'line', 'symbol-spacing': 380, 'symbol-sort-key': ['-', 0, ['get', 'l']] } }),
        text('t-zusatz', 'nummern', 'Karte Medium', stufen(16.7, 9.5, 18, 13, 20, 19), '#333', { ab: 16.7, feld: 't', hof: 1.5, luft: 1, filter: ['==', ['get', 'r'], 1], layout: { 'text-allow-overlap': ['step', ['zoom'], false, 18.2, true] } }),
        text('t-nummern', 'nummern', 'Karte Semibold', stufen(15.7, 9.5, 17, 12.5, 18, 15.5, 20, 24), '#111', { ab: 15.7, feld: 't', hof: 1.7, luft: 0, filter: ['==', ['get', 'r'], 0], layout: { 'text-allow-overlap': ['step', ['zoom'], false, 17, true] } }),
        text('t-gruppen', 'gruppen', 'Karte Bold', stufen(15, 11, 17, 15.5, 20, 22), '#7a1010', { ab: 15, hof: 2, layout: { 'text-variable-anchor': ['bottom', 'top', 'left', 'right'], 'text-radial-offset': 1.2 } }),
        { id: 'haken', type: 'symbol', source: 'haken', minzoom: 13.6, layout: { 'icon-image': 'haken', 'icon-size': stufen(13.6, .55, 16, .85, 18, 1), 'icon-padding': 0 } },
        text('t-namen', 'namen', 'Karte Bold', stufen(12.8, 10.5, 15, 12, 16, 13, 17, 15.5, 20, 24), '#7a1010', { ab: 12.8, hof: 2, filter: ['==', ['get', 'hier'], 1], layout: { 'symbol-placement': 'line', 'symbol-spacing': 230, 'text-max-angle': 45, 'symbol-sort-key': ['-', 0, ['get', 'l']] } }),
        { id: 'marken', type: 'symbol', source: 'probleme', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': ['concat', 'nr-', ['get', 'nr']], 'icon-size': stufen(12.5, .72, 15, .9, 17, 1.1), 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'icon-padding': 0 } },
      ] };
  }
  function kreis(text, farbe) {
    const g = 30, k = 3, c = el('canvas', { width: g * k, height: g * k }), x = c.getContext('2d'); x.scale(k, k);
    x.beginPath(); x.arc(g / 2, g / 2, g / 2 - 1.5, 0, 7); x.fillStyle = farbe; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke();
    if (text === '✓') { x.beginPath(); x.moveTo(8.5, 15.5); x.lineTo(13, 20); x.lineTo(21.5, 10.5); x.lineWidth = 3.6; x.lineCap = x.lineJoin = 'round'; x.stroke(); }
    else { x.fillStyle = '#fff'; x.font = `700 ${text.length > 1 ? 16 : 19}px "Karte Bold",sans-serif`; x.textAlign = 'center'; x.fillText(text, g / 2, g / 2 + (text.length > 1 ? 5.7 : 6.8)); }
    return x.getImageData(0, 0, g * k, g * k);
  }

  // ---------------------------------------------------------------- Kartendaten in Metern, für Antippen und Umrisse
  function vermessen() {
    const m = GS.meter(D), ab = new Map(D.abschnitte.map((a) => [a.id, a])), ring = (r) => r.map(m.hin), kasten = (r) => { const x = r.map((p) => p[0]), y = r.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
    const haeuser = []; for (const f of D.haeuser.features) { const a = f.properties.a; if (a === undefined) continue; for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) { const r = ring(p[0]); haeuser.push({ a, r, k: kasten(r) }); } }
    const nummern = D.nummern.features.filter((f) => f.properties.r < 3).map((f) => ({ ...f.properties, p: m.hin(f.geometry.coordinates), g: f.geometry.coordinates }));
    for (const a of D.abschnitte) {
      a.m = a.l.map(ring); a.p = nummern.filter((q) => q.a === a.id).map((q) => q.p);
      const alle = [...a.p, ...a.m.flat(), ...haeuser.filter((h) => h.a === a.id).flatMap((h) => h.r)]; a.k = kasten(alle);
      const l = a.m.slice().sort((p, q) => laenge(q) - laenge(p))[0]; a.mitte = m.her(l ? aufLinie(l, .5) : [(a.k[0] + a.k[2]) / 2, (a.k[1] + a.k[3]) / 2]);
    }
    return { ...m, ab, haeuser, nummern, kasten, linien: D.abschnitte.flatMap((a) => a.m.map((l) => ({ a: a.id, l, k: kasten(l) }))) };
  }
  const laenge = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
  function aufLinie(l, t) { let r = laenge(l) * t; for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (r <= d) return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * r / d, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * r / d]; r -= d; } return l[l.length - 1]; }
  const proPunkt = () => 40075016.7 * Math.cos(D.rahmen[1] * Math.PI / 180) / (512 * Math.pow(2, map.getZoom()));         // Meter je Bildpunkt
  function treffer(lngLat) {
    const p = M.hin([lngLat.lng, lngLat.lat]), je = proPunkt(), weit = 30 * je; let best = null, m = weit;
    const nah = (k) => p[0] > k[0] - m && p[0] < k[2] + m && p[1] > k[1] - m && p[1] < k[3] + m;
    for (const h of M.haeuser) if (nah(h.k)) { const d = GS.innen(p, h.r) ? 0 : GS.zurLinie(p, h.r); if (d < m) { m = d; best = h.a; } }
    for (const l of M.linien) if (m > 0 && nah(l.k)) { const d = Math.max(.01, GS.zurLinie(p, l.l) - 4); if (d < m) { m = d; best = l.a; } }
    return best;
  }
  const ringe = (p) => (p.vonHand ? p.umriss.map((r) => [...GS.glatt(r.map(M.hin)), null].map((q, i, a) => M.her(q || a[0]))) : p.umriss);
  // Nummer sitzt auf der roten Linie, möglichst weit weg von Hausnummern
  function markenpunkt(r) {
    const m = r.map(M.hin), k = M.kasten(m), nah = M.nummern.filter((q) => q.r < 2 && q.p[0] > k[0] - 30 && q.p[0] < k[2] + 30 && q.p[1] > k[1] - 30 && q.p[1] < k[3] + 30); let best = null;
    const l = [...m, m[0]], n = Math.max(12, Math.min(140, Math.round(laenge(l) / 5)));
    for (let i = 0; i < n; i++) { const q = aufLinie(l, i / n); let d = 45; for (const h of nah) d = Math.min(d, Math.hypot(h.p[0] - q[0], h.p[1] - q[1])); const wert = d + (q[1] - k[1]) / (k[3] - k[1] + 1) * 6; if (!best || wert > best[0]) best = [wert, q]; }
    return M.her(best[1]);
  }

  // ---------------------------------------------------------------- Stand auf die Karte bringen
  function malen() {
    const f = GS.fortschritt(D, stand), pz = GS.prozent(f.da, f.alle);
    $('stand').textContent = f.da ? `${f.da} von ${f.alle} Hausnummern erledigt` : `${f.alle} Hausnummern`; $('balken').firstElementChild.style.width = pz + '%';
    P = GS.probleme(D, stand); if (!map || !map.getSource('haken')) return;
    const da = D.abschnitte.filter((a) => fertig(a)).map((a) => a.id);
    map.setPaintProperty('haeuser', 'fill-color', ['case', ['in', ['coalesce', ['get', 'a'], -1], ['literal', da]], '#7cc47f', ['has', 'k'], '#eee8dd', '#dccfba']);
    map.setFilter('fertig', ['in', ['get', 'id'], ['literal', da]]);
    map.getSource('haken').setData(sammlung(D.abschnitte.filter((a) => fertig(a)).map((a) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: a.mitte } }))));
    const fl = [], pk = [];
    for (const p of P) {
      if (p.weg) continue; const alt = malt && malt.s === p.s, r = ringe(p); if (!map.hasImage('nr-' + p.nr)) map.addImage('nr-' + p.nr, kreis(String(p.nr), FARBE.rot), { pixelRatio: 3 });
      for (const q of r) { fl.push({ type: 'Feature', properties: alt ? { alt: 1 } : {}, geometry: { type: 'Polygon', coordinates: [q] } }); if (!alt) pk.push({ type: 'Feature', properties: { nr: p.nr, s: p.s }, geometry: { type: 'Point', coordinates: markenpunkt(q) } }); }
    }
    map.getSource('probleme').setData(sammlung([...fl, ...pk]));
  }
  const fertig = (a) => !!(stand.e[a.id] && stand.e[a.id][0]);
  function waehle(ids) {
    auswahl = ids; if (!map || !map.getSource('haken')) return; const l = ['literal', ids || []];
    map.setFilter('wahl-strasse', ['in', ['get', 'id'], l]); map.setFilter('wahl-haeuser', ['in', ['coalesce', ['get', 'a'], -1], l]);
  }
  // Ausschnitt so legen, dass das Gewählte neben oder über dem Blatt zu sehen ist
  function hin(k, zoom = 18, immer = false) {
    const p = polster(), c = map.getContainer(), so = [map.project(M.her([k[0], k[3]])), map.project(M.her([k[2], k[1]]))];
    const sichtbar = so[0].x >= p.left - 12 && so[0].y >= p.top - 12 && so[1].x <= c.clientWidth - p.right + 12 && so[1].y <= c.clientHeight - p.bottom + 12, gross = Math.max(so[1].x - so[0].x, so[1].y - so[0].y);
    if (!immer && sichtbar && gross > 60) return;
    map.fitBounds([M.her([k[0], k[1]]), M.her([k[2], k[3]])], { padding: p, maxZoom: zoom, duration: 600 });
  }
  const huelle = (l) => [Math.min(...l.map((k) => k[0])), Math.min(...l.map((k) => k[1])), Math.max(...l.map((k) => k[2])), Math.max(...l.map((k) => k[3]))];

  // ---------------------------------------------------------------- Straße / Abschnitt
  const strasseVon = (name) => D.abschnitte.filter((a) => a.s === name);
  function setze(liste, wert) {
    const vorher = liste.map((a) => [a.id, stand.e[a.id]]);
    for (const a of liste) if (fertig(a) !== !!wert) stand.e[a.id] = [wert ? 1 : 0, neueZeit(stand.e[a.id])];
    sichern(); if (wert && navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});
    return () => { for (const [id, v] of vorher) if (v) stand.e[id] = v; else delete stand.e[id]; sichern(); if (offen === 'liste') liste_(); };
  }
  const nummernzahl = (n) => (n === 1 ? '1 Hausnummer' : `${n} Hausnummern`);
  function abschnittBlatt(id) {
    const a = M.ab.get(id), alle = strasseVon(a.s), offenRest = alle.filter((b) => !fertig(b)), mehrere = alle.length > 1; waehle([id]); const inhalt = [];
    inhalt.push(el('p', { className: 'leise' }, `${GS.spanne(a, alle)} · ${nummernzahl(a.n.length)}`));
    const fertigmachen = (liste, text) => () => { const zurueck = setze(liste, 1); zu(); melde(`${text} erledigt`, ['Rückgängig', zurueck]); };
    if (fertig(a)) {
      inhalt.push(el('p', { className: 'fertig' }, `✓ Erledigt am ${GS.zeit(stand.e[id][1])}`));
      inhalt.push(el('button', { type: 'button', className: 'rand', onclick: () => { const z = setze([a], 0); zu(); melde(`${a.s} ist wieder offen`, ['Rückgängig', z]); } }, 'Doch noch offen'));
    } else inhalt.push(el('button', { type: 'button', className: 'gruen', onclick: fertigmachen([a], a.s) }, mehrere ? '✓ Dieser Abschnitt ist erledigt' : '✓ Erledigt'));
    if (mehrere && offenRest.length && !(offenRest.length === 1 && offenRest[0] === a)) inhalt.push(el('button', { type: 'button', className: 'rand', onclick: fertigmachen(offenRest, a.s) }, `✓ Ganze ${a.s.match(/straße$/i) ? '' : 'Straße '}${a.s} (${alle.reduce((s, b) => s + b.n.length, 0)} Nr.)`));
    for (const p of P) if (!p.weg && ringe(p).some((r) => { const m = r.map(M.hin); return a.p.some((q) => GS.innen(q, m)); })) inhalt.push(stelleKnopf(p));
    blatt(a.s, inhalt, { art: 'abschnitt' }); hin(a.k, 17.4);
  }
  const stelleKnopf = (p) => el('button', { type: 'button', className: 'stelle', onclick: () => problemBlatt(p.s) }, el('span', { className: 'nr' }, String(p.nr)), el('span', {}, el('b', {}, 'Problemstelle ' + p.name), el('br'), el('span', { className: 'leise' }, p.kommentare.length || p.hinweis ? 'Hinweise lesen' : 'Noch kein Hinweis')));

  const einfach = (t) => t.toLowerCase().replace(/ß/g, 'ss').replace(/strasse|str\.?(?=\s|\d|$)/g, 'str').replace(/[^a-z0-9äöü]/g, '');
  let suche = '';
  function liste_() {
    const f = GS.fortschritt(D, stand), m = /^(.*?[^\d\s\/])\s*(\d+(?:\s*\/\s*\d+)?)\s*$/.exec(suche), wort = einfach(m ? m[1] : suche), nr = m ? m[2].replace(/\s/g, '') : null, ul = $('strassenliste'); if (!ul) return;
    const zeilen = []; let passend = f.strassen.filter((s) => einfach(s.name).includes(wort)); if (nr && passend.some((s) => einfach(s.name).startsWith(wort))) passend = passend.filter((s) => einfach(s.name).startsWith(wort));
    if (nr) for (const h of M.nummern.filter((h) => h.t === nr && passend.some((s) => s.name === h.s)).slice(0, 8)) zeilen.push(el('li', {}, el('button', { type: 'button', onclick: () => zeigeHaus(h) }, el('span', {}, el('b', {}, `${h.s} ${h.t}`), el('small', {}, 'Haus auf der Karte zeigen')))));
    for (const s of passend) {
      const ganz = s.fertig === s.ab.length, text = ganz ? `${nummernzahl(s.nr)}, erledigt` : s.fertig ? `${s.nrFertig} von ${nummernzahl(s.nr)} erledigt` : nummernzahl(s.nr);
      zeilen.push(el('li', {}, el('button', { type: 'button', onclick: () => strasseBlatt(s.name) }, el('span', {}, el('b', {}, s.name), el('small', {}, text))),
        el('button', { type: 'button', className: 'haken ' + (ganz ? 'ganz' : s.fertig ? 'halb' : ''), 'aria-pressed': String(ganz), 'aria-label': `${s.name} erledigt`, onclick: () => { const z = setze(s.ab, ganz ? 0 : 1); liste_(); melde(ganz ? `${s.name} ist wieder offen` : `${s.name} erledigt`, ['Rückgängig', z]); } }, el('i', {}, '✓'))));
    }
    ul.replaceChildren(...(zeilen.length ? zeilen : [el('li', {}, el('p', { className: 'leise', style: 'padding:14px 0' }, nr ? 'Diese Hausnummer gibt es im Bezirk nicht.' : 'Keine Straße gefunden.'))]));
  }
  function strassenBlatt() {
    suche = ''; const feld = el('input', { type: 'text', inputMode: 'text', placeholder: 'Straße oder Adresse suchen', autocomplete: 'off', 'aria-label': 'Straße oder Adresse suchen', enterKeyHint: 'search', oninput: (e) => { suche = e.target.value.trim(); liste_(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); const b = $('strassenliste').querySelector('li>button'); if (b && suche) b.click(); } } });
    feld.setAttribute('autocorrect', 'off'); feld.setAttribute('spellcheck', 'false');
    waehle(null); blatt('Straßen', [el('div', { className: 'feld' }, feld), el('ul', { className: 'liste', id: 'strassenliste' })], { hoch: true, art: 'liste' }); liste_();
  }
  function strasseBlatt(name) { const alle = strasseVon(name); if (alle.length === 1) { abschnittBlatt(alle[0].id); hin(alle[0].k, 17.4, true); return; }
    const offenRest = alle.filter((b) => !fertig(b)); waehle(alle.map((a) => a.id));
    blatt(name, [el('p', { className: 'leise' }, `${nummernzahl(alle.reduce((s, b) => s + b.n.length, 0))} in ${alle.length} Abschnitten`), offenRest.length ? el('button', { type: 'button', className: 'gruen', onclick: () => { const z = setze(offenRest, 1); zu(); melde(`${name} erledigt`, ['Rückgängig', z]); } }, '✓ Ganze Straße ist erledigt') : el('p', { className: 'fertig' }, '✓ Alles erledigt'), el('p', { className: 'leise', style: 'margin-top:12px' }, 'Für einzelne Abschnitte die Straße in der Karte antippen.')], { art: 'strasse' });
    hin(huelle(alle.map((a) => a.k)), 17.4, true); }
  function zeigeHaus(h) { abschnittBlatt(h.a); $('blattinhalt').firstChild.textContent = `Haus Nr. ${h.t}`; hin([h.p[0] - 25, h.p[1] - 25, h.p[0] + 25, h.p[1] + 25], 18, true); punkt(h.g); }
  let nadel; function punkt(g) { if (nadel) nadel.remove(); nadel = new maplibregl.Marker({ color: FARBE.blau }).setLngLat(g).addTo(map); }

  // ---------------------------------------------------------------- Problemstellen
  const problem = (s) => P.find((p) => p.s === s), eintrag = (s) => (stand.p[s] = stand.p[s] || { k: {} });
  function problemListe() {
    waehle(null); const da = P.filter((p) => !p.weg), weg = P.filter((p) => p.weg), zeile = (p) => el('li', { className: p.weg ? 'weg' : '' }, el('button', { type: 'button', onclick: () => problemBlatt(p.s) }, el('span', { className: 'nr' }, String(p.nr)), el('span', {}, el('b', {}, p.name), el('small', {}, p.weg ? 'entfernt' : p.kommentare.length ? p.kommentare[p.kommentare.length - 1].text.slice(0, 60) : p.hinweis || 'Noch kein Hinweis'))));
    blatt('Problemstellen', [el('ul', { className: 'liste' }, da.map(zeile)), el('button', { type: 'button', className: 'rot', onclick: () => malBeginn(null) }, 'Neue Problemstelle einkreisen'), weg.length ? el('h3', {}, 'Entfernt') : null, weg.length ? el('ul', { className: 'liste' }, weg.map(zeile)) : null], { hoch: true, art: 'probleme' });
  }
  function problemBlatt(s, schreiben) {
    const p = problem(s); if (!p) return; waehle(null); const i = [], e = stand.p[s], aendern = (f) => { const vorher = JSON.stringify(stand.p[s] || null); f(eintrag(s)); sichern(); return () => { const v = JSON.parse(vorher); if (v) stand.p[s] = v; else delete stand.p[s]; sichern(); if (problem(s)) problemBlatt(s); else zu(); }; };
    if (p.weg) i.push(el('p', {}, 'Diese Problemstelle ist entfernt.'), el('button', { type: 'button', className: 'rand', onclick: () => { aendern((x) => { x.w = [0, neueZeit(x.w)]; }); problemBlatt(s); } }, 'Wieder einblenden'));
    else {
      if (p.hinweis) i.push(el('p', {}, p.hinweis));
      for (const k of p.kommentare) i.push(el('div', { className: 'wort' }, el('p', {}, k.text, el('small', {}, GS.zeit(k.t))), el('button', { type: 'button', 'aria-label': 'Kommentar löschen', onclick: () => { const z = aendern((x) => { x.k[k.id] = [x.k[k.id][0], '', 1]; }); problemBlatt(s); melde('Kommentar gelöscht', ['Rückgängig', z]); } }, 'Löschen')));
      if (!p.hinweis && !p.kommentare.length && !schreiben) i.push(el('p', { className: 'leise' }, 'Noch kein Hinweis. Was müssen die Kameraden hier wissen?'));
      if (schreiben) {
        const feld = el('textarea', { maxLength: 500, placeholder: 'Zum Beispiel: Wendeplatte zugeparkt, zu Fuß laufen', 'aria-label': 'Kommentar' }), name = schreiben === 'neu' ? el('input', { type: 'text', maxLength: 50, value: p.name, 'aria-label': 'Name der Problemstelle' }) : null;
        const fertigschreiben = () => { const t = feld.value.trim(), n = name && name.value.trim(); if (!t && !(n && n !== p.name)) { problemBlatt(s); return; } aendern((x) => { if (t) x.k[GS.jetzt().toString(36) + GS.zufall()] = [GS.jetzt(), t, 0]; if (n && n !== p.name) x.n = [n, neueZeit(x.n)]; }); problemBlatt(s); melde('Gespeichert. Mit „Teilen“ kommt es zu den anderen.'); };
        i.push(name ? el('div', { style: 'margin:6px 0 10px' }, name) : null, feld, el('div', { className: 'paar' }, el('button', { type: 'button', className: 'rand', onclick: () => problemBlatt(s) }, 'Abbrechen'), el('button', { type: 'button', className: 'blau', onclick: fertigschreiben }, 'Speichern'))); blatt(p.name, i, { nr: p.nr, art: 'problem' }); if (schreiben !== 'neu') feld.focus(); return;
      }
      i.push(el('button', { type: 'button', className: 'blau', onclick: () => problemBlatt(s, 'text') }, 'Kommentar schreiben'), el('button', { type: 'button', className: 'rand', onclick: () => malBeginn(s) }, 'Neu einkreisen'),
        el('div', { className: 'paar' }, el('button', { type: 'button', className: 'rand flach', onclick: () => problemBlatt(s, 'neu') }, 'Umbenennen'), el('button', { type: 'button', className: 'rand flach', onclick: () => { const z = aendern((x) => { x.w = [1, neueZeit(x.w)]; }); zu(); melde(`Problemstelle ${p.name} entfernt`, ['Rückgängig', z]); } }, 'Entfernen')));
      if (e && !p.neu && (p.versetzt || p.umbenannt)) i.push(el('button', { type: 'button', className: 'rand flach', onclick: () => { aendern((x) => { delete x.u; delete x.n; }); problemBlatt(s); melde('Wieder wie in der Grundkarte'); } }, 'Zurück zur Grundkarte'));
    }
    blatt(p.name, i, { nr: p.nr, art: 'problem' });
    if (p.umriss.length) hin(huelle(ringe(p).map((r) => M.kasten(r.map(M.hin)))), 17.6);
  }

  // ---------------------------------------------------------------- Einkreisen mit dem Finger
  function malBeginn(s) {
    const p = s && problem(s); if (!$('blatt').hidden) { $('blatt').hidden = true; offen = null; waehle(null); } $('meldung').hidden = true; seiteMerken();
    malt = { s, teile: [] }; document.body.classList.add('malt'); $('malkopf').hidden = $('malfuss').hidden = false; $('maltitel').textContent = p ? `${p.name} neu einkreisen` : 'Neue Problemstelle einkreisen';
    map.cooperativeGestures.enable(); map.doubleClickZoom.disable(); malStand(); malen(); if (p) hin(huelle(ringe(p).map((r) => M.kasten(r.map(M.hin)))), 17.6, true); else if (map.getZoom() < 15.5) malText('Erst mit zwei Fingern heranzoomen, dann mit einem Finger einmal drumherum fahren.');
  }
  const malText = (t) => { $('maltext').textContent = t; };
  function malStand() {
    const n = malt.teile.length; $('k-malneu').disabled = $('k-malfertig').disabled = !n;
    malText(n ? 'Passt es so? Du kannst auch noch eine zweite Stelle einkreisen.' : 'Mit einem Finger einmal drumherum fahren. Mit zwei Fingern verschieben und zoomen.');
    map.getSource('entwurf').setData(sammlung(malt.teile.map((r) => { const g = GS.glatt(r); return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...g, g[0]].map(M.her)] } }; })));
  }
  function malEnde() {
    if (!malt) return; malt = null; strichWeg(); document.body.classList.remove('malt'); $('malkopf').hidden = $('malfuss').hidden = true; map.getSource('entwurf').setData(LEER);
    map.cooperativeGestures.disable(); map.doubleClickZoom.enable(); malen(); seiteWeg();
  }
  function malFertig() {
    const s = malt.s || GS.neuerSchluessel(), neu = !malt.s, teile = malt.teile.map((r) => r.map(M.her).map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5])), x = eintrag(s);
    if (neu) { const c = malt.teile[0].reduce((a, p) => [a[0] + p[0] / malt.teile[0].length, a[1] + p[1] / malt.teile[0].length], [0, 0]); let b = null; for (const a of D.abschnitte) for (const q of a.p) { const d = Math.hypot(q[0] - c[0], q[1] - c[1]); if (!b || d < b[0]) b = [d, a.s]; } x.n = [b[1], GS.jetzt()]; }
    x.u = [teile, neueZeit(x.u)]; const naechstes = () => { problemBlatt(s, neu ? 'neu' : undefined); if (!neu) melde('Neue Umrandung gespeichert. Mit „Teilen“ kommt sie zu den anderen.'); };
    malt = null; strichWeg(); document.body.classList.remove('malt'); $('malkopf').hidden = $('malfuss').hidden = true; map.getSource('entwurf').setData(LEER); map.cooperativeGestures.disable(); map.doubleClickZoom.enable(); sichern(); naechstes();
  }
  function strichWeg() { strich = null; $('strich').firstElementChild.setAttribute('d', ''); }
  function strichAn(p) { strich = [p]; }
  function strichWeiter(p) { const l = strich[strich.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) < 3) return; strich.push(p); $('strich').firstElementChild.setAttribute('d', 'M' + strich.map((q) => q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('L')); }
  function strichFertig() {
    const s = strich; strichWeg(); if (!s || s.length < 4) return; const r = GS.strichRing(s.map((p) => { const g = map.unproject([p.x, p.y]); return M.hin([g.lng, g.lat]); }));
    if (!r) { malText('Das war zu klein. Bitte einmal ganz um die Stelle herumfahren.'); return; }
    malt.teile = malt.teile.filter((q) => !q.some((p) => GS.innen(p, r)) && !r.some((p) => GS.innen(p, q))); malt.teile.push(r); malStand();
  }
  function malGesten() {
    // Sonst rechnet der Browser nach dem Strich noch einen Wischer aus und verschluckt den nächsten Tipp auf „Passt so“
    const f = map.getCanvasContainer(); f.addEventListener('touchstart', (e) => { if (malt && e.cancelable) e.preventDefault(); }, { passive: false }); f.addEventListener('touchmove', (e) => { if (malt && e.cancelable) e.preventDefault(); }, { passive: false });
    map.on('touchstart', (e) => { if (!malt) return; if (e.points.length === 1) strichAn(e.point); else strichWeg(); });
    map.on('touchmove', (e) => { if (!malt || !strich) return; if (e.points.length !== 1) strichWeg(); else strichWeiter(e.point); });
    map.on('touchend', () => { if (malt && strich) strichFertig(); }); map.on('touchcancel', strichWeg);
    map.on('mousedown', (e) => { if (malt && e.originalEvent.button === 0) { e.preventDefault(); strichAn(e.point); } }); map.on('mousemove', (e) => { if (malt && strich) strichWeiter(e.point); }); window.addEventListener('mouseup', () => { if (malt && strich) strichFertig(); });
  }

  // ---------------------------------------------------------------- Teilen und Übernehmen
  const zaehle = (z) => { const da = D.abschnitte.filter((a) => z.e[a.id] && z.e[a.id][0]), nr = da.reduce((s, a) => s + a.n.length, 0), p = GS.probleme(D, z).filter((q) => q.neu || q.versetzt || q.umbenannt || q.weg || q.kommentare.length).length, t = []; if (nr) t.push(`${nummernzahl(nr)} erledigt`); if (p) t.push(p === 1 ? 'Angaben zu 1 Problemstelle' : `Angaben zu ${p} Problemstellen`); return t; };
  async function kopiere(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const f = el('textarea', { value: t, readOnly: true, style: 'position:fixed;top:0;opacity:0' }); document.body.append(f); f.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* dann eben von Hand */ } f.remove(); return ok; } }
  function teilenBlatt() {
    waehle(null); const t = zaehle(stand), text = () => GS.nachricht(D, stand, ADRESSE);
    const kopieren = async () => { if (await kopiere(text())) melde('Kopiert. Jetzt in WhatsApp oder in eine Mail einfügen.'); else blatt('Zum Kopieren', [el('p', {}, 'Text markieren und kopieren:'), el('textarea', { value: text(), readOnly: true, style: 'height:260px' })], { hoch: true }); };
    blatt('Stand teilen', [el('p', {}, t.length ? t.join(', ') + '.' : 'Noch nichts erledigt oder geändert.'), el('p', { className: 'leise' }, 'Verschickt eine Nachricht mit Link. Wer den Link öffnet, übernimmt Deinen Stand in seine Karte. Am besten nach jeder Tour verschicken, dann ist Dein Stand auch gesichert.'),
      navigator.share ? el('button', { type: 'button', className: 'blau', onclick: () => navigator.share({ text: text() }).catch((e) => { if (e.name !== 'AbortError') kopieren(); }) }, 'Verschicken') : null, el('button', { type: 'button', className: navigator.share ? 'rand' : 'blau', onclick: kopieren }, 'Nachricht kopieren'), el('h3', {}, 'Nur die Karte weitergeben'), el('button', { type: 'button', className: 'rand', onclick: async () => { if (await kopiere(ADRESSE)) melde('Link zur Karte kopiert (ohne Deinen Stand).'); } }, 'Link zur Karte kopieren'), einfuegen()], { art: 'teilen' });
  }
  function einfuegen() {
    const f = el('input', { type: 'text', placeholder: 'Nachricht oder Link', autocomplete: 'off', 'aria-label': 'Nachricht oder Link einfügen' });
    return el('div', {}, el('h3', {}, 'Stand von anderen einfügen'), el('p', { className: 'leise' }, 'Nur nötig, wenn das Antippen des Links nicht klappt.'), f, el('button', { type: 'button', className: 'rand', onclick: () => { const s = GS.ausText(f.value); if (s) uebernehmen(s); else melde('Darin steckt kein Stand. Bitte die ganze Nachricht einfügen.'); } }, 'Übernehmen'));
  }
  function uebernehmen(text) {
    let z; try { z = GS.auspacken(text, D); } catch (e) { blatt('Link nicht lesbar', [el('p', {}, e.message === 'bezirk' ? 'Dieser Stand gehört zu einem anderen Bezirk.' : e.message === 'version' ? 'Dieser Stand kommt aus einer neueren Karte. Bitte die Seite neu laden.' : 'Der Link ist unvollständig oder beschädigt. Bitte noch einmal schicken lassen.')]); return; }
    const t = zaehle(z), neu = GS.zusammen(stand, z), gleich = JSON.stringify(GS.fortschritt(D, neu).da) === JSON.stringify(GS.fortschritt(D, stand).da) && GS.packen(neu, D.kennung) === GS.packen(GS.zusammen(stand, GS.leer()), D.kennung);
    if (gleich) { zu(); melde('Diesen Stand hast Du schon.'); return; }
    blatt('Stand übernehmen?', [el('p', {}, (t.length ? 'Die Nachricht enthält: ' + t.join(', ') : 'Die Nachricht enthält Änderungen') + '.'), el('p', { className: 'leise' }, 'Deine eigenen Häkchen und Kommentare bleiben erhalten.'), el('button', { type: 'button', className: 'blau', onclick: () => { const alt = JSON.stringify(stand); stand = GS.zusammen(stand, z); sichern(); zu(); melde('Stand übernommen', ['Rückgängig', () => { stand = JSON.parse(alt); sichern(); }]); } }, 'Übernehmen'), el('button', { type: 'button', className: 'rand', onclick: () => zu() }, 'Nicht übernehmen')], { art: 'uebernehmen' });
  }
  function ausAdresse() { const s = GS.ausText(location.hash); if (location.hash) history.replaceState(history.state, '', location.pathname + location.search); if (s) uebernehmen(s); return !!s; }
  window.addEventListener('hashchange', () => { if (D) ausAdresse(); });

  // ---------------------------------------------------------------- Standort
  const ort = { id: null, pos: null, drin: null, folgt: false, marke: null, licht: null };
  async function wach(an) { try { if (an && 'wakeLock' in navigator && !ort.licht) { ort.licht = await navigator.wakeLock.request('screen'); ort.licht.addEventListener('release', () => { ort.licht = null; }); } else if (!an && ort.licht) await ort.licht.release(); } catch (e) { /* ohne geht es auch */ } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ort.id !== null) wach(true); });
  function ortKnopf() { const b = $('k-ort'); b.classList.toggle('an', ort.id !== null && !ort.folgt); b.classList.toggle('folgt', ort.id !== null && ort.folgt); b.setAttribute('aria-pressed', String(ort.id !== null)); }
  function ortAus() { if (ort.id !== null) navigator.geolocation.clearWatch(ort.id); ort.id = ort.pos = ort.drin = null; ort.folgt = false; if (ort.marke) ort.marke.remove(); ort.marke = null; map.getSource('genau').setData(LEER); wach(false); ortKnopf(); }
  function ortTaste() {
    if (!navigator.geolocation) { melde('Dieses Handy verrät dem Browser keinen Standort.'); return; }
    if (ort.id !== null) { if (ort.pos && !ort.folgt) { ort.folgt = true; ortKnopf(); ortZeigen(true); } else { ortAus(); melde('Standort ist aus', null, 2500); } return; }
    ort.folgt = true; melde('Standort wird gesucht …', null, 15000);
    ort.id = navigator.geolocation.watchPosition((p) => { const erst = !ort.pos; ort.pos = p.coords; if (erst) $('meldung').hidden = true; ortZeigen(erst); }, (f) => { if (f.code === 1) { ortAus(); melde('Standort ist gesperrt. Bitte in den Einstellungen für den Browser erlauben.', null, 9000); } else if (!ort.pos) melde('Noch kein Standort. Am besten unter freiem Himmel warten.', null, 8000); }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
    wach(true); ortKnopf();
  }
  function ortZeigen(erst) {
    const { longitude: x, latitude: y, accuracy: g } = ort.pos, [w, s, o, n] = D.rahmen, drin = x > w && x < o && y > s && y < n;
    if (!ort.marke) ort.marke = new maplibregl.Marker({ element: el('div', { className: 'ich', role: 'img', 'aria-label': 'Dein Standort' }) }); ort.marke.setLngLat([x, y]).addTo(map);
    const m = M.hin([x, y]); map.getSource('genau').setData(g > 12 && g < 800 ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [Array.from({ length: 49 }, (_, i) => M.her([m[0] + g * Math.cos(i * Math.PI / 24), m[1] + g * Math.sin(i * Math.PI / 24)]))] } } : LEER);
    // Draußen: einmal melden, Karte stehen lassen. Kommt danach eine Ortung im Bezirk (die erste ist oft ungenau), springt die Karte dorthin.
    const wechsel = erst || ort.drin !== drin; ort.drin = drin;
    if (!drin) { if (wechsel) { const k = M.kasten(D.grenze.map(M.hin)), d = Math.hypot(Math.max(k[0] - m[0], 0, m[0] - k[2]), Math.max(k[1] - m[1], 0, m[1] - k[3])); melde(`Du bist gerade ${d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 10) * 10 + ' m'} vom Bezirk entfernt.`, null, 7000); } return; }
    if (ort.folgt && !malt) map.easeTo({ center: [x, y], zoom: wechsel ? Math.max(map.getZoom(), 17) : map.getZoom(), offset: [0, -blattHoehe() / 2], duration: wechsel ? 900 : 500 }, { selbst: true });
  }

  // ---------------------------------------------------------------- Info
  function infoBlatt(erstes) {
    const linie = (svg, t) => { const d = el('div', { className: 'zeichen' }); const s = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 24">${svg}</svg>`, 'image/svg+xml').documentElement; d.append(document.importNode(s, true), el('span', {}, t)); return d; };
    const link = (h, t) => el('a', { href: h, target: '_blank', rel: 'noopener noreferrer' }, t);
    const hilfe = [linie('<rect x="6" y="3" width="34" height="18" fill="#7cc47f" stroke="#94866f" stroke-width="1.5"/><path d="M16 12l5 5 10-10" fill="none" stroke="#fff" stroke-width="3.5"/>', 'Straße antippen und auf „erledigt“ setzen.'), linie('<rect x="3" y="4" width="40" height="16" rx="8" fill="none" stroke="#c1121f" stroke-width="3"/>', 'Rot umrandet: Problemstelle. Antippen für Hinweise und Kommentare.'), linie('<path d="M1 12h44" stroke="#000" stroke-width="6"/>', 'Bezirksgrenze. Blass: Nachbarbezirk.'), linie('<path d="M23 16V3M17 8l6-6 6 6M12 13v8h22v-8" fill="none" stroke="#1b1b1b" stroke-width="2.5"/>', '„Teilen“ schickt Deinen Stand an die anderen.')];
    if (erstes) { blatt(`Gelbe Säcke, ${D.name}`, [...hilfe, el('p', { className: 'leise' }, 'Testversion. Häkchen, Kommentare und Standort bleiben auf Deinem Handy, bis Du etwas verschickst.'), el('button', { type: 'button', className: 'blau', onclick: () => zu() }, 'Los geht’s')], { art: 'start' }); merke(ERSTER, '1'); return; }
    const netz = el('p', { className: 'leise' }, ''); if ('caches' in window) caches.match(new URL(`daten/${BEZIRK}.json`, location.href).href).then((r) => { netz.textContent = r ? 'Die Karte ist auf diesem Handy gespeichert und läuft auch ohne Netz.' : ''; }).catch(() => {});
    blatt('Info', [D.druck ? el('a', { className: 'knopf', href: 'druck/' + D.druck, target: '_blank', rel: 'noopener' }, 'Karte zum Ausdrucken (PDF, 2 × A4)') : null, el('h3', {}, 'So geht’s'), ...hilfe, netz,
      el('p', { className: 'leise' }, 'iPhone: Safari kann den gespeicherten Stand löschen, wenn die Karte sieben Tage lang nicht benutzt wurde. Deshalb nach jeder Tour teilen.'),
      el('h3', {}, 'Von vorn anfangen'), el('p', { className: 'leise' }, 'Setzt auf diesem Handy alle Straßen wieder auf offen. Problemstellen und Kommentare bleiben.'), el('button', { type: 'button', className: 'rand', onclick: () => { const alt = JSON.stringify(stand); if (!Object.keys(stand.e).length) { melde('Es ist noch nichts abgehakt.'); return; } blatt('Alle Häkchen löschen?', [el('p', {}, 'Am besten vorher den Stand teilen, dann gibt es eine Sicherung.'), el('button', { type: 'button', className: 'rot', onclick: () => { stand.e = {}; sichern(); zu(); melde('Alle Straßen sind wieder offen', ['Rückgängig', () => { stand = JSON.parse(alt); sichern(); }], 10000); } }, 'Ja, alle Häkchen löschen'), el('button', { type: 'button', className: 'rand', onclick: () => zu() }, 'Nein')]); } }, 'Alle Häkchen löschen'),
      el('h3', {}, 'Datenschutz'), el('p', {}, 'Keine Anmeldung, keine Zählung. Häkchen, Kommentare und Standort bleiben auf diesem Handy, bis Du sie selbst verschickst. Bitte keine Namen oder Telefonnummern in Kommentare schreiben. Die Seite liegt bei GitHub; dort wird beim Aufruf wie bei jeder Webseite die Internetadresse des Handys übertragen.'),
      el('h3', {}, 'Kartendaten'), el('p', { className: 'leise' }, 'Straßen, Gebäude: © ', link('https://www.openstreetmap.org/copyright', 'OpenStreetMap-Mitwirkende'), ' (ODbL), ', link('https://overturemaps.org', 'Overture Maps Foundation'), '. Hausnummern: Datenquelle LGL, ', link('https://www.lgl-bw.de', 'www.lgl-bw.de'), ', ', link('https://www.govdata.de/dl-de/by-2-0', 'dl-de/by-2-0'), `. Bearbeitet, Stand ${D.stand}. Kartenanzeige: MapLibre.`), el('p', { className: 'leise' }, 'Testversion, ohne Gewähr.')], { hoch: true, art: 'info' });
  }

  // ---------------------------------------------------------------- Los
  function tippen(e) {
    if (malt) return; const b = 8, m = map.queryRenderedFeatures([[e.point.x - b, e.point.y - b], [e.point.x + b, e.point.y + b]], { layers: ['marken'] }); if (nadel) { nadel.remove(); nadel = null; }
    if (m.length) { problemBlatt(m[0].properties.s); return; }
    const id = treffer(e.lngLat); if (id !== null) { abschnittBlatt(id); return; }
    const q = M.hin([e.lngLat.lng, e.lngLat.lat]), p = P.find((x) => !x.weg && ringe(x).some((r) => GS.innen(q, r.map(M.hin)))); if (p) problemBlatt(p.s); else zu();
  }
  async function los() {
    const warte = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);
    const r = await fetch(`daten/${BEZIRK}.json`); if (!r.ok) throw new Error('Daten'); D = await r.json(); M = vermessen(); stand = laden(); if (history.state && history.state.blatt) history.replaceState(null, ''); document.title = `Gelbe Säcke, ${D.name}`; $('bezirk').textContent = D.name; malen();
    if (document.fonts) await warte(Promise.all(['500 20px "Karte Medium"', '600 20px "Karte Semibold"', '700 20px "Karte Bold"', '500 20px "Karte Medium Italic"'].map((f) => document.fonts.load(f, 'Aß1'))), 4000);
    const [w, s, o, n] = D.rahmen, [w2, s2, o2, n2] = D.bezirk, dx = (o - w), dy = (n - s);
    map = new maplibregl.Map({ container: 'karte', style: stil(), bounds: [[w2, s2], [o2, n2]], fitBoundsOptions: { padding: { top: 76, bottom: 76, left: 14, right: 14 } }, maxBounds: [[w - dx, s - dy], [o + dx, n + dy]], maxZoom: 20, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false, fadeDuration: 150, locale: {} });
    window.karte = map; map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation(); map.setMinZoom(11.5);
    await new Promise((ok, nein) => { map.once('load', ok); map.once('error', (e) => { if (!map.loaded()) nein(e.error); }); setTimeout(ok, 20000); });
    map.addImage('haken', kreis('✓', FARBE.gruen), { pixelRatio: 3 }); malen(); malGesten(); map.on('click', tippen); map.on('dragstart', () => { if (ort.folgt) { ort.folgt = false; ortKnopf(); } });
    $('laden').remove(); document.body.dataset.fertig = '1';
    if (!ausAdresse() && !merke(ERSTER)) infoBlatt(true);
  }
  $('k-zu').onclick = () => zu(); $('k-info').onclick = () => infoBlatt(); $('quelle').onclick = () => infoBlatt(); $('k-strassen').onclick = strassenBlatt; $('k-probleme').onclick = problemListe; $('k-teilen').onclick = teilenBlatt; $('k-ort').onclick = ortTaste; $('k-nah').onclick = () => map.zoomIn(); $('k-weit').onclick = () => map.zoomOut();
  $('k-malab').onclick = () => { const s = malt && malt.s; malEnde(); if (s) problemBlatt(s); }; $('k-malneu').onclick = () => { malt.teile = []; malStand(); }; $('k-malfertig').onclick = malFertig;
  los().catch((e) => { console.error(e); const l = $('laden') || document.body.appendChild(el('div', { id: 'laden' })); l.replaceChildren(el('div', {}, el('p', {}, 'Die Karte lässt sich auf diesem Gerät nicht anzeigen.'), el('button', { type: 'button', className: 'blau', onclick: () => location.reload() }, 'Neu laden'), el('a', { className: 'knopf', href: 'druck/' + (D && D.druck || 'Bezirk_6_West_2xA4.pdf') }, 'Karte als PDF öffnen'))); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
