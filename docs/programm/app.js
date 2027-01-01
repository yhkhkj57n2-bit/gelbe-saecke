// Handy-Karte: Anzeige, Antippen, Teilstände, Abschnitte, Problemstellen, Standort, Team. Rechenteil in logik.js, Formen in formen.js, Abgleich in team.js,
// Anmeldung in konto.js, Teams und Freigaben in verein.js, wer wann was geändert hat in verlauf.js.
// Nach jeder Änderung in docs/: node skripte/fassung.js
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // Elemente bauen; Texte immer als Text, nie als HTML (Kommentare kommen auch von anderen)
  function el(art, eig, ...kinder) {
    const e = document.createElement(art);
    for (const k in eig || {}) { const v = eig[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
    for (const k of kinder.flat(9)) if (k != null && k !== false) e.append(k);
    return e;
  }
  const taste = (klasse, text, tun, mehr) => el('button', { type: 'button', className: klasse, onclick: tun, ...mehr }, ...[text].flat().map((z) => (typeof z === 'string' ? z.replace(/ …$/, '\u00a0…') : z))), satz = (text, klasse) => el('p', { className: klasse || '' }, text), leise = (text) => satz(text, 'leise');
  const ZULETZT = 'gelbe-saecke/bezirk', gemerkt = (() => { try { return localStorage.getItem(ZULETZT); } catch (e) { return null; } })(), WUNSCH = new URLSearchParams(location.search).get('b') || location.hash, BEZIRK = BEZIRKE.welcher(location.search, location.hash, gemerkt), FASSUNG = 2;
  const SEITE = location.origin + location.pathname, ADRESSE = SEITE + '?b=' + BEZIRK, ALT = 'gelbe-saecke/' + BEZIRK, ABLAGE = ALT + '/2', CODE = ALT + '/team', GEFRAGT = ALT + '/gefragt', ERSTER = 'gelbe-saecke/start', ANSICHT = 'gelbe-saecke/ansicht', KENNUNG = document.documentElement.dataset.fassung || '';
  const IPHONE = navigator.standalone !== undefined && navigator.maxTouchPoints > 0, WEBAPP = IPHONE && navigator.standalone === true;      // WEBAPP: vom Home-Bildschirm als eigene App gestartet
  if (IPHONE) { const m = document.querySelector('link[rel=manifest]'); if (m) m.remove(); }       // sonst legt das iPhone die Karte als App ab, und dort sperrt es den Standort
  const FARBE = { rot: '#c1121f', gruen: '#1f7a33', blau: '#0b57d0' };
  let D, M, stand = GS.leer(), map, P = [], AB = [], zuAb = [], auswahl = null, modus = null, offen = null, neuZeichnen = null, meldezeit, speicherfehler = false, lauf = null, team = null;
  // Welcher Stand gilt?  'eigen': der dieses Handys (ohne Konto oder noch im bisherigen Team mit Code)
  // 'lesen', 'bearbeiten': mit Konto der gemeinsame Stand des Bezirks, je nach Freigabe des Teamleiters
  // lauf, team: Abgleich im Team mit Code; laufV, lageV: Abgleich mit Konto; verein: Konto, Teams und Rechte (verein.js) oder null, solange dienst.js leer ist
  let art = 'eigen', laufV = null, lageV = { art: 'offen', zeit: 0 }, verein = null, verlauf = null, ueb = null; const darf = () => art !== 'lesen', gemeinsam = () => !!team || art === 'bearbeiten';

  // Anmeldepflicht (pflicht in dienst.js): Ohne Anmeldung gibt es nur den Anmeldebildschirm, die Karte wird dann gar nicht erst geladen. vorTor: Er steht gerade da. TORWORT: was dort nach dem Abmelden stehen soll.
  const PFLICHT = !!(window.KONTO && KONTO.an && window.DIENST.pflicht && !window.PROBE), TORWORT = 'gelbe-saecke/tor', drinnen = () => !PFLICHT || !!verein && verein.drin() && !verein.abgelaufen(); let vorTor = false, einlass = null, reingelassen = null; const drinSeit = new Promise((ok) => { reingelassen = ok; });

  // ---------------------------------------------------------------- Speichern
  const ablage = () => (art === 'eigen' ? ABLAGE : ABLAGE + '/verein');
  function laden(ort = ablage()) {
    try { const j = JSON.parse(localStorage.getItem(ort)); if (j && j.v === 2) return { h: j.h || {}, a: j.a || {}, p: j.p || {} }; } catch (e) { /* dann der alte oder ein leerer Stand */ }
    if (ort === ABLAGE) try { const j = JSON.parse(localStorage.getItem(ALT)); if (j && j.e && j.p) return verschoenern(GS.ausFassung1(j, D)); } catch (e) { /* unlesbar */ }
    return GS.leer();
  }
  function speichern() { try { localStorage.setItem(ablage(), JSON.stringify({ v: 2, ...stand })); speicherfehler = false; } catch (e) { if (!speicherfehler) melde(`Achtung: Dieses Handy speichert den Stand nicht (privates Fenster?). ${art === 'eigen' ? 'Vor dem Schließen bitte „Teilen“.' : 'Abgeglichen wird nur, solange die Karte offen ist.'}`, null, 9000); speicherfehler = true; } }
  function sichern() { speichern(); malen(); if (lauf) lauf.geaendert(); if (laufV) laufV.geaendert(); }
  const kopieVon = (o) => JSON.parse(JSON.stringify(o));
  // Ändert den Stand, trägt das in den Verlauf ein und gibt zurück, wie es rückgängig geht (als neue Änderung, damit es auch bei den anderen im Team ankommt)
  // opt: g = alle Häkchen auf einmal, r = Einträge, die damit zurückgenommen werden, ohne = nicht eintragen (fremde Angaben übernommen: die haben schon ihre eigene Zeit)
  function tat(f, opt = {}) {
    if (!darf()) { nurLesen(); return () => {}; } const vor = kopieVon(stand); f(); const ids = opt.ohne ? [] : verlauf.buche(vor, opt), nach = kopieVon(stand); sichern();
    return () => { const davor = kopieVon(stand); GS.zuruecknehmen(vor, nach, stand); verlauf.buche(davor, { g: opt.g, r: ids }); sichern(); frischen(); };
  }
  // Sperre vor allem, was etwas ändert; true = darf hier nicht
  function nurLesen() { if (darf()) return false; melde('Du liest hier nur mit.', ['Mitmachen', () => verein.teamBlatt(BEZIRK)]); return true; }
  const merke = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
  window.addEventListener('storage', (e) => { if (e.key === ablage() && map) { stand = laden(); malen(); frischen(); } });

  // ---------------------------------------------------------------- Meldung unten
  function melde(text, knopf, dauer = 6000) {
    clearTimeout(meldezeit); const m = $('meldung'), b = m.querySelector('button'); m.querySelector('span').textContent = text;
    b.hidden = !knopf; if (knopf) { b.textContent = knopf[0]; b.onclick = () => { m.hidden = true; knopf[1](); }; }
    m.classList.toggle('oben', !$('blatt').hidden && !$('blatt').classList.contains('hoch')); m.hidden = false; meldezeit = setTimeout(() => { m.hidden = true; }, dauer);
  }

  // ---------------------------------------------------------------- Blatt von unten; Zurück-Taste schließt es
  // Ein offenes Blatt ist ein eigener Schritt im Verlauf. Schließt es die Karte selbst, geht sie den Schritt zurück (rueckweg).
  let rueckweg = false, strich = null, boden = false;
  const seiteMerken = () => { if (!rueckweg && !(history.state && history.state.blatt)) history.pushState({ blatt: 1 }, ''); };
  const seiteWeg = () => { if (rueckweg || !(history.state && history.state.blatt)) return; rueckweg = true; history.back(); setTimeout(() => { rueckweg = false; }, 500); };
  window.addEventListener('popstate', () => { if (rueckweg) { rueckweg = false; if (modus || !$('blatt').hidden && !boden) seiteMerken(); return; } if (modus) modusAus(); else zu(); });
  // opt: nr (rote Nummer), hoch (ganzer Bildschirm), art, neu (zeichnet das Blatt neu, wenn das Team etwas ändert), boden (unterstes Blatt beim Anmelden: lässt sich nicht schließen)
  function blatt(titel, inhalt, opt = {}) {
    const b = $('blatt'); $('blatttitel').textContent = titel; if (opt.nr) $('blatttitel').prepend(el('span', { className: 'nr', style: 'margin-right:10px' }, String(opt.nr)));
    const i = $('blattinhalt'); i.replaceChildren(...inhalt.flat(9).filter(Boolean)); i.scrollTop = 0; b.classList.toggle('hoch', !!opt.hoch); if (!opt.still) $('meldung').hidden = true;
    b.hidden = false; boden = !!opt.boden; b.classList.toggle('boden', boden); if (boden) seiteWeg(); else seiteMerken(); offen = opt.art || 'text'; neuZeichnen = opt.neu || null;
  }
  function zu() { if (vorTor) { verein.tor(); return; } if ($('blatt').hidden) return; $('blatt').hidden = true; offen = neuZeichnen = null; waehle(null); seiteWeg(); }
  function frischen() {
    if (!neuZeichnen || $('blatt').hidden || modus) return; if (offen === 'liste') { liste_(); return; }
    const f = document.activeElement; if (f && /INPUT|TEXTAREA|SELECT/.test(f.tagName) && $('blatt').contains(f)) return; const i = $('blattinhalt'), y = i.scrollTop; neuZeichnen(); i.scrollTop = y;
  }
  const blattHoehe = () => { const b = $('blatt'); if (b.hidden || b.classList.contains('hoch')) return 0; const r = b.getBoundingClientRect(); return r.width > innerWidth * 0.8 ? r.height : 0; };
  // Freier Platz für den Ausschnitt k (in Metern): zwischen Kopf und Fuß, neben oder über dem Blatt und links neben oder über den Tasten, je nachdem, was größer wird
  function polster(k, rand = 24) {
    const da = (id) => { const r = $(id).getBoundingClientRect(); return r.height ? r : null; }, kopf = da('malkopf') || da('kopf'), fuss = da('malfuss') || da('leiste'), b = da('blatt'), t = da('tasten'), h = blattHoehe(), W = innerWidth, H = innerHeight;
    const p = { top: (kopf ? kopf.bottom : 0) + rand / 2, bottom: h ? h + 20 : (fuss ? H - fuss.top : 0) + rand / 2, left: b && b.width <= W * .8 ? b.right + 16 : rand, right: rand }; if (!t || h) return p;
    const neben = { ...p, right: W - t.left + 10 }, ueber = { ...p, bottom: H - t.top + 10 }, gross = (q) => Math.min((W - q.left - q.right) / (k[2] - k[0]), (H - q.top - q.bottom) / (k[3] - k[1])); return gross(neben) >= gross(ueber) ? neben : ueber;
  }

  // ---------------------------------------------------------------- Karte
  const meterbreit = (m, klein) => ['interpolate', ['exponential', 2], ['zoom'], 13, Math.max(klein, m / 6.33), 20, m / 0.0495];
  // Linie nur auf einer Straßenseite (o = -1 links, 1 rechts) oder über die ganze Breite (0); auf kleinen Stichwegen (n) schmaler
  const streifenbreit = (m, klein) => { const w = (z) => ['*', ['case', ['has', 'n'], .6, 1], ['case', ['==', ['get', 'o'], 0], z, z / 2]]; return ['interpolate', ['exponential', 2], ['zoom'], 13, w(Math.max(klein, m / 6.33)), 20, w(m / 0.0495)]; };
  const streifenlage = (m, klein) => { const w = (z) => ['*', ['case', ['has', 'n'], .6, 1], ['get', 'o'], z / 4]; return ['interpolate', ['exponential', 2], ['zoom'], 13, w(Math.max(klein, m / 6.33)), 20, w(m / 0.0495)]; };
  const LEER = { type: 'FeatureCollection', features: [] };
  const sammlung = (f) => ({ type: 'FeatureCollection', features: f });
  function stil() {
    const [w, s, o, n] = D.rahmen, weit = [[w - 1, s - 1], [o + 1, s - 1], [o + 1, n + 1], [w - 1, n + 1], [w - 1, s - 1]], art = (...a) => ['in', ['get', 'art'], ['literal', a]];
    const q = (d) => ({ type: 'geojson', data: d }), rund = { 'line-cap': 'round', 'line-join': 'round' };
    const text = (id, quelle, schrift, groesse, farbe, mehr = {}) => ({ id, type: 'symbol', source: quelle, minzoom: mehr.ab || 0, filter: mehr.filter || true, layout: { 'text-field': ['get', mehr.feld || 'name'], 'text-font': [schrift], 'text-size': groesse, 'text-padding': mehr.luft || 2, ...mehr.layout }, paint: { 'text-color': farbe, 'text-halo-color': '#fff', 'text-halo-width': mehr.hof || 1.6 } });
    const stufen = (...z) => ['interpolate', ['linear'], ['zoom'], ...z];
    return { version: 8, sources: { luft: LUFTBILD.quelle, flaechen: q(D.flaechen), wege: q(D.wege), haeuser: q(D.haeuser), nummern: q(D.nummern), namen: q(D.strassennamen), orte: q(D.orte), gruppen: q(D.gruppen), gruen: q(LEER), marker: q(LEER), wahl: q(LEER), bis: q(LEER), blass: q({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [weit, D.grenze] } }), grenze: q({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: D.grenze } }), probleme: { ...q(LEER), tolerance: .08 }, haken: q(LEER), genau: q(LEER), entwurf: q(LEER) },
      layers: [
        { id: 'grund', type: 'background', paint: { 'background-color': '#fbf9f4' } },
        { id: 'luft', type: 'raster', source: 'luft', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 150 } },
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
        { id: 'wahl-strasse', type: 'line', source: 'wahl', layout: rund, paint: { 'line-color': '#8fb3ec', 'line-width': streifenbreit(9, 7), 'line-offset': streifenlage(9, 7) } },
        { id: 'fertig', type: 'line', source: 'gruen', layout: rund, paint: { 'line-color': '#70bf73', 'line-width': streifenbreit(6.6, 4), 'line-offset': streifenlage(6.6, 4) } },
        { id: 'marker', type: 'line', source: 'marker', layout: rund, paint: { 'line-color': ['case', ['has', 'weg'], '#8a8a8a', '#ffd400'], 'line-width': streifenbreit(10, 9), 'line-offset': streifenlage(10, 9) } },
        { id: 'haeuser', type: 'fill', source: 'haeuser', minzoom: 13.5, paint: { 'fill-color': ['match', ['coalesce', ['feature-state', 'f'], 0], 2, '#7cc47f', 1, '#bfdcae', ['case', ['has', 'k'], '#eee8dd', '#dccfba']] } },
        { id: 'haeuser-rand', type: 'line', source: 'haeuser', minzoom: 15, paint: { 'line-color': ['case', ['has', 'k'], '#c9bfae', '#94866f'], 'line-width': stufen(15, .4, 17, 1, 20, 2) } },
        { id: 'blass', type: 'fill', source: 'blass', paint: { 'fill-color': '#fff', 'fill-opacity': .62, 'fill-antialias': false } },
        { id: 'grenze-hof', type: 'line', source: 'grenze', layout: { 'line-join': 'round', visibility: 'none' }, paint: { 'line-color': '#fff', 'line-opacity': .85, 'line-width': stufen(13, 6.5, 17, 11, 20, 17) } },
        { id: 'grenze', type: 'line', source: 'grenze', layout: { 'line-join': 'round' }, paint: { 'line-color': '#000', 'line-width': stufen(13, 3.5, 17, 7, 20, 12) } },
        { id: 'wahl-haeuser', type: 'line', source: 'haeuser', filter: ['==', ['id'], -1], paint: { 'line-color': FARBE.blau, 'line-width': stufen(13, 1.5, 17, 3.5, 20, 6) } },
        { id: 'problem-flaeche', type: 'fill', source: 'probleme', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': FARBE.rot, 'fill-opacity': ['case', ['has', 'alt'], 0, .05] } },
        { id: 'problem-hof', type: 'line', source: 'probleme', filter: ['==', ['geometry-type'], 'Polygon'], layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-opacity': .75, 'line-width': stufen(13, 4.5, 17, 8, 20, 11) } },
        { id: 'problem-linie', type: 'line', source: 'probleme', filter: ['==', ['geometry-type'], 'Polygon'], layout: { 'line-join': 'round' }, paint: { 'line-color': FARBE.rot, 'line-opacity': ['case', ['has', 'alt'], .35, 1], 'line-width': stufen(13, 2.5, 17, 5, 20, 7) } },
        { id: 'genau', type: 'fill', source: 'genau', paint: { 'fill-color': FARBE.blau, 'fill-opacity': .13 } },
        { id: 'entwurf-hof', type: 'line', source: 'entwurf', layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-opacity': .8, 'line-width': 9 } },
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
        { id: 'bis', type: 'symbol', source: 'bis', minzoom: 14, layout: { 'icon-image': ['get', 'bild'], 'icon-anchor': 'bottom', 'icon-size': stufen(14, .8, 17, 1.05), 'icon-allow-overlap': true, 'icon-padding': 0 } },
// weitere Teile derselben Problemstelle: in der Übersicht nur, wo Platz ist, damit sie keine andere Nummer verdecken
        { id: 'marken-weitere', type: 'symbol', source: 'probleme', filter: ['all', ['==', ['geometry-type'], 'Point'], ['has', 'w']], layout: { 'icon-image': ['concat', 'nr-', ['get', 'nr']], 'icon-size': stufen(12.5, .72, 15, .9, 17, 1.1), 'icon-allow-overlap': ['step', ['zoom'], false, 15.5, true], 'icon-ignore-placement': false, 'icon-padding': 0 } },
        { id: 'marken', type: 'symbol', source: 'probleme', filter: ['all', ['==', ['geometry-type'], 'Point'], ['!', ['has', 'w']]], layout: { 'icon-image': ['concat', 'nr-', ['get', 'nr']], 'icon-size': stufen(12.5, .72, 15, .9, 17, 1.1), 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'icon-padding': 0 } },
      ] };
  }
  // ---------------------------------------------------------------- Luftbild
  // Dieselbe Karte auf dem Foto: nur Farben und sichtbare Ebenen wechseln. Straßen bleiben als feine Linien, unter Bäumen sieht man sie auf dem Foto nicht.
  // Der dunkle Grund hält alles lesbar, solange Bilder laden oder ohne Netz fehlen. Geholt und aufgehoben werden sie in luftbild.js.
  const NUR_KARTE = ['flaechen', 'baeche', 'rand-zufahrt', 'rand-strasse', 'bahn', 'bahn-weiss', 'u-flaechen', 'u-fluss', 'u-maske', 'u-schleier', ...['innen', 'aussen'].flatMap((q) => ['strasse', 'haupt', 'bahn'].map((a) => `u-${q}-${a}`))], NUR_LUFT = ['luft', 'grenze-hof'], HELL = '#35e04f';
  const LUFTFARBEN = {
    grund: { 'background-color': '#3c463d' }, blass: { 'fill-opacity': .5 }, zufahrt: { 'line-width': meterbreit(1.1, .8), 'line-opacity': .5 }, strasse: { 'line-width': meterbreit(2, 1.1), 'line-opacity': .55 }, haupt: { 'line-width': meterbreit(3, 1.8), 'line-opacity': .6 },
    wege: { 'line-color': '#fff', 'line-opacity': .75 }, treppen: { 'line-color': '#fff', 'line-opacity': .75 }, 'wahl-strasse': { 'line-color': '#5aa2ff', 'line-opacity': .72 }, fertig: { 'line-color': HELL, 'line-opacity': .72 },
    haeuser: { 'fill-color': HELL, 'fill-opacity': ['match', ['coalesce', ['feature-state', 'f'], 0], 2, .5, 1, .28, 0] }, 'haeuser-rand': { 'line-color': ['case', ['has', 'k'], '#ffffff66', '#fffffff0'], 'line-width': ['interpolate', ['linear'], ['zoom'], 15, .5, 17, 1.3, 20, 2.4] },
    'wahl-haeuser': { 'line-color': '#2f86ff' }, 'problem-hof': { 'line-opacity': .95 }, genau: { 'fill-opacity': .25 }, 't-namen': { 'text-halo-width': 2.4 }, 't-nummern': { 'text-halo-width': 2.2 }, 't-zusatz': { 'text-halo-width': 1.9 }, 't-nachbar-nr': { 'text-color': '#555' }, 't-nachbar': { 'text-color': '#555' },
    'u-gebiet': { 'fill-opacity': .55 }, 'u-gebiet-naht': { 'line-opacity': 0 }, 'u-ohne': { 'fill-opacity': .5 }, 'u-nachbargebiet': { 'fill-opacity': .45 }, 'u-grenzen': { 'line-color': '#fff' },
  };
  let luft = false, bildUhr = null, bildGemeldet = false; const kartenfarben = {};
  function ansicht(an) {
    luft = an; bildGemeldet = false; merke(ANSICHT, an ? 'luft' : null);
    for (const id of NUR_KARTE) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', an ? 'none' : 'visible'); for (const id of NUR_LUFT) map.setLayoutProperty(id, 'visibility', an ? 'visible' : 'none');
    for (const id in LUFTFARBEN) if (map.getLayer(id)) for (const f in LUFTFARBEN[id]) { const k = id + ' ' + f; if (!(k in kartenfarben)) kartenfarben[k] = map.getPaintProperty(id, f); map.setPaintProperty(id, f, an ? LUFTFARBEN[id][f] : kartenfarben[k]); }
    document.body.classList.toggle('luft', an); $('k-luft').lastElementChild.textContent = an ? 'Karte' : 'Luftbild'; quelle();
  }
  const monat = (d) => new Date(d + 'T12:00').toLocaleDateString('de-DE', { month: 'short', year: 'numeric' }), quelle = () => { $('quelle').textContent = luft ? `© OpenStreetMap · Luftbild LGL${D.luftbild ? ', ' + monat(D.luftbild[0]) : ''} · mehr` : '© OpenStreetMap · LGL · mehr'; };
  // Einmal Bescheid sagen, wenn auch der zweite Versuch nichts bringt oder sich 15 Sekunden nichts tut
  function keinBild() { if (!luft || bildGemeldet || modus) return; bildGemeldet = true; melde('Hier lädt das Luftbild gerade nicht, wohl schlechtes Netz.', ['Zur Karte', () => ansicht(false)], 9000); }
  function luftbildAn() {
    LUFTBILD.sag = (art) => {
      if (art === 'fehlt') { keinBild(); return; } if (art === 'da') bildGemeldet = false; else document.body.classList.toggle('laedt', art === 'laedt');
      clearTimeout(bildUhr); if (art !== 'fertig') bildUhr = setTimeout(() => { if (document.body.classList.contains('laedt')) keinBild(); }, 15000);
    };
    window.addEventListener('online', () => { const l = LUFTBILD.fehlende(); if (luft && l.length) map.refreshTiles('luft', l); }); $('k-luft').onclick = () => ansicht(!luft); if (merke(ANSICHT) === 'luft') ansicht(true);
  }
  function kreis(text, farbe) {
    const g = 30, k = 3, c = el('canvas', { width: g * k, height: g * k }), x = c.getContext('2d'); x.scale(k, k);
    x.beginPath(); x.arc(g / 2, g / 2, g / 2 - 1.5, 0, 7); x.fillStyle = farbe; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke();
    if (text === '✓') { x.beginPath(); x.moveTo(8.5, 15.5); x.lineTo(13, 20); x.lineTo(21.5, 10.5); x.lineWidth = 3.6; x.lineCap = x.lineJoin = 'round'; x.stroke(); }
    else { x.fillStyle = '#fff'; x.font = `700 ${text.length > 1 ? 16 : 19}px "Karte Bold",sans-serif`; x.textAlign = 'center'; x.fillText(text, g / 2, g / 2 + (text.length > 1 ? 5.7 : 6.8)); }
    return x.getImageData(0, 0, g * k, g * k);
  }
  // Gelbes Schild mit Spitze: bis zu dieser Hausnummer ist ein angefangener Abschnitt erledigt
  function schild(text) {
    const k = 3, c = el('canvas', { width: 10, height: 10 }); let x = c.getContext('2d'); const schrift = '700 15px "Karte Bold",sans-serif'; x.font = schrift; const b = Math.ceil(x.measureText(text).width) + 15, r = 6, u = 22.5, l = 1.2, o = b - 1.2; c.width = b * k; c.height = 31 * k; x = c.getContext('2d'); x.scale(k, k);
    x.beginPath(); x.moveTo(l + r, l); x.arcTo(o, l, o, u, r); x.arcTo(o, u, l, u, r); x.lineTo(b / 2 + 5, u); x.lineTo(b / 2, 29.6); x.lineTo(b / 2 - 5, u); x.arcTo(l, u, l, l, r); x.arcTo(l, l, o, l, r); x.closePath(); x.fillStyle = '#ffd400'; x.fill(); x.lineWidth = 1.6; x.lineJoin = 'round'; x.strokeStyle = '#1b1b1b'; x.stroke();
    x.fillStyle = '#1b1b1b'; x.font = schrift; x.textAlign = 'center'; x.fillText(text, b / 2, 17.2); return x.getImageData(0, 0, b * k, 31 * k);
  }

  // ---------------------------------------------------------------- Kartendaten in Metern, für Antippen und Umrisse
  function vermessen() {
    const m = FORM.meter(D.rahmen), E = GS.einheiten(D), haeuser = [], gebaeude = [], stuecke = [], ort = [];
    D.haeuser.features.forEach((f, i) => { f.id = i; const e = f.properties.e; if (f.properties.k && !e) return; for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) { const r = p[0].map(m.hin), h = { i, e: e || [], r, k: FORM.kasten(r) }; gebaeude.push(h); if (e) haeuser.push(h); } });
    const nummern = D.nummern.features.filter((f) => f.properties.r < 3).map((f) => ({ ...f.properties, p: m.hin(f.geometry.coordinates), g: f.geometry.coordinates }));
    for (const q of nummern) if (!ort[q.e] || (!q.r && ort[q.e].r)) ort[q.e] = q;
    for (const q of D.strecken) q.t.forEach((t, i) => { const l = q.c.slice(t[0], (q.t[i + 1] ? q.t[i + 1][0] : q.c.length - 1) + 1).map(m.hin); stuecke.push({ li: t[1], re: t[2], n: q.n, l, k: FORM.kasten(l) }); });
    const wege = D.wege.features.filter((f) => ['strasse', 'haupt', 'zufahrt'].includes(f.properties.art)).flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates)).map((c) => { const l = c.map(m.hin); return { l, k: FORM.kasten(l) }; });
    const mit = new Set(haeuser.flatMap((h) => h.e)); return { ...m, haeuser, gebaeude, nummern, ort, stuecke, wege, ohneHaus: E.filter((e) => !mit.has(e.i)).map((e) => e.i) };
  }
  function aufLinie(l, t) { let r = FORM.laenge(l) * t; for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (r <= d) return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * r / (d || 1), l[i - 1][1] + (l[i][1] - l[i - 1][1]) * r / (d || 1)]; r -= d; } return l[l.length - 1]; }
  const proPunkt = () => 40075016.7 * Math.cos(D.rahmen[1] * Math.PI / 180) / (512 * Math.pow(2, map.getZoom()));         // Meter je Bildpunkt
  const links = (p, l) => { let m = Infinity, s = 0; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], d = FORM.abstand(p, a, b); if (d < m) { m = d; s = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); } } return s > 0; };
  // Welche Hausnummer ist gemeint? nur: Menge der erlaubten. strasse: getippt wurde auf die Straße, nicht auf ein Haus
  function treffer(lngLat, nur, weit = 30) {
    const p = M.hin([lngLat.lng, lngLat.lat]); let best = null, m = weit * proPunkt();
    const nah = (k) => p[0] > k[0] - m && p[0] < k[2] + m && p[1] > k[1] - m && p[1] < k[3] + m, frei = (i) => !nur || nur.has(i), weg = (i) => Math.hypot(M.ort[i].p[0] - p[0], M.ort[i].p[1] - p[1]);
    for (const h of M.haeuser) if (nah(h.k)) { const l = h.e.filter(frei); if (!l.length) continue; const d = FORM.innen(p, h.r) ? 0 : FORM.zurLinie(p, h.r); if (d < m) { m = d; best = { e: l.sort((a, b) => weg(a) - weg(b))[0] }; } }
    for (const i of M.ohneHaus) if (frei(i)) { const d = Math.max(.005, weg(i) - 5); if (d < m) { m = d; best = { e: i }; } }
    for (const q of M.stuecke) if (m > 0 && nah(q.k)) { const d = Math.max(.01, FORM.zurLinie(p, q.l) - 4); if (d < m) { const l = links(p, q.l) ? [q.li, q.re] : [q.re, q.li], e = l.find(frei); if (e !== undefined) { m = d; best = { e, strasse: true }; } } }
    return best;
  }
  const huelle = (l) => [Math.min(...l.map((k) => k[0])), Math.min(...l.map((k) => k[1])), Math.max(...l.map((k) => k[2])), Math.max(...l.map((k) => k[3]))];
  function kastenVon(l) { const s = new Set(l); return huelle([...M.haeuser.filter((h) => h.e.some((i) => s.has(i))), ...M.stuecke.filter((q) => s.has(q.li) || s.has(q.re))].map((q) => q.k).concat(l.map((i) => [...M.ort[i].p, ...M.ort[i].p]))); }
  const ringe = (p) => (p.vonHand ? p.umriss.map((r) => { const q = FORM.glatt(r.map(M.hin)); return [...q, q[0]].map(M.her); }) : p.umriss);
  // Nummer sitzt auf der roten Linie, möglichst weit weg von Hausnummern
  function markenpunkt(r) {
    const m = r.map(M.hin), k = FORM.kasten(m), nah = M.nummern.filter((q) => q.r < 2 && q.p[0] > k[0] - 30 && q.p[0] < k[2] + 30 && q.p[1] > k[1] - 30 && q.p[1] < k[3] + 30); let best = null;
    const l = [...m, m[0]], n = Math.max(12, Math.min(140, Math.round(FORM.laenge(l) / 5)));
    for (let i = 0; i < n; i++) { const q = aufLinie(l, i / n); let d = 45; for (const h of nah) d = Math.min(d, Math.hypot(h.p[0] - q[0], h.p[1] - q[1])); const wert = d + (q[1] - k[1]) / (k[3] - k[1] + 1) * 6; if (!best || wert > best[0]) best = [wert, q]; }
    return M.her(best[1]);
  }
  const gerundet = (r) => r.map(M.her).map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5]);
  // Früher von Hand gezogene Umrisse bekommen auch eine schöne Form
  function verschoenern(z) { for (const s in z.p) { const u = z.p[s].u; if (u && u[0]) u[0] = u[0].map((r) => { const q = FORM.strichFlaeche(r.map(M.hin)); return q ? gerundet(FORM.formen(q, M.gebaeude, M.wege)[0].ring) : r; }); } return z; }

  // ---------------------------------------------------------------- Stand auf die Karte bringen
  const punkt = (g, eig) => ({ type: 'Feature', properties: eig || {}, geometry: { type: 'Point', coordinates: g } });
  // Straßenlinien, soweit die Häuser links oder rechts dazugehören
  function streifen(ist) {
    const aus = [];
    for (const q of D.strecken) for (let i = 0, j; i < q.t.length; i = j) {
      const art = (t) => (ist(t[1]) ? 1 : 0) + (ist(t[2]) ? 2 : 0), a = art(q.t[i]); for (j = i + 1; j < q.t.length && art(q.t[j]) === a;) j++;
      if (a) aus.push({ type: 'Feature', properties: { o: [0, -1, 1, 0][a], ...(q.n ? { n: 1 } : {}) }, geometry: { type: 'LineString', coordinates: q.c.slice(q.t[i][0], (j < q.t.length ? q.t[j][0] : q.c.length - 1) + 1) } });
    }
    return aus;
  }
  const hakenOrte = new Map(), hausStand = [];
  function hakenort(a) {                                                 // Mitte des längsten Straßenstücks, bei nur einer Seite dorthin gerückt
    const s = a.id + a.e.length + a.e[0].k + a.e[a.e.length - 1].k; if (hakenOrte.has(s)) return hakenOrte.get(s); const meine = new Set(a.e.map((e) => e.i)); let best = null, p;
    for (const f of streifen((i) => meine.has(i))) { const l = f.geometry.coordinates.map(M.hin), L = FORM.laenge(l) / (f.properties.n ? 3 : 1); if (!best || L > best.L) best = { l, L, o: f.properties.o }; }
    if (best) { p = aufLinie(best.l, .5); if (best.o) { const u = aufLinie(best.l, .47), v = aufLinie(best.l, .53), d = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; p = [p[0] + (v[1] - u[1]) / d * 7 * best.o, p[1] - (v[0] - u[0]) / d * 7 * best.o]; } } else p = a.e.reduce((q, e) => [q[0] + M.ort[e.i].p[0] / a.e.length, q[1] + M.ort[e.i].p[1] / a.e.length], [0, 0]);
    hakenOrte.set(s, M.her(p)); return hakenOrte.get(s);
  }
  // Kopfzeile: der offene Bezirk oder, weit genug herausgezoomt, alle zusammen (uebersicht.js)
  function kopf(f = GS.fortschritt(D, stand)) {
    const u = ueb && ueb.an() && ueb.kopf(); $('bezirk').textContent = u ? u.titel : D.name + (darf() ? '' : ' · nur lesen'); $('k-marker').hidden = !!u || !darf();
    $('stand').textContent = u ? u.text : f.nf ? `✓ ${GS.zahl(f.wf)} von ca. ${GS.zahl(f.w)} Wohneinheiten` : GS.einheitenText(f.w); $('balken').firstElementChild.style.width = (u ? u.prozent : f.ganz ? 100 : GS.prozent(f.wf, f.w)) + '%';
  }
  const hierIn = (t) => (ueb && ueb.an() ? `${t} in ${D.name}` : t);      // von der Gesamtkarte aus: dazusagen, welcher Bezirk gemeint ist
  function malen() {
    const f = GS.fortschritt(D, stand); AB = GS.abschnitte(D, stand); for (const a of AB) for (const e of a.e) zuAb[e.i] = a; if (verlauf) verlauf.veraltet();
    kopf(f); if (ueb && ueb.an()) ueb.male(); P = GS.probleme(D, stand); if (!map || !map.getSource('haken')) return;
    const z = (modus && modus.probe) || stand, ab = z === stand ? AB : GS.abschnitte(D, z), da = D.e.map((e) => GS.da(z, e));      // probe: Vorschau, noch nicht gespeichert
    D.haeuser.features.forEach((h, i) => { const e = h.properties.e; if (!e) return; const n = e.filter((q) => da[q]).length, neu = n === e.length ? 2 : n ? 1 : 0; if ((hausStand[i] || 0) !== neu) { hausStand[i] = neu; map.setFeatureState({ source: 'haeuser', id: i }, { f: neu }); } });
    map.getSource('gruen').setData(sammlung(streifen((i) => da[i]))); map.getSource('haken').setData(sammlung(ab.filter((a) => a.ganz).map((a) => punkt(hakenort(a)))));
    map.getSource('bis').setData(sammlung(ab.filter((a) => a.nf && !a.ganz).flatMap((a) => GS.kanten(a, z)).filter((k) => z === stand || !modus.wisch || GS.da(stand, k.e)).map((k) => { const t = 'bis ' + k.e.n; if (!map.hasImage(t)) map.addImage(t, schild(t), { pixelRatio: 3 }); return punkt(M.ort[k.e.i].g, { bild: t }); })));
    const fl = [], pk = [];
    for (const p of P) {
      if (p.weg) continue; const alt = modus && modus.art === 'malen' && modus.s === p.s, r = ringe(p); if (!map.hasImage('nr-' + p.nr)) map.addImage('nr-' + p.nr, kreis(String(p.nr), FARBE.rot), { pixelRatio: 3 });
      const gross = (q) => { const k = FORM.kasten(q); return (k[2] - k[0]) * (k[3] - k[1]); }, erster = r.reduce((a, q) => (!a || gross(q) > gross(a) ? q : a), null);
      for (const q of r) { fl.push({ type: 'Feature', properties: alt ? { alt: 1 } : {}, geometry: { type: 'Polygon', coordinates: [q] } }); if (!alt) pk.push(punkt(markenpunkt(q), { nr: p.nr, s: p.s, ...(q === erster ? {} : { w: 1 }) })); }
    }
    map.getSource('probleme').setData(sammlung([...fl, ...pk]));
  }
  function waehle(l) {                                                   // l: Hausnummern (Einheiten), blau hervorheben
    auswahl = l && l.length ? new Set(l.map((e) => e.i)) : null; if (!map || !map.getSource('haken')) return;
    map.getSource('wahl').setData(auswahl ? sammlung(streifen((i) => auswahl.has(i))) : LEER); map.setFilter('wahl-haeuser', ['in', ['id'], ['literal', auswahl ? [...new Set(M.haeuser.filter((h) => h.e.some((i) => auswahl.has(i))).map((h) => h.i))] : []]]);
  }
  // Ausschnitt so legen, dass das Gewählte neben oder über dem Blatt zu sehen ist
  function hin(k, zoom = 18, immer = false) {
    const p = polster(k), c = map.getContainer(), so = [map.project(M.her([k[0], k[3]])), map.project(M.her([k[2], k[1]]))];
    const sichtbar = so[0].x >= p.left - 12 && so[0].y >= p.top - 12 && so[1].x <= c.clientWidth - p.right + 12 && so[1].y <= c.clientHeight - p.bottom + 12, gross = Math.max(so[1].x - so[0].x, so[1].y - so[0].y);
    if (!immer && sichtbar && gross > 60) return;
    map.fitBounds([M.her([k[0], k[1]]), M.her([k[2], k[3]])], { padding: p, maxZoom: zoom, duration: 600 });
  }

  // ---------------------------------------------------------------- Straße / Abschnitt
  const indizes = (l) => l.map((e) => e.i), offene = (l) => l.filter((e) => !GS.da(stand, e)), problem = (s) => P.find((p) => p.s === s);
  // Mit Konto steht an Häkchen und Kommentaren, von wem sie sind, auch an wieder geöffneten Häusern
  const vonMir = () => (art === 'bearbeiten' ? [verein.kurz()] : []), wer = (l) => (verein ? verein.werSind(l) : '');
  function setze(l, wert) { for (const e of l) if (GS.da(stand, e) !== !!wert) stand.h[e.k] = [wert ? 1 : 0, GS.neueZeit(stand.h[e.k]), ...vonMir()]; }
  // Häuser auf erledigt oder offen setzen, mit Meldung und Rückgängig
  function abhaken(l, wert, text) {
    if (nurLesen()) return; const z = tat(() => setze(l, wert)); if (wert && navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});
    if (offen === 'liste') liste_(); else zu(); melde(text, ['Rückgängig', z]);
  }
  const gross = (t) => t[0].toUpperCase() + t.slice(1);
  const ganzeStrasse = (name) => (/(straße|weg|gasse|platz|gässle)$/i.test(name) ? name : 'Straße ' + name);
  // w: haus = angetippte Hausnummer, adresse = gesuchte Adresse, still = nur auffrischen
  function abschnittBlatt(id, w = {}) {
    const a = AB.find((q) => q.id === id); if (!a) { zu(); return; } const name = a.s, inhalt = [], eine = a.strassen.length === 1, str = eine ? D.e.filter((e) => e.s === name) : [], rest = offene(a.e), haus = w.haus && a.e.includes(w.haus) ? w.haus : null, von = wer(a.wer); waehle(a.e);
    if (w.adresse) inhalt.push(satz(`Haus Nr. ${w.adresse}${haus ? ' · ' + GS.einheitenText(haus.w) : ''}`, 'fett')); inhalt.push(leise(`${w.adresse ? 'Abschnitt ' : ''}${GS.nummern(D, a)} · ${GS.einheitenText(a.w)}`));
    if (a.ganz) inhalt.push(satz(von ? `✓ Erledigt von ${von}, ${a.wer.length > 1 ? 'zuletzt ' : ''}${GS.wann(a.zeit)}` : `✓ Erledigt am ${GS.zeit(a.zeit)}`, 'fertig'), darf() ? taste('rand', 'Doch noch offen', () => abhaken(a.e, 0, `${name} ist wieder offen`)) : null);
    else {
      if (!a.nf) inhalt.push(verlauf.wiederOffen(a.e));
      if (a.nf) { const k = GS.kantenText(a, stand); inhalt.push(satz('✓ ' + ([k && gross(k) + ' erledigt', a.w && `${GS.zahl(a.wf)} von ${GS.zahl(a.w)} Wohneinheiten`, rest.length < 4 && 'noch offen: ' + hausliste(rest)].filter(Boolean).join(', ') || 'Teilweise erledigt') + (von ? `, von ${von}, ${GS.wann(a.zeit)}` : ''), 'fertig')); }
      if (darf()) inhalt.push(taste('gruen', a.nf ? '✓ Der Rest ist auch erledigt' : eine && str.length === a.e.length ? '✓ Erledigt' : '✓ Dieser Abschnitt ist erledigt', () => abhaken(rest, 1, `${name} erledigt`)));
    }
    const marke = haus && GS.kanten(a, stand).some((k) => k.e === haus);                  // steht hier schon das gelbe Schild?
    if (a.e.length > 1 && darf()) inhalt.push(taste('rand', marke ? 'Nur bis zu einem anderen Haus …' : haus ? `Nur bis Nr. ${haus.n} erledigt …` : 'Nur bis zu einem Haus erledigt …', () => bisModus(a, marke ? null : haus)));
    if (darf() && eine && str.length > a.e.length && offene(str).length > rest.length) inhalt.push(taste('rand', [`✓ Ganze ${ganzeStrasse(name)} ist erledigt`, el('small', {}, GS.einheitenText(GS.summe(str)))], () => abhaken(offene(str), 1, `${name} erledigt`)));
    for (const p of P) if (!p.weg && ringe(p).some((r) => { const m = r.map(M.hin); return a.e.some((e) => FORM.innen(M.ort[e.i].p, m)); })) inhalt.push(stelleKnopf(p));
    inhalt.push(verlauf.hier(haus ? [haus] : a.e, haus ? `Verlauf von Nr. ${haus.n}` : 'Verlauf', () => { const b = zuAb[(haus || a.e[0]).i]; abschnittBlatt(b.id, { ...w, still: true }); }));
    inhalt.push(...(darf() ? [el('div', { className: 'paar' }, a.nf && !a.ganz ? taste('rand flach', 'Alles wieder offen', () => abhaken(a.e, 0, `${name} ist wieder offen`)) : null, taste('rand flach', 'Abschnitt ändern …', () => aendernBlatt(id)))] : verein.mitlesen(BEZIRK)));
    blatt(name, inhalt, { art: 'abschnitt', still: w.still, neu: () => { const b = zuAb[(haus || a.e[0]).i]; abschnittBlatt(b.id, { ...w, still: true }); } }); if (!w.still) hin(kastenVon(indizes(a.e)), 17.4);
  }
  const hausliste = (l) => { const s = [...new Set(l.map((e) => e.s))]; return s.map((x) => (s.length > 1 ? x + ' ' : '') + 'Nr.\u00a0' + l.filter((e) => e.s === x).map((e) => e.n).join(', ')).join(', '); };
  const stelleKnopf = (p) => el('button', { type: 'button', className: 'stelle', onclick: () => problemBlatt(p.s) }, el('span', { className: 'nr' }, String(p.nr)), el('span', {}, el('b', {}, 'Problemstelle ' + p.name), el('br'), el('span', { className: 'leise' }, p.kommentare.length || p.hinweis ? 'Hinweise lesen' : 'Noch kein Hinweis')));
  const zeile = (titel, klein, tun, haken) => el('li', {}, el('button', { type: 'button', onclick: tun }, el('span', {}, el('b', {}, titel), el('small', {}, klein))), !haken || !(darf() || haken.nf) ? null : darf() ? el('button', { type: 'button', className: 'haken ' + (haken.ganz ? 'ganz' : haken.nf ? 'halb' : ''), 'aria-pressed': String(!!haken.ganz), 'aria-label': `${haken.name} erledigt`, onclick: haken.tun }, el('i', {}, '✓'))
    : el('span', { className: 'haken ' + (haken.ganz ? 'ganz' : haken.nf ? 'halb' : ''), role: 'img', 'aria-label': `${haken.name}: ${haken.ganz ? 'erledigt' : haken.nf ? 'teilweise erledigt' : 'offen'}` }, el('i', {}, '✓')));
  const standText = (q) => (q.ganz ? `${GS.einheitenText(q.w)}, erledigt` : q.nf ? `${GS.zahl(q.wf)} von ${GS.einheitenText(q.w).replace('keine Wohneinheiten bekannt', '0 Wohneinheiten')} erledigt` : GS.einheitenText(q.w));

  const einfach = (t) => t.toLowerCase().replace(/ß/g, 'ss').replace(/strasse|str\.?(?=\s|\d|$)/g, 'str').replace(/[^a-z0-9äöü]/g, '');
  let suche = '';
  function liste_() {
    const f = GS.fortschritt(D, stand), m = /^(.*?[^\d\s\/])\s*(\d+(?:\s*\/\s*\d+)?)\s*$/.exec(suche), wort = einfach(m ? m[1] : suche), nr = m ? m[2].replace(/\s/g, '') : null, ul = $('strassenliste'); if (!ul) return;
    $('rest').textContent = f.ganz ? 'Alles erledigt.' : f.nf ? `Noch offen: ca. ${GS.zahl(f.w - f.wf)} von ${GS.zahl(f.w)} Wohneinheiten` : `Zusammen ${GS.einheitenText(f.w)}`;
    const zeilen = []; let passend = f.strassen.filter((s) => einfach(s.name).includes(wort)); if (nr && passend.some((s) => einfach(s.name).startsWith(wort))) passend = passend.filter((s) => einfach(s.name).startsWith(wort));
    if (nr) for (const h of M.nummern.filter((h) => h.t === nr && passend.some((s) => s.name === h.s)).slice(0, 8)) zeilen.push(zeile(`${h.s} ${h.t}`, 'Haus auf der Karte zeigen', () => zeigeHaus(h)));
    for (const s of passend) zeilen.push(zeile(s.name, standText(s), () => strasseBlatt(s.name), { ...s, tun: () => abhaken(s.e, s.ganz ? 0 : 1, s.ganz ? `${s.name} ist wieder offen` : `${s.name} erledigt`) }));
    ul.replaceChildren(...(zeilen.length ? zeilen : [el('li', {}, el('p', { className: 'leise', style: 'padding:14px 0' }, nr ? 'Diese Hausnummer gibt es im Bezirk nicht.' : 'Keine Straße gefunden.'))]));
  }
  function strassenBlatt() {
    suche = ''; const feld = el('input', { type: 'text', inputMode: 'text', placeholder: 'Straße oder Adresse suchen', autocomplete: 'off', 'aria-label': 'Straße oder Adresse suchen', enterKeyHint: 'search', oninput: (e) => { suche = e.target.value.trim(); liste_(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); const b = $('strassenliste').querySelector('li>button'); if (b && suche) b.click(); } } });
    feld.setAttribute('autocorrect', 'off'); feld.setAttribute('spellcheck', 'false');
    waehle(null); blatt(hierIn('Straßen'), [el('div', { className: 'feld' }, feld), el('p', { className: 'leise', id: 'rest' }), el('ul', { className: 'liste', id: 'strassenliste' })], { hoch: true, art: 'liste', neu: liste_ }); liste_();
  }
  function strasseBlatt(name, still) {
    const alle = AB.filter((a) => a.strassen.includes(name)); if (alle.length === 1) { abschnittBlatt(alle[0].id, { still }); if (!still) hin(kastenVon(indizes(alle[0].e)), 17.4, true); return; }
    const l = D.e.filter((e) => e.s === name), rest = offene(l); waehle(l);
    blatt(name, [leise(`${GS.einheitenText(GS.summe(l))} in ${alle.length} Abschnitten`), !rest.length ? satz('✓ Alles erledigt', 'fertig') : darf() ? taste('gruen', '✓ Ganze Straße ist erledigt', () => abhaken(rest, 1, `${name} erledigt`)) : null,
      el('ul', { className: 'liste' }, alle.map((a) => { const n = GS.nummern(D, a); return zeile(n, standText(a), () => abschnittBlatt(a.id), { ...a, name: `${name} ${n}`, tun: () => { const z = tat(() => setze(a.e, a.ganz ? 0 : 1)); strasseBlatt(name, true); melde(`${n} ${a.ganz ? 'wieder offen' : 'erledigt'}`, ['Rückgängig', z]); } }); })), verlauf.hier(l, 'Verlauf', () => strasseBlatt(name, true))], { art: 'strasse', still, neu: () => strasseBlatt(name, true) });
    if (!still) hin(kastenVon(indizes(l)), 17.4, true);
  }
  function zeigeHaus(h) { abschnittBlatt(zuAb[h.e].id, { haus: D.e[h.e], adresse: h.t }); hin([h.p[0] - 25, h.p[1] - 25, h.p[0] + 25, h.p[1] + 25], 18, true); nadelAn(h.g); }
  let nadel; const nadelWeg = () => { if (nadel) nadel.remove(); nadel = null; }; function nadelAn(g) { nadelWeg(); nadel = new maplibregl.Marker({ color: FARBE.blau }).setLngLat(g).addTo(map); }

  // ---------------------------------------------------------------- Modus: Häuser auswählen oder einkreisen
  // Kopf und Leiste verschwinden; oben steht, was zu tun ist, unten sind die Tasten.
  // m: art, klasse (rot, gruen, blau), titel, tasten() -> Reihen aus Tasten, finger (ein Finger zeichnet), tippt(Ort), strich(Ring), zurueck() nach dem Abbrechen
  function modusAn(m) {
    if (!$('blatt').hidden) { $('blatt').hidden = true; offen = neuZeichnen = null; } waehle(null); nadelWeg(); $('meldung').hidden = true; seiteMerken();
    modus = m; document.body.classList.add('malt'); document.body.classList.toggle('blauer', m.klasse === 'blau'); $('malkopf').className = 'k-' + m.klasse; $('malkopf').hidden = $('malfuss').hidden = false; $('maltitel').textContent = m.titel;
    if (m.finger) map.cooperativeGestures.enable(); if (m.finger || m.wisch) map.doubleClickZoom.disable(); malen();
  }
  const malText = (t) => { $('maltext').textContent = t; };
  const malTasten = (...reihen) => $('malfuss').replaceChildren(...reihen.map((r) => el('div', { className: 'paar' }, r)));
  function modusEnde() { const m = modus; if (m.aus) m.aus(); modus = null; strichWeg(); document.body.classList.remove('malt'); $('malkopf').hidden = $('malfuss').hidden = true; map.getSource('entwurf').setData(LEER); if (m.finger) map.cooperativeGestures.disable(); if (m.finger || m.wisch) map.doubleClickZoom.enable(); waehle(null); malen(); return m; }
  function modusAus() { if (!modus) return; const m = modusEnde(); seiteWeg(); if (m.zurueck) m.zurueck(); }                  // Abbrechen

  // Teilstand: bis zu welchem Haus sind die Säcke verteilt?
  function bisModus(a, haus) {
    const ziele = new Map(), erlaubt = new Set(indizes(a.e)), einseitig = a.e.every((e) => e.g === a.e[0].g); let seite = false, letztes = null, an = [], aus = [], wort = '';
    const fuer = (e) => e.s + (seite ? '|' + e.g : '');
    const setz = (e) => { const v = GS.vorschlag(a, e, stand); if (!letztes) seite = v.seite; letztes = e; const alt = ziele.get(fuer(e)); ziele.set(fuer(e), { e, zurueck: alt ? alt.zurueck : v.zurueck }); rechne(); };
    const rechne = () => {
      an = []; aus = []; for (const z of ziele.values()) { const [x, y] = GS.bisHaus(a, z.e, { zurueck: z.zurueck, seite }, stand); an.push(...x); aus.push(...y); }
      const h = { ...stand.h }; for (const e of aus) h[e.k] = [0, 0]; for (const e of an) h[e.k] = [1, 0]; modus.probe = an.length ? { ...stand, h } : null; malen(); const w = GS.summe(a.e.filter((e) => h[e.k] && h[e.k][0]));
      const z = letztes && ziele.get(fuer(letztes)), ab = z && z.zurueck ? a.e.filter((e) => fuer(e) === fuer(letztes)).pop() : null; wort = z ? GS.bisText(letztes, ab !== letztes && ab) : '';
      malText(letztes ? `${gross(wort)}: ${a.w ? `ca. ${GS.zahl(w)} von ${GS.zahl(a.w)} Wohneinheiten, ` : ''}auf der Karte grün. Passt es nicht, einfach ein anderes Haus antippen.` : 'Das letzte Haus antippen, das schon Säcke hat.');
      malTasten(letztes ? [taste('rand', '⇄ Vom anderen Ende her', () => { const z = ziele.get(fuer(letztes)); z.zurueck = !z.zurueck; rechne(); }), einseitig ? null : taste('rand', seite ? 'Beide Straßenseiten' : 'Nur diese Straßenseite', () => { const z = ziele.get(fuer(letztes)); seite = !seite; ziele.clear(); ziele.set(fuer(letztes), z); rechne(); })] : [],
        [taste('rand', 'Abbrechen', modusAus), taste('gruen', 'Passt so', fertig, { disabled: !an.length })]);
    };
    const fertig = () => {
      const l = letztes; modusEnde(); seiteWeg(); const z = tat(() => { setze(aus, 0); setze(an, 1); }); melde(`${l.s} ${wort} erledigt`, ['Rückgängig', z]);
    };
    modusAn({ art: 'bis', klasse: 'gruen', titel: `${a.s}: bis zu welchem Haus?`, zurueck: () => abschnittBlatt(a.id, { still: true, haus }), tippt: (o) => { const t = treffer(o, erlaubt, 60); if (t) setz(D.e[t.e]); else malText('Bitte ein Haus aus diesem Abschnitt antippen (blau umrandet).'); } });
    waehle(a.e); if (haus) setz(haus); else rechne(); hin(kastenVon([...erlaubt]), 18, true);
  }

  // ---------------------------------------------------------------- Marker: erledigte Straßen mit dem Finger nachfahren
  // Auf der Straße ansetzen markiert, neben der Straße oder mit zwei Fingern verschiebt sich die Karte. Jeder Strich gilt beim Loslassen.
  let NETZ = null;
  function markerModus() {
    if (nurLesen()) return; if (!NETZ) NETZ = MARKER.netz(M.stuecke, M.ort.map((o) => o.p), D.e, M.wege);
    const AB_ZOOM = 15.8, stapel = []; let weg = false, einseitig = false, S = null, finger = null, von = null, gezogen = false, haeuser = '', bild = 0, roll = 0, uhr = 0;
    const meter = (p) => { const g = map.unproject([p.x, p.y]); return M.hin([g.lng, g.lat]); }, fang = (px, min) => Math.max(px * proPunkt(), min), nah = () => map.getZoom() >= AB_ZOOM;
    const sag = (titel, text) => { $('maltitel').textContent = titel; malText(text); };
    const ruhig = () => { if (!nah()) sag(weg ? 'Radierer' : 'Marker', 'Bitte näher heran, dann lässt sich markieren.'); else sag(weg ? 'Radierer' : 'Marker', `${weg ? 'Das Falsche auf der Straße wegwischen.' : 'Straße entlangwischen, so weit sie erledigt ist.'} Daneben verschiebst Du die Karte.`); };
    const tasten = () => malTasten([taste('rand', 'Radierer', () => { weg = !weg; tasten(); ruhig(); }, { 'aria-pressed': String(weg) }), taste('rand', 'Nur eine Seite', () => { einseitig = !einseitig; tasten(); if (einseitig) sag('Nur eine Straßenseite', 'Auf der Seite wischen, die erledigt ist, gern über die Häuser.'); else ruhig(); }, { 'aria-pressed': String(einseitig) })],
      [taste('rand zurueck', [el('span', { className: 'pfeil' }), 'Rückgängig'], () => { stapel.pop().zurueck(); tasten(); sag('Letzter Strich ist weg', 'Einfach weiterwischen.'); }, { disabled: !stapel.length }), taste('blau', 'Fertig', fertig)]);
    const wohin = (l, letztes) => { const s = [...new Set(l.map((e) => e.s))], z = letztes === null ? l[l.length - 1] : D.e[letztes], andere = s.filter((x) => x !== z.s); return `${andere.length > 2 ? `${andere.slice(0, 1)}, ${andere.length - 1} weitere` : andere.join(', ')}${andere.length ? ', ' : ''}${z.s} bis Nr. ${z.n}`; };
    const ergebnis = () => { const p = proPunkt(), r = S.ergebnis({ kurz: Math.min(12, 12 * p), luft: Math.min(9, Math.max(4, 10 * p)), grob: Math.min(20, 24 * p), einseitig }); r.e = r.haeuser.map((i) => D.e[i]); return r; };
    const neu = (l) => l.filter((e) => GS.da(stand, e) === weg);
    function zeichne() {
      bild = 0; if (!S || !gezogen) return; const r = ergebnis(), s = r.haeuser.join();
      map.getSource('marker').setData(sammlung(r.linien.filter((l) => l.length > 1).map((l) => ({ type: 'Feature', properties: { o: r.seite, ...(weg ? { weg: 1 } : {}) }, geometry: { type: 'LineString', coordinates: l.map(M.her) } }))));
      if (s !== haeuser) { haeuser = s; const h = { ...stand.h }; for (const e of r.e) h[e.k] = [weg ? 0 : 1, 0]; modus.probe = { ...stand, h }; malen(); if (r.e.length) sag(wohin(r.e, r.letztes), `${menge(r.e)}${weg ? ', wieder offen' : ''}. Zurückwischen kürzt.`); else ruhig(); }
      const b = $('blase'), z = r.letztes === null ? null : D.e[r.letztes]; b.hidden = !z; if (z) { b.textContent = 'bis ' + z.n; const oben = finger.y - 62 > $('malkopf').getBoundingClientRect().bottom + 34; b.style.left = Math.max(50, Math.min(innerWidth - 50, finger.x)) + 'px'; b.style.top = (oben ? finger.y - 56 : finger.y + 100) + 'px'; }
    }
    const spaeter = () => { if (!bild) bild = requestAnimationFrame(zeichne); };
    // Kommt der Finger an den Rand, läuft die Karte mit
    function rollen(jetzt) {
      roll = 0; if (!S || !gezogen) return; const weit = uhr ? Math.min(60, (jetzt - uhr) * .42) : 0, o = $('malkopf').getBoundingClientRect().bottom, u = $('malfuss').getBoundingClientRect().top, R = Math.min(54, (u - o) / 6), schub = (x, a, b) => (x < a + R ? -Math.min(1, ((a + R - x) / R) ** 2) : x > b - R ? Math.min(1, ((x - b + R) / R) ** 2) : 0), dx = schub(finger.x, 0, innerWidth) * weit, dy = schub(finger.y, o, u) * weit; uhr = jetzt;
      if (dx || dy) { map.panBy([dx, dy], { duration: 0 }); S.weiter(meter(finger), weite()); spaeter(); } roll = requestAnimationFrame(rollen);
    }
    const weite = () => fang(38, einseitig ? 25 : 12), schluss = () => { S = null; haeuser = ''; modus.probe = null; $('blase').hidden = true; cancelAnimationFrame(roll); cancelAnimationFrame(bild); roll = bild = 0; map.getSource('marker').setData(LEER); };
    const wisch = {
      an: (p) => { if (!nah()) { ruhig(); return false; } const q = MARKER.naechste(NETZ, meter(p)); if (q.d > fang(einseitig ? 38 : 26, einseitig ? 20 : 8)) return false; finger = von = p; gezogen = false; S = MARKER.strich(NETZ); S.weiter(meter(p), weite()); if (ort.folgt) { ort.folgt = false; ortKnopf(); } return true; },
      weiter: (p) => { if (!S) return; finger = p; if (!gezogen && Math.hypot(p.x - von.x, p.y - von.y) < 10) return; if (!gezogen) { gezogen = true; uhr = 0; roll = requestAnimationFrame(rollen); } S.weiter(meter(p), weite()); spaeter(); },
      ab: () => { if (!S) return; schluss(); malen(); ruhig(); },
      fertig: () => {
        if (!S) return; if (!gezogen) { schluss(); modus.tippt(map.unproject([von.x, von.y])); return; } const r = ergebnis(), l = neu(r.e), wort = r.e.length ? wohin(r.e, r.letztes) : ''; schluss();
        if (!l.length) { malen(); sag(wort || 'Hier sind keine Häuser', wort ? (weg ? 'War schon offen.' : 'War schon erledigt.') : 'Bitte auf der Straße entlangwischen.'); return; } strichGilt(l, wort);
      },
    };
    // Bleiben in einem der Abschnitte nur ein paar Häuser übrig, steht das da: eines davon ist leicht übersehen
    const menge = (l) => (GS.summe(l) ? GS.einheitenText(GS.summe(l)) : l.length === 1 ? '1 Haus' : `${l.length} Häuser`);
    const strichGilt = (l, wort) => {
      stapel.push({ zurueck: tat(() => setze(l, weg ? 0 : 1)), w: GS.summe(l) * (weg ? -1 : 1) }); tasten(); const rest = weg ? [] : [...new Set(l.map((e) => zuAb[e.i]))].map((a) => offene(a.e)).filter((r) => r.length && r.length < 4).flat();
      sag(`${weg ? '' : '✓ '}${wort}`, `${menge(l)} ${weg ? 'wieder offen' : 'erledigt'}${rest.length ? '. Hier noch offen: ' + hausliste(rest.slice(0, 4)) : ''}`);
    };
    const fertig = () => { const w = stapel.reduce((s, q) => s + q.w, 0); modusEnde();      // nur die eigenen Striche, nicht was andere im Team gleichzeitig abhaken
       seiteWeg(); if (w > 0) melde(`Erledigt: ${GS.einheitenText(w)} dazu`); };
    modusAn({ art: 'marker', klasse: 'marker', titel: 'Marker', wisch, aus: () => { if (S) schluss(); map.off('zoomend', amZoom); },
      tippt: (o) => { const t = treffer(o); if (t && !t.strasse) { const e = D.e[t.e]; if (neu([e]).length) strichGilt([e], `${e.s} Nr. ${e.n}`); else sag(`${e.s} Nr. ${e.n}`, weg ? 'Ist schon offen.' : 'Ist schon erledigt. Zum Wegnehmen den Radierer nehmen.'); } else if (t) sag(weg ? 'Radierer' : 'Marker', 'Nicht tippen, sondern die Straße entlangwischen.'); } });
    let war = nah(); const amZoom = () => { if (S || war === nah()) return; war = nah(); ruhig(); }; map.on('zoomend', amZoom); tasten(); ruhig();
    if (map.getZoom() < 16.4) { const c = map.getCenter(), g = ort.pos && ort.drin ? ort.pos : MARKER.naechste(NETZ, M.hin([c.lng, c.lat])).p; map.easeTo({ center: ort.pos && ort.drin ? g : M.her(g), zoom: 17, duration: 700 }); }
  }

  // ---------------------------------------------------------------- Abschnitte anpassen
  const neuerAbschnitt = (l, id) => { stand.a[id || GS.neuerSchluessel('a')] = [l.map((e) => e.k), Math.max(GS.jetzt(), ...Object.values(stand.a).map((q) => q[1] + 1))]; };
  const grundabschnitte = (a) => new Set(a.e.map((e) => e.z)), eigeneIn = (z) => Object.keys(stand.a).filter((i) => stand.a[i][0] && stand.a[i][0].some((k) => D.nach.has(k) && z.has(D.e[D.nach.get(k)].z)));
  function aendernBlatt(id, still) {
    const a = AB.find((q) => q.id === id); if (!a) { zu(); return; } const seite = [0, 1].map((g) => a.e.filter((e) => e.g === g)), eigene = eigeneIn(grundabschnitte(a)); waehle(a.e);
    const danach = (haus, text, z) => { abschnittBlatt(zuAb[haus.i].id); melde(text, ['Rückgängig', z]); }, inhalt = [leise(`${a.s} ${GS.nummern(D, a)}. Häkchen bleiben erhalten.${gemeinsam() ? ' Gilt für das ganze Team.' : ''}`)];
    if (a.e.length > 1) inhalt.push(taste('rand', 'An einem Haus teilen …', () => teilModus(a)));
    if (seite[0].length && seite[1].length) inhalt.push(taste('rand', 'Straßenseiten trennen', () => { const z = tat(() => neuerAbschnitt(seite[1])); danach(seite[1][0], 'Jede Straßenseite ist jetzt ein eigener Abschnitt.', z); }));
    inhalt.push(taste('rand', 'Häuser dazunehmen oder wegnehmen …', () => haeuserModus(a)));
    if (eigene.length) inhalt.push(taste('rand flach', 'Zurück zur ursprünglichen Einteilung', () => { const z = tat(() => { for (const i of eigene) stand.a[i] = [null, GS.neueZeit(stand.a[i])]; }); danach(a.e[0], 'Wieder die ursprüngliche Einteilung.', z); }));
    blatt('Abschnitt ändern', inhalt, { art: 'aendern', still, neu: () => aendernBlatt(id, true) });
  }
  function teilModus(a) {
    const erlaubt = new Set(indizes(a.e)); let erste = [];
    const zeige = (e) => {
      erste = e ? a.e.slice(0, a.e.indexOf(e) + 1) : []; const zweite = a.e.slice(erste.length), gut = erste.length && zweite.length; waehle(erste.length ? erste : a.e);
      malText(!e ? 'Das letzte Haus antippen, das noch zum ersten Teil gehört.' : gut ? `Blau, bis Nr. ${e.n}: ${GS.einheitenText(GS.summe(erste))}. Der andere Teil: ${GS.einheitenText(GS.summe(zweite))}.` : 'Das ist schon das letzte Haus. Bitte eines davor antippen.');
      malTasten([taste('rand', 'Abbrechen', modusAus), taste('blau', 'Hier teilen', () => { modusEnde(); const z = tat(() => neuerAbschnitt(erste)); abschnittBlatt(zuAb[erste[0].i].id); melde('Geteilt. Das sind jetzt zwei Abschnitte.', ['Rückgängig', z]); }, { disabled: !gut })]);
    };
    modusAn({ art: 'teilen', klasse: 'blau', titel: `${a.s} teilen`, zurueck: () => aendernBlatt(a.id, true), tippt: (o) => { const t = treffer(o, erlaubt, 60); if (t) zeige(D.e[t.e]); } }); zeige(null); hin(kastenVon([...erlaubt]), 18, true);
  }
  function haeuserModus(a) {
    const wahl = new Set(indizes(a.e)), liste = () => D.e.filter((e) => wahl.has(e.i)), umschalten = (l) => { const raus = l.every((i) => wahl.has(i)); for (const i of l) if (raus) wahl.delete(i); else wahl.add(i); zeige(); };
    const zeige = () => {
      const l = liste(); waehle(l); malText(`Blau gehört dazu: ${GS.einheitenText(GS.summe(l))}. Häuser antippen oder einkreisen. Mit zwei Fingern verschieben.`);
      malTasten([taste('rand', 'Abbrechen', modusAus), taste('blau', 'Passt so', () => {
        modusEnde(); if (l.length === a.e.length && a.e.every((e) => wahl.has(e.i))) { abschnittBlatt(a.id); return; }
        const z = tat(() => neuerAbschnitt(l, a.eigen ? a.id : null)); abschnittBlatt(zuAb[l[0].i].id); melde('Abschnitt geändert', ['Rückgängig', z]);
      }, { disabled: !l.length })]);
    };
    modusAn({ art: 'haeuser', klasse: 'blau', finger: true, titel: `Was gehört zu ${a.s}?`, zurueck: () => aendernBlatt(a.id, true),
      tippt: (o) => { const t = treffer(o); if (!t) return; if (!t.strasse) { umschalten([t.e]); return; } const b = indizes(zuAb[t.e].e); if (b.every((i) => wahl.has(i))) malText('Zum Wegnehmen bitte die einzelnen Häuser antippen oder einkreisen.'); else { for (const i of b) wahl.add(i); zeige(); } },
      strich: (r) => { const l = D.e.filter((e) => FORM.innen(M.ort[e.i].p, r)).map((e) => e.i); if (l.length) umschalten(l); } });
    zeige(); hin(kastenVon([...wahl]), 17.8, true);
  }

  // ---------------------------------------------------------------- Problemstellen
  const eintrag = (s) => (stand.p[s] = stand.p[s] || { k: {} });
  function problemListe(still) {
    waehle(null); const da = P.filter((p) => !p.weg), weg = P.filter((p) => p.weg), z = (p) => el('li', { className: p.weg ? 'weg' : '' }, el('button', { type: 'button', onclick: () => problemBlatt(p.s) }, el('span', { className: 'nr' }, String(p.nr)), el('span', {}, el('b', {}, p.name), el('small', {}, p.weg ? 'entfernt' : p.kommentare.length ? p.kommentare[p.kommentare.length - 1].text.slice(0, 60) : p.hinweis || 'Noch kein Hinweis'))));
    blatt(hierIn('Problemstellen'), [el('ul', { className: 'liste' }, da.map(z)), darf() ? taste('rot', 'Neue Problemstelle einkreisen', () => malModus(null)) : null, weg.length ? el('h3', {}, 'Entfernt') : null, weg.length ? el('ul', { className: 'liste' }, weg.map(z)) : null], { hoch: true, art: 'probleme', still, neu: () => problemListe(true) });
  }
  const teilHinweis = () => (gemeinsam() ? 'Gespeichert, die anderen sehen es gleich.' : 'Gespeichert. Mit „Teilen“ kommt es zu den anderen.');
  function problemBlatt(s, schreiben, still) {
    const p = problem(s); if (!p) { zu(); return; } waehle(null); const i = [], neu = () => problemBlatt(s, null, true), aendern = (f) => { const z = tat(() => f(eintrag(s))); return () => { z(); if (problem(s)) problemBlatt(s); else zu(); }; };
    if (p.weg) i.push(satz(`Diese Problemstelle ist entfernt${verlauf.entferntVon(s)}.`), !darf() ? null : taste('rand', 'Wieder einblenden', () => { aendern((x) => { x.w = [0, GS.neueZeit(x.w)]; }); problemBlatt(s); }));
    else {
      if (p.hinweis) i.push(satz(p.hinweis));
      for (const k of p.kommentare) i.push(el('div', { className: 'wort' }, el('p', {}, k.text, el('small', {}, wer([k.wer]) ? `${wer([k.wer])}, ${GS.wann(k.t)}` : GS.zeit(k.t))), !darf() ? null : el('button', { type: 'button', 'aria-label': 'Kommentar löschen', onclick: () => { const z = aendern((x) => { x.k[k.id] = [x.k[k.id][0], '', 1]; }); problemBlatt(s); melde('Kommentar gelöscht', ['Rückgängig', z]); } }, 'Löschen')));
      if (!p.hinweis && !p.kommentare.length && !schreiben) i.push(leise(darf() ? 'Noch kein Hinweis. Was müssen die Kameraden hier wissen?' : 'Noch kein Hinweis.'));
      if (schreiben && darf()) {
        const feld = el('textarea', { maxLength: 500, placeholder: 'Zum Beispiel: Wendeplatte zugeparkt, zu Fuß laufen', 'aria-label': 'Kommentar' }), name = schreiben === 'neu' ? el('input', { type: 'text', maxLength: 50, value: p.name, 'aria-label': 'Name der Problemstelle' }) : null;
        const speichere = () => { const t = GS.sauber(feld.value, 500).trim(), n = name && GS.sauber(name.value, 50).trim(); if (!t && !(n && n !== p.name)) { problemBlatt(s); return; } aendern((x) => { if (t) x.k[GS.jetzt().toString(36) + GS.zufall()] = [GS.jetzt(), t, 0, ...vonMir()]; if (n && n !== p.name) x.n = [n, GS.neueZeit(x.n)]; }); problemBlatt(s); melde(teilHinweis()); };
        i.push(name ? el('div', { style: 'margin:6px 0 10px' }, name) : null, feld, el('div', { className: 'paar' }, taste('rand', 'Abbrechen', () => problemBlatt(s)), taste('blau', 'Speichern', speichere))); blatt(p.name, i, { nr: p.nr, art: 'problem' }); if (schreiben !== 'neu') feld.focus(); return;
      }
      if (!darf()) i.push(...verein.mitlesen(BEZIRK)); else i.push(taste('blau', 'Kommentar schreiben', () => problemBlatt(s, 'text')), taste('rand', 'Neu einkreisen', () => malModus(s)),
        el('div', { className: 'paar' }, taste('rand flach', 'Umbenennen', () => problemBlatt(s, 'neu')), taste('rand flach', 'Entfernen', () => { const z = aendern((x) => { x.w = [1, GS.neueZeit(x.w)]; }); zu(); melde(`Problemstelle ${p.name} entfernt`, ['Rückgängig', z]); })));
      if (darf() && !p.neu && (p.versetzt || p.umbenannt)) i.push(taste('rand flach', 'Zurück zur Grundkarte', () => { const z = aendern((x) => { if (x.u) x.u = [null, GS.neueZeit(x.u)]; if (x.n) x.n = [null, GS.neueZeit(x.n)]; }); problemBlatt(s); melde('Wieder wie in der Grundkarte', ['Rückgängig', z]); }));
    }
    blatt(p.name, i, { nr: p.nr, art: 'problem', still, neu });
    if (p.umriss.length && !still) hin(huelle(ringe(p).map((r) => FORM.kasten(r.map(M.hin)))), 17.6);
  }

  // Einkreisen mit dem Finger; aus dem Strich wird sofort eine schöne Form
  function malModus(s) {
    const p = s && problem(s); let teile = [];
    const zeige = () => {
      const n = teile.length; malText(n ? 'Passt die Form? Du kannst auch noch eine zweite Stelle einkreisen.' : 'Mit einem Finger einmal drumherum fahren. Mit zwei Fingern verschieben und zoomen.');
      map.getSource('entwurf').setData(sammlung(teile.map((t) => { const g = FORM.glatt(t.formen[t.i].ring); return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...g, g[0]].map(M.her)] } }; })));
      malTasten(n ? [taste('rand', 'Andere Form', () => { const t = teile[n - 1]; t.i = (t.i + 1) % t.formen.length; zeige(); }), taste('rand', 'Nochmal zeichnen', () => { teile = []; zeige(); })] : [], [taste('rand', 'Abbrechen', modusAus), taste('rot', 'Passt so', fertig, { disabled: !n })]);
    };
    const fertig = () => {
      const [w, u, o, n] = D.rahmen, r = teile.map((t) => gerundet(t.formen[t.i].ring)); if (r.some((q) => q.some(([x, y]) => x < w || x > o || y < u || y > n))) { malText('Das liegt außerhalb der Karte. Bitte näher am Bezirk einkreisen.'); return; }
      const k = s || GS.neuerSchluessel('n'), m = teile[0].strich.reduce((a, q) => [a[0] + q[0] / teile[0].strich.length, a[1] + q[1] / teile[0].strich.length], [0, 0]), nah = D.e.map((e) => [Math.hypot(M.ort[e.i].p[0] - m[0], M.ort[e.i].p[1] - m[1]), e.s]).sort((a, b) => a[0] - b[0])[0][1];
      modusEnde(); tat(() => { const x = eintrag(k); if (!s) x.n = [nah, GS.jetzt()]; x.u = [r.slice(0, 6), GS.neueZeit(x.u)]; }); problemBlatt(k, s ? undefined : 'neu'); if (s) melde(teilHinweis());
    };
    modusAn({ art: 'malen', s, klasse: 'rot', finger: true, titel: p ? `${p.name} neu einkreisen` : 'Neue Problemstelle einkreisen', zurueck: () => { if (s) problemBlatt(s); },
      zuKlein: () => malText('Das war zu klein. Bitte einmal ganz um die Stelle herumfahren.'),
      strich: (r) => { teile = teile.filter((t) => !t.strich.some((q) => FORM.innen(q, r)) && !r.some((q) => FORM.innen(q, t.strich))); teile.push({ strich: r, formen: FORM.formen(r, M.gebaeude, M.wege), i: 0 }); zeige(); } });
    zeige(); if (p) hin(huelle(ringe(p).map((r) => FORM.kasten(r.map(M.hin)))), 17.6, true); else if (map.getZoom() < 15.5) malText('Erst mit zwei Fingern heranzoomen, dann mit einem Finger einmal drumherum fahren.');
  }

  // Der Finger: kurz tippen oder einen Strich ziehen
  const strichBild = (d) => { for (const p of $('strich').children) p.setAttribute('d', d); };
  function strichWeg() { strich = null; strichBild(''); }
  function strichAn(p) { strich = [p]; }
  function strichWeiter(p) { const l = strich[strich.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) < 3) return; strich.push(p); strichBild('M' + strich.map((q) => q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('L')); }
  function strichFertig() {
    const s = strich; strichWeg(); if (!s || !modus) return; const weit = Math.max(...s.map((q) => Math.hypot(q.x - s[0].x, q.y - s[0].y)));
    if (weit < 10) { if (modus.tippt) modus.tippt(map.unproject([s[0].x, s[0].y])); return; }
    const r = FORM.strichFlaeche(s.map((p) => { const g = map.unproject([p.x, p.y]); return M.hin([g.lng, g.lat]); })); if (r) modus.strich(r); else if (modus.zuKlein) modus.zuKlein();
  }
  function malGesten() {
    // Sonst rechnet der Browser nach dem Strich noch einen Wischer aus und verschluckt den nächsten Tipp auf „Passt so“
    const f = map.getCanvasContainer(), malt = () => modus && modus.finger, wisch = () => modus && modus.wisch; let wischt = false; for (const a of ['touchstart', 'touchmove']) f.addEventListener(a, (e) => { if ((malt() || wischt) && e.cancelable) e.preventDefault(); }, { passive: false });
    map.on('touchstart', (e) => { if (wisch()) { wischt = e.points.length === 1 && modus.wisch.an(e.point); if (wischt) e.preventDefault(); else modus.wisch.ab(); return; } if (!malt()) return; if (e.points.length === 1) strichAn(e.point); else strichWeg(); });
    map.on('touchmove', (e) => { if (wischt && wisch()) { if (e.points.length === 1) modus.wisch.weiter(e.point); return; } if (!malt() || !strich) return; if (e.points.length !== 1) strichWeg(); else strichWeiter(e.point); });
    map.on('touchend', () => { if (wischt) { wischt = false; if (wisch()) modus.wisch.fertig(); return; } if (malt() && strich) strichFertig(); }); map.on('touchcancel', () => { strichWeg(); if (wischt) { wischt = false; if (wisch()) modus.wisch.ab(); } });
    map.on('mousedown', (e) => { if (wisch() && e.originalEvent.button === 0 && modus.wisch.an(e.point)) { wischt = true; e.preventDefault(); return; } if (malt() && e.originalEvent.button === 0) { e.preventDefault(); strichAn(e.point); } }); map.on('mousemove', (e) => { if (wischt && wisch()) { modus.wisch.weiter(e.point); return; } if (malt() && strich) strichWeiter(e.point); }); window.addEventListener('mouseup', () => { if (wischt) { wischt = false; if (wisch()) modus.wisch.fertig(); return; } if (malt() && strich) strichFertig(); });
  }

  // ---------------------------------------------------------------- Teilen: im Team von selbst, sonst als Nachricht
  const zaehle = (z) => { const f = GS.fortschritt(D, z), p = GS.probleme(D, z).filter((q) => q.neu || q.versetzt || q.umbenannt || q.weg || q.kommentare.length).length, a = Object.values(z.a).filter((q) => q[0]).length, t = []; if (f.nf) t.push(f.wf ? `${GS.einheitenText(f.wf)} erledigt` : 'einzelne Häuser erledigt'); if (p) t.push(p === 1 ? 'Angaben zu 1 Problemstelle' : `Angaben zu ${p} Problemstellen`); if (a) t.push(a === 1 ? '1 geänderter Abschnitt' : `${a} geänderte Abschnitte`); return t; };
  async function kopiere(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const f = el('textarea', { value: t, readOnly: true, style: 'position:fixed;top:0;opacity:0' }); document.body.append(f); f.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* dann eben von Hand */ } f.remove(); return ok; } }
  async function verschicke(text, kopiert) {
    const kopieren = async () => { if (await kopiere(text)) melde(kopiert); else blatt('Zum Kopieren', [satz('Text markieren und kopieren:'), el('textarea', { value: text, readOnly: true, style: 'height:260px' })], { hoch: true }); };
    if (navigator.share) { try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') await kopieren(); } } else await kopieren();
  }
  function teilenBlatt(still) { if (verein) verein.reiter(still); else if (team) teamBlatt(still); else ohneTeamBlatt(); }
  function ohneTeamBlatt() {
    waehle(null); const f = el('input', { type: 'text', placeholder: 'XXXX-XXXX-XXXX-XXXX', autocomplete: 'off', 'aria-label': 'Team-Code', maxLength: 200 }); f.setAttribute('autocapitalize', 'characters'); f.setAttribute('autocorrect', 'off'); f.setAttribute('spellcheck', 'false');
    blatt('Stand teilen', [satz('Im Team sehen alle auf ihrem Handy denselben Stand, ganz von selbst: Häkchen, Problemstellen, Kommentare und geänderte Abschnitte.'), taste('blau', 'Team anlegen', (e) => teamAnlegen(e.target)), el('h3', {}, 'Eingeladen worden?'), leise('Einfach den Link in der Einladung antippen. Oder hier den Code eintippen:'), f,
      taste('rand', 'Beitreten', () => { const c = TEAM.liesCode(GS.teamAusText(f.value) || f.value); if (c) beitreten(c); else melde('Der Code hat 16 Zeichen. Bitte noch einmal prüfen.'); }), el('h3', {}, 'Ohne Team'), taste('rand', 'Stand als Nachricht schicken', nachrichtBlatt),
      leise('Im Team liegt der Stand verschlüsselt in einem Speicher bei Google Firebase in Belgien. Lesen kann ihn nur, wer den Link oder den Code hat. Dein Standort wird nie übertragen.')], { art: 'teilen', hoch: true });
  }
  function nachrichtBlatt() {
    waehle(null); const t = zaehle(stand), text = () => GS.nachricht(D, stand, ADRESSE), f = el('input', { type: 'text', placeholder: 'Nachricht oder Link', autocomplete: 'off', 'aria-label': 'Nachricht oder Link einfügen' });
    blatt('Stand als Nachricht', [satz(t.length ? t.join(', ') + '.' : 'Noch nichts erledigt oder geändert.'), leise('Verschickt eine Nachricht mit Link. Wer den Link öffnet, übernimmt Deinen Stand in seine Karte.'),
      taste('blau', navigator.share ? 'Verschicken' : 'Nachricht kopieren', () => verschicke(text(), 'Kopiert. Jetzt in WhatsApp oder in eine Mail einfügen.')), navigator.share ? taste('rand', 'Nachricht kopieren', async () => { if (await kopiere(text())) melde('Kopiert. Jetzt in WhatsApp oder in eine Mail einfügen.'); }) : null,
      el('h3', {}, 'Nur die Karte weitergeben'), taste('rand', 'Link zur Karte kopieren', async () => { if (await kopiere(ADRESSE)) melde('Link zur Karte kopiert (ohne Deinen Stand).'); }),
      !darf() ? null : [el('h3', {}, 'Nachricht von anderen einfügen'), leise('Nur nötig, wenn das Antippen des Links nicht klappt.'), f, taste('rand', 'Übernehmen', () => { const c = GS.teamAusText(f.value), s = GS.ausText(f.value); if (c) beitreten(TEAM.liesCode(c)); else if (s) uebernehmen(s); else melde('Darin steckt kein Stand. Bitte die ganze Nachricht einfügen.'); })]], { art: 'nachricht', hoch: true });
  }
  function uebernehmen(text) {
    if (nurLesen()) return; let z; try { z = GS.auspacken(text, D); } catch (e) { blatt('Link nicht lesbar', [satz(e.message === 'bezirk' ? 'Dieser Stand gehört zu einem anderen Bezirk.' : e.message === 'version' ? 'Dieser Stand kommt aus einer neueren Karte. Bitte die Seite neu laden.' : 'Der Link ist unvollständig oder beschädigt. Bitte noch einmal schicken lassen.')]); return; }
    const t = zaehle(z); if (GS.alsText(GS.zusammen(stand, z), D) === GS.alsText(stand, D)) { zu(); melde('Diesen Stand hast Du schon.'); return; }
    blatt('Stand übernehmen?', [satz((t.length ? 'Die Nachricht enthält: ' + t.join(', ') : 'Die Nachricht enthält Änderungen') + '.'), leise('Deine eigenen Häkchen und Kommentare bleiben erhalten.'), taste('blau', 'Übernehmen', () => { const zurueck = tat(() => { stand = GS.zusammen(stand, z); }, { ohne: true }); zu(); melde('Stand übernommen', ['Rückgängig', zurueck]); }), taste('rand', 'Nicht übernehmen', () => zu())], { art: 'uebernehmen' });
  }

  // ---------------------------------------------------------------- Team: mit Konto (Verein) und das bisherige mit Code
  const EINLADUNG = () => ADRESSE + '#g=' + TEAM.zeigeCode(team.code), LEUTE = 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1c0-3.5 3-6 7-6s7 2.5 7 6v1M16 3.3a4 4 0 0 1 0 7.4M18.5 14.6c2.2.8 3.5 2.8 3.5 5.4v1';
  const lageText = (l) => ({ gut: `✓ Abgeglichen${l.zeit ? ', zuletzt ' + GS.zeit(l.zeit).split(', ')[1] : ''}`, offen: 'Wird gerade übertragen …', netz: 'Gerade kein Netz. Deine Änderungen sind auf dem Handy gespeichert und werden nachgereicht.', voll: 'Der gemeinsame Speicher ist voll. Bitte alte Kommentare löschen.', neuer: 'Das Team benutzt eine neuere Fassung der Karte. Bitte die Seite neu laden.', verboten: 'Deine Freigabe hat sich geändert. Einen Moment …', abgemeldet: 'Bitte noch einmal anmelden (Team antippen). Bis dahin bleibt alles auf dem Handy gespeichert.' })[l.art];
  function teamZeichen() {
    const b = $('k-teilen'), l = laufV ? lageV : team; b.querySelector('span').textContent = team || verein ? 'Team' : 'Teilen'; b.dataset.lage = l ? (l.art === 'gut' ? 'gut' : l.art === 'offen' ? 'offen' : 'schlecht') : ''; b.dataset.zahl = (verein && verein.anfragen()) || ''; if (verein) b.querySelector('path').setAttribute('d', LEUTE);
    const t = $('teamlage'); if (t) { t.textContent = l ? lageText(l) : ''; t.className = l && l.art === 'gut' ? 'fertig' : ''; t.hidden = !l; }
  }
  // Fremden Stand einarbeiten; true, wenn hier mehr drinsteht als dort. mitNamen: aus der Datenbank des Vereins. Wer nur liest, zeigt genau das, was dort steht.
  function nimm(text, mitNamen) {
    const fern = text ? GS.lesen(text, D, true) : GS.leer(), neu = mitNamen && !darf() ? fern : GS.zusammen(stand, fern), anders = GS.alsText(neu, D, true) !== GS.alsText(stand, D, true);
    if (anders) { stand = neu; speichern(); malen(); frischen(); const auch = mitNamen ? lauf : laufV; if (auch) auch.geaendert(); }      // beide Teams laufen eine Weile nebeneinander, bis alle ein Konto haben
    return !(mitNamen && !darf()) && GS.alsText(neu, D, mitNamen) !== GS.alsText(fern, D, mitNamen);
  }
  // Das bisherige Team mit Code: läuft weiter, bis der Teamleiter es beendet
  function teamStart(code, schluessel) {
    merke(CODE, code); if (lauf) lauf.stopp(); team = { code, art: 'offen', zeit: 0 };
    lauf = TEAM.laufend({ lager: TEAM.raum(code, BEZIRK, schluessel), eigen: () => GS.alsText(stand, D), nimm: (text) => nimm(text), melde: (a) => { if (a === 'ende') { teamVorbei(); return; } team.art = a; if (a === 'gut') team.zeit = GS.jetzt(); teamZeichen(); } });
    teamZeichen();
  }
  function teamEnde() { if (lauf) lauf.stopp(); lauf = team = null; merke(CODE, null); teamZeichen(); }
  function teamVorbei() {
    const drin = verein && verein.drin(); teamEnde(); if (offen === 'team' && !drin) zu(); umstellen(); frischen();
    if (!verein) melde('Das Team wurde beendet. Dein Stand bleibt auf diesem Handy.', null, 12000); else if (!drin) melde('Das Team mit dem Code wurde beendet, weiter geht es mit Konto. Dein Stand bleibt auf diesem Handy.', ['Konto', () => verein.reiter()], 20000); else if (!darf()) melde('Das Team mit dem Code wurde beendet. Zum Abhaken fehlt Dir noch die Freigabe.', ['Ansehen', () => verein.teamBlatt(BEZIRK)], 20000);
  }

  // Mit Konto: Welcher Stand jetzt gilt, hängt an Anmeldung und Freigabe. Wer noch im bisherigen Team ist, arbeitet dort weiter, bis er freigegeben ist.
  const artJetzt = () => (!verein || !verein.drin() ? 'eigen' : verein.darf(BEZIRK) ? 'bearbeiten' : !PFLICHT && TEAM.liesCode(merke(CODE)) ? 'eigen' : 'lesen');
  // Abgemeldet: Was aus den Teams auf diesem Handy lag, gehört nicht dem Nächsten, der sich hier anmeldet
  function aufraeumen() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(ABLAGE + '/verein') || !verein.drin() && /^gelbe-saecke\/[^/]+\/2\/verein(\/|$)/.test(k)) localStorage.removeItem(k); } catch (e) { /* dann bleibt nur ein alter Zwischenstand liegen */ } }
  function umstellen() {
    const neu = artJetzt(); if (neu === art || !map) return; const vorher = art, mein = stand; if (modus) modusAus(); if (laufV) laufV.stopp(); laufV = null; art = neu; stand = laden(); verlauf.lade();
    if (neu === 'bearbeiten' && vorher === 'eigen' && team) { stand = GS.zusammen(stand, mein); merke(GEFRAGT, '1'); }      // das bisherige Team zieht samt Stand um
    if (neu !== 'eigen') speichern(); else aufraeumen();
    vereinStart(); malen(); frischen(); teamZeichen();
  }
  function vereinStart() {
    if (art === 'eigen') return; lageV = { art: 'offen', zeit: 0 };
    // Erst der Verlauf, dann der Stand: Wer die Änderung sieht, findet auch den Eintrag dazu. Beim Weglegen der Karte zählt der Stand, da wartet er nicht.
    let standZeit = null; const melden = (t) => { const f = GS.fortschritt(D, stand); verein.meldeFortschritt(t, f.wf, f.w); }, lager = KONTO.lager(BEZIRK), hole = async () => { const r = await lager.hole(); standZeit = r ? r.t : null; return r; }, lege = async (text, marke) => { const v = verlauf.sende().catch(() => {}); if (document.visibilityState === 'visible') await v; return lager.lege(text, marke); };
    laufV = TEAM.laufend({ lager: { ...lager, hole, lege }, eigen: () => GS.alsText(stand, D, true), nimm: (text) => { verlauf.faellig(); return nimm(text, true); }, danach: (t) => { standZeit = t; melden(t); },
      melde: (a) => { if (a === 'verboten') verein.hole(true); lageV.art = a; if (a === 'gut') { lageV.zeit = GS.jetzt(); if (art === 'bearbeiten' && verein.fortschrittFehlt(standZeit)) melden(standZeit); eigenesMitnehmen(); verlauf.gleiche(); } teamZeichen(); } });
  }
  // Auf dem Handy stand schon etwas, bevor es ins Team ging: einmal fragen, nichts stillschweigend mischen
  function eigenesMitnehmen() {
    if (art !== 'bearbeiten' || merke(GEFRAGT) || modus || !$('blatt').hidden) return; const mein = laden(ABLAGE), z = GS.zusammen(stand, mein), t = zaehle(mein); merke(GEFRAGT, '1'); if (!t.length || GS.alsText(z, D) === GS.alsText(stand, D)) return;
    blatt('Eigene Einträge mitnehmen?', [satz(`Auf diesem Handy war schon etwas eingetragen: ${t.join(', ')}.`), taste('blau', 'Ins Team mitnehmen', () => { const zurueck = tat(() => { stand = GS.zusammen(stand, mein); }, { ohne: true }); zu(); melde('Deine Einträge sind jetzt im Team.', ['Rückgängig', zurueck], 12000); }), taste('rand', 'Nicht mitnehmen', () => zu())], { art: 'mitnehmen' });
  }
  const sicher = (titel, text, ja, tun) => blatt(titel, [satz(text), taste('rot', ja, tun), taste('rand', 'Nein', () => zu())]);
  function alleHaken(alle) { const l = D.e.filter((e) => GS.da(stand, e)); if (!l.length) { melde('Es ist noch nichts abgehakt.'); return; } sicher('Alle Häkchen löschen?', alle ? 'Damit sind bei allen im Team alle Straßen wieder offen.' : 'Am besten vorher den Stand teilen, dann gibt es eine Sicherung.', 'Ja, alle Häkchen löschen', () => { const z = tat(() => setze(l, 0), { g: true }); zu(); melde('Alle Straßen sind wieder offen', ['Rückgängig', z], 10000); }); }
  // Papierkarte zum Ausdrucken, für die Dinosaurier. Steht beim Team; nur wo es keine Konten gibt, unter „Info“
  const dinoTaste = (b) => el('a', { className: 'knopf dino', href: 'druck/' + BEZIRKE.druck(b), target: '_blank', rel: 'noopener' }, el('img', { src: 'bild/dino.svg', alt: '' }), el('span', {}, 'Karte zum Ausdrucken ', el('small', {}, `(PDF, ${/2xA4/.test(BEZIRKE.druck(b)) ? 2 : 1} × A4)`)));
  // Für Teams mit der Papierkarte, vom Reiter „Team“ aus: den ganzen Bezirk b auf einmal als erledigt melden. Ist b gerade nicht offen, öffnet ihn die Karte und fragt dann gleich (MELDEN, gilt einmal).
  // Was schon abgehakt war, behält Namen und Uhrzeit. Ein Verwalter, der noch nicht im Team ist, kommt beim Melden mit „Bearbeiten“ dazu, sonst lehnt die Datenbank ab.
  const MELDEN = 'gelbe-saecke/melden';
  function ganzerBezirk(b = BEZIRK) {
    if (b !== BEZIRK) { try { sessionStorage.setItem(MELDEN, b); } catch (e) { /* dann öffnet sich nur die Karte */ } oeffne(b); return; }
    const dabei = () => art === 'bearbeiten', rest = () => D.e.filter((e) => !GS.da(stand, e)), l = rest(); if (!dabei() && !verein.verwalter()) { nurLesen(); return; } if (!l.length) { zu(); melde(`In ${D.name} ist schon alles erledigt.`); return; }
    blatt('Ganzer Bezirk erledigt?', [satz(`${D.name}: ${l.length === D.e.length ? 'Alle Häuser' : 'Alle noch offenen Häuser'} stehen dann auf erledigt, das sind ${GS.einheitenText(GS.summe(l))}.`), leise(`Alle im Verein sehen es, auch in der Gesamtkarte. Im Verlauf steht, dass Du es gemeldet hast. Dort lässt es sich auch wieder zurücknehmen.${dabei() ? '' : ' Du kommst dafür mit „Bearbeiten“ in dieses Team.'}`),
      taste('gruen', '✓ Ja, alles ist verteilt', async (e) => { const k = e.target; k.disabled = true; if (!dabei() && !(await verein.dazu(BEZIRK) && dabei())) { k.disabled = false; return; } const z = tat(() => setze(rest(), 1), { g: 2 }); zu(); melde(`${D.name} ist als erledigt gemeldet`, ['Rückgängig', z], 12000); }), taste('rand', 'Nein', () => verein.teamBlatt(BEZIRK))], { art: 'ganz' });
  }
  // Aus dem Team eines anderen Bezirks hierher gekommen? Erst den Stand des Teams abwarten (ohne Netz nicht länger als vier Sekunden), dann fragen
  async function gleichMelden() {
    let b = null; try { b = sessionStorage.getItem(MELDEN); sessionStorage.removeItem(MELDEN); } catch (e) { /* nichts vorgemerkt */ } if (b !== BEZIRK || !verein || !verein.drin()) return;
    for (let i = 0; i < 40 && lageV.art !== 'gut'; i++) await new Promise((ok) => setTimeout(ok, 100)); if (!modus && $('blatt').hidden) ganzerBezirk();
  }
  // Feedback zur App (feedback.js); gibt es auch ohne Konto, dann als Mail
  const feedback = window.FEEDBACK && FEEDBACK({ GS, BEZIRK, FASSUNG: KENNUNG, el, taste, satz, leise, blatt, zu, melde, waehle, merke, verschicke, frischen: () => frischen(), zeichen: () => teamZeichen(), offen: () => offen, oeffne: (b) => oeffne(b), verein: () => verein,
    ausschnitt: () => { const c = map.getCenter(); return [c.lng, c.lat, map.getZoom()]; }, standortAn: () => ort.id !== null, zeige: ([x, y, z]) => { const m = M.hin([x, y]), p = polster([m[0], m[1], m[0] + 1, m[1] + 1], 0); map.easeTo({ center: [x, y], zoom: z, duration: 600, offset: [(p.left - p.right) / 2, (p.top - p.bottom) / 2] }); } });
  // Der Anmeldebildschirm. Geht weiter, sobald jemand angemeldet ist, hier oder in einem anderen Fenster
  async function tor() {
    vorTor = true; document.body.classList.add('tor'); document.body.dataset.tor = '1'; $('laden').hidden = true; $('bezirk').textContent = 'Gelbe Säcke Tübingen'; $('stand').textContent = 'Verteilkarte'; $('k-bezirk').disabled = true;
    const rein = new Promise((ok) => { einlass = ok; }); if (!torLink()) { let wort = ''; try { wort = sessionStorage.getItem(TORWORT) || ''; sessionStorage.removeItem(TORWORT); } catch (e) { /* ohne Hinweis */ } verein.tor(wort, true); } await rein;
    vorTor = false; delete document.body.dataset.tor; document.body.classList.remove('tor'); $('laden').hidden = false; $('k-bezirk').disabled = false; zu(); while (rueckweg) await new Promise((ok) => setTimeout(ok, 20));
  }
  // Einladung mit dem Vereinskennwort (#v=…). Andere Links bleiben stehen, bis jemand angemeldet ist
  function torLink() { const v = GS.kennwortAusText(location.hash); if (!v) return false; history.replaceState(history.state, '', location.pathname + location.search); verein.einladung(v); return true; }
  window.addEventListener('storage', (e) => { if (vorTor && (e.key === null || e.key === KONTO.ORT) && drinnen()) einlass(); });
  // Abgemeldet, entfernt oder Anmeldung abgelaufen: Karte weg, Anmeldebildschirm her. Mitten im Markieren wartet das noch.
  function ausgang() { if (drinnen()) return; if (modus) { setTimeout(ausgang, 1000); return; } if (laufV) laufV.stopp(); laufV = null; if (!verein.drin()) aufraeumen(); setTimeout(() => location.reload(), 0); }
  function vereinAn() {
    verein = VEREIN({ feedback, GS, BEZIRK, SEITE, el, taste, satz, leise, blatt, zu, melde, waehle, merke, verschicke, frischen, nachrichtBlatt, zeichen: teamZeichen, offen: () => offen, imModus: () => !!modus, pflicht: PFLICHT, vorTor: () => vorTor, einlass: () => { if (vorTor && drinnen()) einlass(); }, torwort: (text) => { try { sessionStorage.setItem(TORWORT, text); } catch (e) { /* dann fehlt nur der Hinweis */ } },
      eigenes: () => BEZIRKE.KARTEN.some((b) => { try { return !merke(`gelbe-saecke/${b}/gefragt`) && Object.values(JSON.parse(merke(`gelbe-saecke/${b}/2`)).h || {}).some((h) => h[0]); } catch (e) { return false; } }),
      wechsel: () => { if (vorTor) { if (!verein.drin()) aufraeumen(); return; } if (!drinnen()) { ausgang(); return; } umstellen(); if (laufV && lageV.art === 'abgemeldet' && !verein.abgelaufen()) laufV.jetzt(); teamZeichen(); frischen(); if (ueb) ueb.wechsel(); },
      fortschritt: () => GS.fortschritt(D, stand), gemeinsam: () => art !== 'eigen', ungesichert: () => art === 'bearbeiten' && !!laufV && laufV.offen(), oeffne, altesTeam: () => !!team, altesVerlassen: verlassenBlatt, zuruecksetzen: () => alleHaken(true), ganzerBezirk, dinoTaste, namenDa: () => GS.namenDa(stand) || verlauf.da(),
      namenLoeschen: () => sicher('Namen und Verlauf löschen?', 'Entfernt bei allen, wer wann was erledigt, geöffnet oder geändert hat. Häkchen, Kommentare und die letzte Uhrzeit bleiben. Gedacht für das Ende der Aktion; rückgängig machen lässt es sich nicht.', 'Ja, löschen', async (e) => { const k = e.target; k.disabled = true; try { await verlauf.leeren(); } catch (x) { k.disabled = false; melde(netzfehler); return; } tat(() => { GS.ohneNamen(stand); }, { ohne: true }); zu(); melde('Namen und Verlauf sind gelöscht.'); }),
      altesBeenden: () => sicher('Bisheriges Team beenden?', 'Löscht den gemeinsamen Stand des Teams mit dem Code. Alles daraus ist im neuen Team. Wer noch kein Konto hat, bekommt auf seiner Karte Bescheid.', 'Ja, beenden', async (e) => { const k = e.target; k.disabled = true; try { if (team.art !== 'gut' || lageV.art !== 'gut') throw new Error('offen'); await TEAM.loesche(await TEAM.oeffne(team.code, BEZIRK)); teamEnde(); verein.teamBlatt(BEZIRK); melde('Bisheriges Team beendet und dort alles gelöscht.', null, 9000); } catch (x) { k.disabled = false; melde(x.message === 'offen' ? 'Es wird gerade noch abgeglichen. Bitte gleich noch einmal versuchen.' : netzfehler); } }) });
  }
  function verlaufAn() {
    verlauf = VERLAUF({ D, BEZIRK, el, taste, satz, leise, blatt, zu, melde, waehle, merke, tat, darf, frischen, problemBlatt, problem, hierIn, art: () => art, stand: () => stand, verein: () => verein, chef: () => art === 'eigen' || verein.leitet(BEZIRK), imModus: () => !!modus, treffer: (o, weit) => treffer(o, null, weit),
      zeigeHaeuser: (l) => { if (l.length) hin(kastenVon(l), 17.4); }, zeigeProblem: (s) => { const p = problem(s); if (p && p.umriss.length) hin(huelle(ringe(p).map((r) => FORM.kasten(r.map(M.hin)))), 17.6); } });
  }
  const netzfehler = 'Das braucht gerade Internet. Bitte gleich noch einmal versuchen.';
  async function teamAnlegen(knopf) {
    knopf.disabled = true; knopf.textContent = 'Team wird angelegt …';
    try { const code = TEAM.neuerCode(), s = await TEAM.oeffne(code, BEZIRK); await TEAM.lege(s, GS.alsText(stand, D)); teamStart(code, s); teamBlatt(); melde('Team angelegt. Jetzt die anderen einladen.'); } catch (e) { knopf.disabled = false; knopf.textContent = 'Team anlegen'; melde(e.message === 'voll' ? 'Der Stand ist zu groß für den gemeinsamen Speicher. Bitte alte Kommentare löschen.' : netzfehler); }
  }
  async function beitreten(code) {
    if (art !== 'eigen') { if (nurLesen()) return; teamStart(code); melde('Der Stand aus dem bisherigen Team wird übernommen.'); return; }
    if (team && team.code === code) { teamBlatt(); melde('In diesem Team bist Du schon.'); return; }
    const titel = 'Team beitreten', dort = () => offen === 'beitritt'; blatt(titel, [satz('Der Stand des Teams wird geholt …')], { art: 'beitritt' }); let s, r, fern;
    try { s = await TEAM.oeffne(code, BEZIRK); r = await TEAM.hole(s); } catch (e) { if (dort()) blatt(titel, [satz(netzfehler), taste('blau', 'Noch einmal versuchen', () => beitreten(code))], { art: 'beitritt' }); return; }
    if (!dort()) return; if (!r) { blatt(titel, [satz('Dieses Team gibt es nicht oder nicht mehr. Bitte die Einladung noch einmal schicken lassen.')], { art: 'beitritt' }); return; }
    try { fern = GS.lesen(r.text, D, true); } catch (e) { blatt(titel, [satz('Das Team benutzt eine neuere Fassung der Karte. Bitte die Seite neu laden.')], { art: 'beitritt' }); return; }
    const eigenes = zaehle(stand), dortiges = zaehle(fern), rein = (z, ersetzt) => {
      const vorher = stand, zurueck = () => { teamEnde(); stand = vorher; speichern(); malen(); melde('Wieder wie vorher, ohne Team.'); }; teamEnde(); stand = z; speichern(); malen(); teamStart(code, s); if (!merke(ERSTER)) infoBlatt(true); else zu();
      melde('Du bist im Team. Ab jetzt wird von selbst abgeglichen.', ersetzt ? ['Rückgängig', zurueck] : null, ersetzt ? 12000 : 6000);
    };
    blatt(titel, [satz(`Stand des Teams: ${dortiges.length ? dortiges.join(', ') : 'noch nichts erledigt'}.`), team ? leise('Dein bisheriges Team verlässt Du damit.') : null,
      ...(eigenes.length ? [satz(`Auf diesem Handy ist schon etwas eingetragen: ${eigenes.join(', ')}.`), taste('blau', 'Nur den Stand des Teams nehmen', () => rein(fern, true)), taste('rand', 'Meine Einträge ins Team mitnehmen', () => rein(GS.zusammen(stand, fern)))] : [taste('blau', 'Beitreten', () => rein(fern))]), taste('rand flach', 'Abbrechen', () => zu())], { art: 'beitritt' });
  }
  function teamBlatt(still) {
    waehle(null); blatt('Team', [el('p', { id: 'teamlage' }), taste('blau', 'Andere einladen', () => verschicke(`Gelbe Säcke, ${D.name}: unsere gemeinsame Karte. Link antippen und beitreten, dann sehen wir alle denselben Stand.\n${EINLADUNG()}`, 'Einladung kopiert. Jetzt in WhatsApp einfügen.')),
      leise('Oder den Code eintippen lassen (Teilen → Beitreten):'), satz(TEAM.zeigeCode(team.code), 'code'), leise('Wer Link oder Code hat, sieht alles und kann alles ändern.'), taste('rand', 'Stand als Nachricht schicken', nachrichtBlatt), taste('rand flach', 'Team verlassen …', verlassenBlatt)], { art: 'team', still, neu: () => teamBlatt(true) }); teamZeichen(); if (lauf && !still) lauf.jetzt();
  }
  function verlassenBlatt() {
    blatt('Team verlassen?', [satz('Dein Stand bleibt auf diesem Handy, wird aber nicht mehr abgeglichen.'), taste('rand', 'Nur ich verlasse das Team', () => { teamEnde(); zu(); melde('Du hast das Team verlassen.'); }), el('h3', {}, 'Für alle beenden'), leise('Löscht den gemeinsamen Stand aus dem Speicher, zum Beispiel wenn der Bezirk fertig ist. Bei allen hört der Abgleich auf, ihre Karten bleiben, wie sie sind.'),
      taste('rot', 'Team für alle beenden', async (e) => { const k = e.target; k.disabled = true; try { await TEAM.loesche(await TEAM.oeffne(team.code, BEZIRK)); teamEnde(); zu(); melde('Team beendet und gemeinsamer Stand gelöscht.'); } catch (x) { k.disabled = false; melde(netzfehler); } })], { art: 'team' });
  }
  function ausAdresse() {
    const h = location.hash, s = GS.ausText(h), c = GS.teamAusText(h), v = verein && GS.kennwortAusText(h); if (h) history.replaceState(history.state, '', location.pathname + location.search);
    if (c && PFLICHT) { verein.reiter(); melde('Teams mit Code gibt es nicht mehr. Such Dir hier Deinen Bezirk aus.', null, 12000); } else if (c) { const k = TEAM.liesCode(c); if (k) beitreten(k); else blatt('Team beitreten', [satz('Der Link ist unvollständig. Bitte noch einmal schicken lassen.')]); } else if (s) uebernehmen(s); else if (v) { merke(ERSTER, '1'); verein.einladung(v); } return !!(s || c || v);
  }
  window.addEventListener('hashchange', () => { if (document.body.dataset.fertig) ausAdresse(); else if (vorTor) torLink(); });

  // ---------------------------------------------------------------- Standort
  const ort = { id: null, pos: null, drin: null, folgt: false, marke: null, licht: null, nochmal: false };
  async function wach(an) { try { if (an && 'wakeLock' in navigator && !ort.licht) { ort.licht = await navigator.wakeLock.request('screen'); ort.licht.addEventListener('release', () => { ort.licht = null; }); } else if (!an && ort.licht) await ort.licht.release(); } catch (e) { /* ohne geht es auch */ } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ort.id !== null) wach(true); });
  function ortKnopf() { const b = $('k-ort'); b.classList.toggle('an', ort.id !== null && !ort.folgt); b.classList.toggle('folgt', ort.id !== null && ort.folgt); b.setAttribute('aria-pressed', String(ort.id !== null)); }
  function ortAus() { if (ort.id !== null) navigator.geolocation.clearWatch(ort.id); ort.id = ort.pos = ort.drin = null; ort.folgt = false; if (ort.marke) ort.marke.remove(); ort.marke = null; map.getSource('genau').setData(LEER); wach(false); ortKnopf(); }
  function ortTaste() {
    if (!navigator.geolocation) { melde('Dieses Handy verrät dem Browser keinen Standort.'); return; }
    if (ort.id !== null) { if (ort.pos && !ort.folgt) { ort.folgt = true; ortKnopf(); ortZeigen(true); } else { ortAus(); melde('Standort ist aus', null, 2500); } return; }
    ort.nochmal = false; ortAn();
  }
  function ortAn() {
    const genau = { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 }, klappt = (p) => { const erst = !ort.pos; ort.pos = p.coords; if (erst) $('meldung').hidden = true; ortZeigen(erst); };
    ort.folgt = true; melde('Standort wird gesucht …', null, 20000);
    ort.id = navigator.geolocation.watchPosition(klappt, (f) => {
      if (f.code !== 1) { if (ort.pos) return; if (WEBAPP) { ortAus(); iphoneBlatt(true); } else melde('Noch kein Standort. Am besten unter freiem Himmel warten.', null, 8000); return; }
      ortAus(); if (!IPHONE) { melde('Standort ist gesperrt. Bitte in den Einstellungen für den Browser erlauben.', null, 9000); return; }
      // Als App vom Home-Bildschirm lehnt das iPhone manchmal nur den ersten Versuch ab
      if (WEBAPP && !ort.nochmal) { ort.nochmal = true; navigator.geolocation.getCurrentPosition(() => ortAn(), () => iphoneBlatt(true), genau); } else iphoneBlatt(true);
    }, genau);
    wach(true); ortKnopf();
  }
  function ortZeigen(erst) {
    const { longitude: x, latitude: y, accuracy: g } = ort.pos, [w, s, o, n] = D.rahmen, drin = x > w && x < o && y > s && y < n;
    if (!ort.marke) ort.marke = new maplibregl.Marker({ element: el('div', { className: 'ich', role: 'img', 'aria-label': 'Dein Standort' }) }); ort.marke.setLngLat([x, y]).addTo(map);
    const m = M.hin([x, y]); map.getSource('genau').setData(g > 12 && g < 800 ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [Array.from({ length: 49 }, (_, i) => M.her([m[0] + g * Math.cos(i * Math.PI / 24), m[1] + g * Math.sin(i * Math.PI / 24)]))] } } : LEER);
    // Draußen: einmal melden, Karte stehen lassen. Kommt danach eine Ortung im Bezirk (die erste ist oft ungenau), springt die Karte dorthin.
    const wechsel = erst || ort.drin !== drin; ort.drin = drin;
    if (!drin) { if (wechsel) { const k = FORM.kasten(D.grenze.map(M.hin)), d = Math.hypot(Math.max(k[0] - m[0], 0, m[0] - k[2]), Math.max(k[1] - m[1], 0, m[1] - k[3])); melde(`Du bist gerade ${d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 10) * 10 + ' m'} vom Bezirk entfernt.`, ['Bezirk wechseln', () => bezirkBlatt()], 7000); } return; }
    if (ort.folgt && !modus) map.easeTo({ center: [x, y], zoom: wechsel ? Math.max(map.getZoom(), 17) : map.getZoom(), offset: [0, -blattHoehe() / 2], duration: wechsel ? 900 : 500 }, { selbst: true });
  }
  // iPhone: als App vom Home-Bildschirm wird der Standort oft gesperrt, in Safari geht er. Das Symbol soll deshalb Safari öffnen.
  function iphoneBlatt(standort) {
    const schritte = (...l) => el('ol', { className: 'schritte' }, l.map((t) => el('li', {}, t))), ablegen = ['Auf das Teilen-Zeichen tippen (Kästchen mit Pfeil nach oben; bei neuen iPhones hinter den drei Punkten).', '„Zum Home-Bildschirm“ wählen.', 'Den Schalter „Als Web-App öffnen“ ausschalten, falls er da ist. Dann „Hinzufügen“.'];
    const i = [], mit = () => (art !== 'eigen' ? ADRESSE : team ? EINLADUNG() : ADRESSE + (zaehle(stand).length ? '#s=' + GS.packen(stand, D) : ''));
    if (WEBAPP) i.push(satz(standort ? 'Vom Home-Bildschirm gestartet läuft die Karte als eigene App. Dort sperrt das iPhone den Standort oft, auch wenn er erlaubt ist. In Safari klappt er.' : 'Die Karte läuft gerade als eigene App. In Safari funktioniert der Standort zuverlässiger.'), satz('So öffnet das Symbol künftig Safari:', 'fett'),
      schritte(el('span', {}, art === 'eigen' ? 'Karte in Safari öffnen, Dein Stand kommt mit:' : 'Karte in Safari öffnen und dort einmal anmelden (Team), dann ist alles wieder da:', taste('blau', 'In Safari öffnen', () => { location.href = 'x-safari-' + mit(); }), leise('Passiert nichts? Dann den Link kopieren und in Safari oben einfügen:'), taste('rand', 'Link kopieren', async () => { if (await kopiere(mit())) melde('Link kopiert. Jetzt in Safari oben in die Adresszeile einfügen.', null, 9000); })), 'Wenn die Karte in Safari da ist: dieses alte Symbol vom Home-Bildschirm löschen.', ...ablegen.map((q, n) => (n ? q : 'In Safari auf' + q.slice(3)))));
    else { if (standort) i.push(satz('Safari darf den Standort gerade nicht benutzen. Bitte in den iPhone-Einstellungen nachsehen:'), schritte('Apps → Safari → Standort: „Fragen“ oder „Erlauben“.', 'Datenschutz & Sicherheit → Ortungsdienste: eingeschaltet, und bei „Safari-Websites“ „Beim Verwenden der App“.', 'Danach diese Seite neu laden.')); else i.push(satz('Damit der Standort funktioniert, soll das Symbol die Karte in Safari öffnen, nicht als eigene App:'), schritte(...ablegen)); }
    blatt(standort ? 'Standort gesperrt' : 'Auf den Home-Bildschirm', i, { hoch: true, art: 'iphone' });
  }

  // ---------------------------------------------------------------- Bezirk wechseln
  const oeffne = (b) => { if (window.PROBE) { PROBE.oeffne(b); return; } location.href = location.pathname + '?b=' + b; }, datenVon = (b) => new URL(`daten/bezirk-${b}.json`, location.href).href, liegtHier = async (b) => { try { return !!(await caches.match(datenVon(b))); } catch (e) { return false; } };
  // erstes: wer die Karte ohne Bezirk in der Adresse zum ersten Mal öffnet, sucht ihn zuerst aus
  function bezirkBlatt(erstes) {
    waehle(null); const mitTeam = verein && verein.drin(), ohneNetz = navigator.onLine === false, reihe = (b) => {
      const hier = b === BEZIRK && !erstes, zeile = [hier ? 'Gerade offen' : '', mitTeam ? verein.kurzstand(b) : ''].filter(Boolean).join(' · '), klein = el('small', {}, zeile), k = el('button', { type: 'button', onclick: () => { if (b !== BEZIRK) oeffne(b); else if (erstes) { merke(ZULETZT, b); infoBlatt(true); } else zu(); } }, el('span', {}, el('b', {}, BEZIRKE.name(b)), klein)), li = el('li', { className: 'bezirk' + (hier ? ' hier' : '') }, k);
      if (ohneNetz && b !== BEZIRK) liegtHier(b).then((da) => { if (!da) { k.disabled = true; li.classList.add('grau'); klein.textContent = 'Braucht Netz'; } }); return li;
    };
    blatt(erstes ? 'Gelbe Säcke Tübingen' : 'Bezirk wechseln', [erstes ? satz('Welchen Bezirk verteilst Du?') : null, el('ul', { className: 'liste zwei' }, BEZIRKE.KARTEN.map(reihe)), leise(erstes ? 'Wechseln geht jederzeit: oben links auf den Namen des Bezirks tippen.' : 'Häkchen und Problemstellen bleiben in jedem Bezirk gespeichert.')], { art: 'bezirk', hoch: true, neu: () => bezirkBlatt(erstes) });
  }

  // ---------------------------------------------------------------- Info
  function infoBlatt(erstes) {
    const linie = (svg, t) => { const d = el('div', { className: 'zeichen' }); const s = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 24">${svg}</svg>`, 'image/svg+xml').documentElement; d.append(document.importNode(s, true), el('span', {}, t)); return d; };
    const link = (h, t) => el('a', { href: h, target: '_blank', rel: 'noopener noreferrer' }, t);
    const hilfe = [linie('<rect x="6" y="3" width="34" height="18" fill="#7cc47f" stroke="#94866f" stroke-width="1.5"/><path d="M16 12l5 5 10-10" fill="none" stroke="#fff" stroke-width="3.5"/>', 'Haus oder Straße antippen und auf „erledigt“ setzen.'), linie('<rect x="10" y="0" width="26" height="24" rx="5" fill="#ffd400"/><g transform="translate(12.5 1.7) scale(.86)" fill="none" stroke="#1b1b1b" stroke-width="2.2" stroke-linejoin="round"><path d="M3 20.5h11" stroke-width="3"/><path d="M8.5 16.5 6 14l9.5-10.5 5 5L10 18H6.5zM12.5 7l5 5"/></g>', '„Marker“: erledigte Straßen mit dem Finger nachfahren, so weit Ihr gekommen seid.'), linie('<path d="M9 3h28a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H27l-4 6-4-6H9a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" fill="#ffd400" stroke="#1b1b1b" stroke-width="1.5"/><path d="M13 9.5h20" stroke="#1b1b1b" stroke-width="3"/>', 'Säcke ausgegangen? Das letzte Haus antippen und „Nur bis Nr. …“ wählen.'), linie('<rect x="3" y="4" width="40" height="16" rx="8" fill="none" stroke="#c1121f" stroke-width="3"/>', 'Rot umrandet: Problemstelle. Antippen für Hinweise und Kommentare.'), linie('<path d="M1 12h44" stroke="#000" stroke-width="6"/>', 'Bezirksgrenze. Blass: Nachbarbezirk.'), linie(verein ? `<path transform="translate(11)" d="${LEUTE}" fill="none" stroke="#1b1b1b" stroke-width="2.2"/>` : '<path d="M23 16V3M17 8l6-6 6 6M12 13v8h22v-8" fill="none" stroke="#1b1b1b" stroke-width="2.5"/>', verein ? `„Team“: ${PFLICHT ? 'Alle im Team' : 'Mit einem Konto'} haben${PFLICHT ? '' : ' alle'} denselben Stand. Dort ist auch die Karte zum Ausdrucken.` : '„Teilen“: Im Team haben alle denselben Stand.'),
      linie('<path transform="translate(11)" d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3M3.5 3.5v4.8h4.8M12 7.5V12l3.2 2" fill="none" stroke="#1b1b1b" stroke-width="2.2"/>', '„Verlauf“: wer wann was erledigt oder entfernt hat, mit einer Taste zum Wiederherstellen.')];
    if (erstes) { blatt(`Gelbe Säcke, ${D.name}`, [...hilfe.filter((_, i) => i !== 2 && i !== 6), leise(gemeinsam() || PFLICHT ? 'Testversion. Dein Standort bleibt immer auf Deinem Handy.' : 'Testversion. Alles bleibt auf Deinem Handy, bis Du es teilst.'), taste('blau', 'Los geht’s', () => zu()), verein && !verein.drin() ? taste('rand', 'Konto anlegen oder anmelden', () => verein.reiter()) : null], { art: 'start' }); merke(ERSTER, '1'); return; }
    const datum = (d) => new Date(d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), aufnahme = D.luftbild ? `, aufgenommen am ${D.luftbild.map(datum).join(' und ')}` : '';
    const netz = leise(''); if ('caches' in window) liegtHier(BEZIRK).then((r) => { netz.textContent = r ? 'Die Karte ist auf diesem Handy gespeichert und läuft auch ohne Netz.' : ''; });
    const eigene = Object.keys(stand.a).filter((i) => stand.a[i][0]), alle = gemeinsam() ? ' Das gilt für das ganze Team.' : '', vorn = art === 'eigen' || verein.leitet(BEZIRK);      // im Team mit Konto setzt nur der Teamleiter zurück
    blatt('Info', [verein ? null : dinoTaste(BEZIRK), feedback && feedback.da() ? taste('rand', 'Feedback geben', () => feedback.formular()) : null, IPHONE ? taste('rand', 'Auf den Home-Bildschirm legen', () => iphoneBlatt(false)) : null, el('h3', {}, 'So geht’s'), ...hilfe, linie('<path d="M23 2 9 9l14 7 14-7zM9 13l14 7 14-7" fill="none" stroke="#1b1b1b" stroke-width="2.2" stroke-linejoin="round"/>', '„Luftbild“ rechts am Rand: dieselbe Karte auf dem Foto. Lädt übers Netz, rund 0,3 MB je Bildschirm. Was Du schon angesehen hast, geht auch ohne Netz.'), netz,
      el('h3', {}, 'Wohneinheiten'), leise('Geschätzt aus dem Zensus 2022: Bekannt ist die Zahl der Wohnungen je 100-Meter-Feld, verteilt nach Größe und Art der Häuser. In der Summe passt das gut, beim einzelnen Haus kann es danebenliegen. Neubauten seit 2022 können fehlen.'),
      vorn ? [el('h3', {}, 'Von vorn anfangen'), leise('Setzt alle Straßen wieder auf offen. Problemstellen, Kommentare und Abschnitte bleiben.' + alle), taste('rand', 'Alle Häkchen löschen', () => alleHaken(gemeinsam())),
        eigene.length ? taste('rand', 'Alle Abschnitte wie am Anfang', () => { const z = tat(() => { for (const i of eigene) stand.a[i] = [null, GS.neueZeit(stand.a[i])]; }); zu(); melde('Wieder die ursprüngliche Einteilung', ['Rückgängig', z], 10000); }) : null] : null,
      IPHONE && (verein ? art === 'eigen' : !team) ? leise('iPhone: Safari kann den gespeicherten Stand löschen, wenn die Karte sieben Tage lang nicht benutzt wurde. Im Team ist er sicher: ' + (verein ? 'einfach wieder anmelden.' : 'einfach die Einladung noch einmal antippen.')) : null,
      el('h3', {}, 'Datenschutz'), verein ? [satz(PFLICHT ? 'Dein Standort bleibt immer auf Deinem Handy. Für alles andere gilt:' : 'Dein Standort bleibt immer auf Deinem Handy, ohne Konto auch alles andere, bis Du es teilst. Mit Konto gilt:'), taste('rand', 'Datenschutz im Team', () => verein.datenschutzBlatt(() => infoBlatt()))] : satz('Keine Anmeldung, keine Zählung, keine Werbung. Dein Standort bleibt immer auf Deinem Handy. Häkchen, Abschnitte, Problemstellen und Kommentare bleiben dort, bis Du sie teilst.'),
      verein && !team ? null : el('p', {}, (verein ? 'Im bisherigen Team mit Code liegen Häkchen, Abschnitte, Problemstellen und Kommentare' : 'Im Team liegen sie') + ' verschlüsselt in einer Firebase Realtime Database von Google (Google LLC, Speicherort Belgien); den Schlüssel haben nur Handys mit dem Team-Code. Bei jedem Abgleich erhält Google technisch bedingt die IP-Adresse des Handys; dabei können Daten in die USA gelangen (', link('https://firebase.google.com/support/privacy?hl=de', 'Datenschutz bei Firebase'), '). „Team für alle beenden“ löscht den gemeinsamen Stand.'),
      satz('Das Luftbild holt Dein Handy direkt beim Landesamt für Geoinformation und Landentwicklung (LGL), aber nur, wenn Du es einschaltest. Das Amt erhält dabei die IP-Adresse des Handys und den angesehenen Kartenausschnitt.'),
      satz('Bitte keine Namen oder Telefonnummern in Kommentare schreiben. Die Seite liegt bei GitHub; dort wird beim Aufruf wie bei jeder Webseite die Internetadresse des Handys übertragen.'),
      el('h3', {}, 'Kartendaten'), el('p', { className: 'leise' }, 'Straßen, Gebäude: © ', link('https://www.openstreetmap.org/copyright', 'OpenStreetMap-Mitwirkende'), ' (ODbL), ', link('https://overturemaps.org', 'Overture Maps Foundation'), '. Hausnummern: Datenquelle LGL, ', link('https://www.lgl-bw.de', 'www.lgl-bw.de'), ', ', link('https://www.govdata.de/dl-de/by-2-0', 'dl-de/by-2-0'), `. Wohneinheiten: Schätzung aus dem Zensus 2022, © Statistisches Bundesamt, BKG, dl-de/by-2-0. Bearbeitet, Stand ${D.stand}. Luftbild: LGL-BW (${new Date().getFullYear()}) Datenlizenz Deutschland – Namensnennung – Version 2.0, www.lgl-bw.de${aufnahme}. Kartenanzeige: MapLibre.`), leise(`Testversion, ohne Gewähr. Fassung ${KENNUNG}`)], { hoch: true, art: 'info' });
  }

  // ---------------------------------------------------------------- Los
  function tippen(e) {
    if (!modus && ueb && ueb.an()) { if (!ueb.tippe(e.lngLat)) zu(); return; }
    if (modus) { if (!modus.finger && modus.tippt) modus.tippt(e.lngLat); return; } const b = 8, m = map.queryRenderedFeatures([[e.point.x - b, e.point.y - b], [e.point.x + b, e.point.y + b]], { layers: ['marken', 'marken-weitere'] }); nadelWeg();
    if (m.length) { problemBlatt(m[0].properties.s); return; }
    const t = treffer(e.lngLat); if (t) { abschnittBlatt(zuAb[t.e].id, { haus: t.strasse ? null : D.e[t.e] }); return; }
    const q = M.hin([e.lngLat.lng, e.lngLat.lat]), p = P.find((x) => !x.weg && ringe(x).some((r) => FORM.innen(q, r.map(M.hin)))); if (p) problemBlatt(p.s); else if (!ueb || !ueb.tippe(e.lngLat)) zu();
  }
  // Gesamtkarte und Nachbarn kommen nach, wenn die Karte schon bedienbar ist; fehlen ihre Daten (kein Netz), bleibt alles wie ohne sie
  function gesamtkarte() {
    if (!window.UEBERSICHT) return;
    UEBERSICHT.anlegen({ map, D, kennung: BEZIRK, fassung: KENNUNG, eigen: () => stand, merke, probe: !!window.PROBE, angemeldet: () => !!verein && verein.drin(), fortschritte: () => verein.fortschritte(), lies: (b) => KONTO.lies('stand/' + b), meldet: (b) => verein.darf(b) || verein.verwalter(), konto: verein ? () => verein.reiter() : null, el, taste, satz, leise, blatt, zu, oeffne, kopf: () => kopf(), polster: ([w, s, o, n]) => polster([...M.hin([w, s]), ...M.hin([o, n])], 14) })
      .then((u) => { ueb = u; if (luft) ansicht(true); document.body.dataset.uebersicht = '1'; }).catch((e) => console.warn('Gesamtkarte', e));
  }
  async function los() {
    const warte = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);
    if (window.KONTO && KONTO.an) vereinAn(); const frisch = !drinnen(); if (frisch) await tor(); reingelassen();
    const r = await fetch(`daten/bezirk-${BEZIRK}.json?f=${KENNUNG}`); if (!r.ok) throw new Error('Daten'); D = await r.json(); if (D.fassung !== FASSUNG) throw new Error('Fassung');
    if (!/[?&]b=/.test(location.search) && !window.PROBE) history.replaceState(history.state, '', location.pathname + '?b=' + BEZIRK + location.hash); const neuHier = !gemerkt && !WUNSCH && !merke(ERSTER); if (!neuHier) merke(ZULETZT, BEZIRK);      // Lesezeichen und Symbol auf dem Home-Bildschirm öffnen so immer diesen Bezirk
    M = vermessen(); const alt = !merke(ABLAGE) && merke(ALT); if (alt) { stand = laden(); speichern(); } art = artJetzt(); stand = laden(); verlaufAn(); if (history.state && history.state.blatt) history.replaceState(null, ''); document.title = `Gelbe Säcke, ${D.name}`; $('bezirk').textContent = D.name; malen();
    if (document.fonts) await warte(Promise.all(['500 20px "Karte Medium"', '600 20px "Karte Semibold"', '700 20px "Karte Bold"', '500 20px "Karte Medium Italic"'].map((f) => document.fonts.load(f, 'Aß1'))), 4000);
    const [w, s, o, n] = D.rahmen, [w2, s2, o2, n2] = D.bezirk, dx = (o - w), dy = (n - s);
    map = new maplibregl.Map({ container: 'karte', style: stil(), bounds: [[w2, s2], [o2, n2]], fitBoundsOptions: { padding: polster([...M.hin([w2, s2]), ...M.hin([o2, n2])], 14) }, maxBounds: [[w - dx, s - dy], [o + dx, n + dy]], maxZoom: 20, dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false, fadeDuration: 150, locale: {} });
    window.karte = map; map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation(); map.setMinZoom(11.5);
    await new Promise((ok, nein) => { map.once('load', ok); map.once('error', (e) => { if (!map.loaded()) nein(e.error); }); setTimeout(ok, 20000); });
    map.addImage('haken', kreis('✓', FARBE.gruen), { pixelRatio: 3 }); malen(); malGesten(); map.on('click', tippen); map.on('dragstart', () => { if (ort.folgt) { ort.folgt = false; ortKnopf(); } });
    verlauf.schweben(map); luftbildAn(); gesamtkarte(); $('laden').remove(); document.body.dataset.fertig = '1'; const c = !PFLICHT && TEAM.liesCode(merke(CODE)); if (c) teamStart(c); vereinStart(); teamZeichen();
    if (ausAdresse()) { /* der Link geht vor */ } else if (frisch) verein.begruesse(); else if (!merke(ERSTER)) { if (neuHier) bezirkBlatt(true); else infoBlatt(true); } if (verein) verein.start(); gleichMelden(); if (feedback) feedback.weiter();
  }
  $('k-zu').onclick = () => zu(); $('k-bezirk').onclick = () => (offen === 'bezirk' ? zu() : bezirkBlatt()); $('k-info').onclick = $('quelle').onclick = () => infoBlatt(); $('k-strassen').onclick = strassenBlatt; $('k-probleme').onclick = () => problemListe(); $('k-verlauf').onclick = () => verlauf.reiter(); $('k-teilen').onclick = () => teilenBlatt(); $('k-marker').onclick = markerModus;
  // Tastatur offen: So viel Platz unter dem Blatt lassen, dass sich jedes Feld und jede Taste darüberschieben lässt
  if (window.visualViewport) { const v = window.visualViewport, f = () => { const h = document.documentElement.clientHeight - v.height - v.offsetTop; document.documentElement.style.setProperty('--tastatur', (v.scale > 1.01 || h < 80 ? 0 : Math.round(h)) + 'px'); }; v.addEventListener('resize', f); v.addEventListener('scroll', f); }
  $('k-ort').onclick = ortTaste; $('k-nah').onclick = () => map.zoomIn(); $('k-weit').onclick = () => map.zoomOut();
  los().catch((e) => { console.error(e); const l = $('laden') || document.body.appendChild(el('div', { id: 'laden' })); const fehlt = !D && navigator.onLine === false, andere = el('div', {}); if (fehlt) for (const b of BEZIRKE.KARTEN) if (b !== BEZIRK) liegtHier(b).then((da) => { if (da) andere.append(taste('rand', BEZIRKE.name(b) + ' öffnen', () => oeffne(b))); });      // ohne Netz geht nur, was schon auf dem Handy liegt
    l.replaceChildren(el('div', {}, satz(fehlt ? `Ohne Netz: Die Karte von ${BEZIRKE.name(BEZIRK)} ist noch nicht auf diesem Handy. Bitte einmal mit Netz öffnen.` : e.message === 'Fassung' ? 'Es gibt eine neue Fassung der Karte. Bitte einmal mit gutem Netz neu laden.' : 'Die Karte lässt sich auf diesem Gerät nicht anzeigen.'), taste('blau', 'Neu laden', () => location.reload()), andere, fehlt || !drinnen() ? null : el('a', { className: 'knopf', href: 'druck/' + BEZIRKE.druck(BEZIRK) }, 'Karte als PDF öffnen'))); });

  // ---------------------------------------------------------------- Neue Fassung
  // Das Handy lädt eine neue Fassung im Hintergrund ganz herunter (sw.js). Direkt nach dem Öffnen wechselt die Karte von selbst, mittendrin nur auf Tipp.
  let beruehrt = false, neuLaden = false; window.addEventListener('pointerdown', () => { beruehrt = true; }, { once: true, capture: true });
  async function neueFassung(w) {
    const f = await new Promise((ok) => { const k = new MessageChannel(); k.port1.onmessage = (e) => ok(e.data); w.postMessage('fassung', [k.port2]); setTimeout(() => ok(null), 5000); }); if (!f) return;
    const wechsle = () => { neuLaden = f !== KENNUNG; w.postMessage('uebernimm'); }; if (f === KENNUNG) { wechsle(); return; }
    let schon; try { schon = sessionStorage.getItem('gelbe-saecke/fassung') === f; sessionStorage.setItem('gelbe-saecke/fassung', f); } catch (e) { schon = true; }      // nie zweimal hintereinander von selbst
    if (!schon && !beruehrt && !modus && ($('blatt').hidden || vorTor) && performance.now() < 20000) wechsle(); else melde('Eine neue Fassung der Karte ist da.', ['Laden', wechsle], 30000);
  }
  if ('serviceWorker' in navigator && !window.PROBE && (location.protocol === 'https:' || location.hostname === 'localhost')) window.addEventListener('load', async () => {
    const sw = navigator.serviceWorker; sw.addEventListener('controllerchange', () => { if (neuLaden) location.reload(); });
    try {
      const a = await sw.register('sw.js'); if (!a) return; Promise.all([sw.ready, drinSeit]).then(([r]) => r.active.postMessage({ karte: BEZIRK })).catch(() => {});      // die Karte dieses Bezirks fürs nächste Mal ablegen, aber erst nach dem Anmelden
      const da = (w) => { if (w && sw.controller) neueFassung(w); }; let zuletzt = Date.now();
      a.addEventListener('updatefound', () => { const w = a.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') da(w); }); }); da(a.waiting);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - zuletzt > 1800000) { zuletzt = Date.now(); a.update().catch(() => {}); } });      // lange offene Karte
    } catch (e) { /* ohne geht es auch, nur nicht ohne Netz */ }
  });
})();
