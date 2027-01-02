// Rechenteil der Handy-Karte, ohne Oberfläche: Stand zusammenführen, Abschnitte bilden, für die Datenbank verpacken.
// Läuft im Browser (window.GS) und in Node (Tests).
(function (g) {
  'use strict';
  const START = Date.UTC(2026, 0, 1);
  const jetzt = () => Math.round((Date.now() - START) / 1000);            // Sekunden seit 1.1.2026
  const zwei = (n) => String(n).padStart(2, '0');
  const zeit = (s) => { const d = new Date(START + s * 1000); return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}., ${zwei(d.getHours())}:${zwei(d.getMinutes())} Uhr`; };
  const wann = (s) => { const tag = new Date(START + s * 1000).toDateString(), d = new Date(), heute = d.toDateString(); d.setDate(d.getDate() - 1); return tag === heute || tag === d.toDateString() ? (tag === heute ? 'heute' : 'gestern') + zeit(s).slice(7) : zeit(s); };      // „heute 14:10 Uhr“
  const zufall = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  const zahl = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');          // 2.369
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sauber = (t, n) => t.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, n);      // Text ohne Steuerzeichen, höchstens n Zeichen

  // --- Karte: jede Hausnummer (12 samt 12/1, 12/2) ist eine Einheit mit laufender Nummer i.
  // w = Wohneinheiten (geschätzt), o = Weg entlang der Straße, g = Straßenseite, z = Abschnitt der Grundkarte
  function einheiten(D) {
    if (D.e) return D.e;
    D.e = []; D.nach = new Map(); D.str = new Map();
    D.abschnitte.forEach((q, z) => q.n.forEach((n, j) => { const e = { i: D.e.length, k: q.s + '|' + n, s: q.s, n, w: q.w[j], o: q.o[j], g: q.g[j], z }; D.nach.set(e.k, e.i); D.e.push(e); if (!D.str.has(e.s)) D.str.set(e.s, []); D.str.get(e.s).push(n); }));
    for (const l of D.str.values()) l.sort((a, b) => a - b);
    for (const q of D.strecken || []) for (const i of q.e || []) D.e[i].r = q.n;        // r: Nummer des kleinen Stichwegs, an dem das Haus liegt
    return D.e;
  }

  // --- Stand. Jede Angabe hat einen Zeitstempel; beim Zusammenführen gilt die neuere. So werden sich alle Handys einig.
  // h = Hausnummern {"Straße|Nr": [1 erledigt | 0 offen, Zeit, wer]}; wer = Kurzkennung der Person, nur mit Konto (konto.js), sonst fehlt sie
  // a = eigene Abschnitte {Schlüssel: [["Straße|Nr", …] | null, Zeit]}
  // p = Problemstellen {Schlüssel: {n: [Name | null, Zeit], u: [Umriss | null, Zeit], w: [1 entfernt | 0, Zeit], k: {id: [Zeit, Text, gelöscht, wer]}}}
  // alt = Hausnummern wie h aus der Zeit vor dieser Saison, nur solange sich der Saisonwechsel noch zurücknehmen lässt
  const leer = () => ({ h: {}, a: {}, p: {} });
  // Bei gleicher Zeit entscheidet der Inhalt, danach gewinnt die Angabe mit Namen (aus der Zeit vor den Konten kommt dieselbe ohne)
  const mitWer = (a, b, n) => { const x = JSON.stringify(a.slice(0, n)), y = JSON.stringify(b.slice(0, n)); return x !== y ? x > y : (a[n] || '') >= (b[n] || ''); };
  const neuer = (a, b) => (!a ? b : !b ? a : a[1] !== b[1] ? (a[1] > b[1] ? a : b) : mitWer(a, b, 2) ? a : b);
  const kommentar = (a, b) => (!a ? b : !b ? a : a[2] || b[2] ? (a[2] ? a : b) : a[0] !== b[0] ? (a[0] > b[0] ? a : b) : mitWer(a, b, 3) ? a : b);
  const neueZeit = (alt) => Math.max(jetzt(), alt ? alt[1] + 1 : 0);
  // --- Saison: Häkchen von vor ihrem Beginn (Sekunden wie oben) zählen nicht mehr. So beginnt überall alles leer, auch wenn ein Handy erst Wochen später wieder Netz hat.
  // behalte: Der Wechsel lässt sich noch zurücknehmen. So lange liegen sie daneben (alt) und wandern auch mit in die Datenbank, danach fallen sie weg (gekuerzt: aus diesem Stand ist etwas weggefallen).
  let beginn = 0, behalte = false; const kurz = new WeakSet(), gekuerzt = (stand) => kurz.has(stand);
  function saisonAb(ab, auchAltes) { const anders = beginn !== ab || behalte !== !!auchAltes; beginn = ab; behalte = !!auchAltes; return anders; }
  function saison(stand) {
    if (!stand.alt && Object.values(stand.h).every((v) => v[1] >= beginn)) return stand;
    const alle = { ...stand.alt }, alt = {}; for (const k in stand.h) alle[k] = neuer(alle[k], stand.h[k]); stand.h = {}; for (const k in alle) (alle[k][1] >= beginn ? stand.h : alt)[k] = alle[k];
    delete stand.alt; if (Object.keys(alt).length) { if (behalte) stand.alt = alt; else kurz.add(stand); } return stand;
  }
  function zusammen(a, b) {
    const z = leer(); for (const f of ['h', 'a', 'alt']) if (z[f] || a[f] || b[f]) { z[f] = { ...a[f] }; for (const k in b[f]) z[f][k] = neuer(z[f][k], b[f][k]); }
    for (const s of new Set([...Object.keys(a.p), ...Object.keys(b.p)])) {
      const x = a.p[s] || {}, y = b.p[s] || {}, q = {}; for (const f of ['n', 'u', 'w']) { const v = neuer(x[f], y[f]); if (v) q[f] = v; }
      q.k = { ...x.k }; for (const i in y.k) q.k[i] = kommentar(q.k[i], y.k[i]);
      z.p[s] = q;
    }
    return saison(z);
  }
  // Rückgängig: setzt nur das zurück, was sich zwischen vor und nach geändert hat, und zwar als neue Änderung (sonst gewänne beim Abgleich die alte).
  // Hat inzwischen jemand anderes etwas anderes daraus gemacht, bleibt es dabei.
  function zuruecknehmen(vor, nach, stand) {
    const noch = (x, y) => !!x && gleich(x[0], y[0]);
    for (const f of ['h', 'a']) for (const k in nach[f]) if (!gleich(vor[f][k], nach[f][k]) && noch(stand[f][k], nach[f][k])) { const v = vor[f][k]; stand[f][k] = [v ? v[0] : f === 'h' ? 0 : null, neueZeit(stand[f][k]), ...(v && v[2] ? [v[2]] : [])]; }
    for (const s in nach.p) {
      const x = vor.p[s] || {}, y = nach.p[s], z = stand.p[s] = stand.p[s] || { k: {} };
      for (const f of ['n', 'u', 'w']) if (!gleich(x[f], y[f]) && noch(z[f], y[f])) z[f] = [x[f] ? x[f][0] : f === 'w' ? 0 : null, neueZeit(z[f])];
      for (const i in y.k) { const alt = (x.k || {})[i]; if (!alt) z.k[i] = [y.k[i][0], '', 1]; else if (y.k[i][2] && !alt[2]) z.k[alt[0].toString(36) + zufall()] = alt; }
    }
    return stand;
  }
  // Namen an Häkchen und Kommentaren entfernen, wenn die Aktion vorbei ist. Zählt als neuere Angabe, sonst kämen sie von den anderen Handys zurück.
  function ohneNamen(stand) {
    for (const h of [stand.h, stand.alt || {}]) for (const k in h) { const v = h[k]; if (v[2]) h[k] = [v[0], v[1] + 1]; }
    for (const s in stand.p) for (const i in stand.p[s].k || {}) { const v = stand.p[s].k[i]; if (v[3]) stand.p[s].k[i] = [v[0] + 1, v[1], v[2]]; } return stand;
  }
  const namenDa = (stand) => Object.values({ ...stand.alt, ...stand.h }).some((v) => v[2]) || Object.values(stand.p).some((q) => Object.values(q.k || {}).some((v) => v[3]));
  const da = (stand, e) => !!(stand.h[e.k] && stand.h[e.k][0]);

  // --- Hausnummern kurz schreiben: Läufe über alle Nummern („2-8“) oder nur gerade bzw. ungerade („1=23“)
  function laeufe(alle, menge) {
    const rest = new Set(menge), aus = [];
    for (const a of alle) {
      if (!rest.has(a)) continue; const lauf = (l) => { const r = []; for (const x of l) if (x >= a) { if (!rest.has(x)) break; r.push(x); } return r; };
      const v = lauf(alle), h = lauf(alle.filter((x) => x % 2 === a % 2)), w = v.length >= h.length ? v : h, nimm = w.length > 2 ? w : [a];
      aus.push([a, nimm[nimm.length - 1], nimm.length < 2 ? '' : w === v ? '-' : '=']); for (const x of nimm) rest.delete(x);
    }
    return aus;
  }
  const nummernText = (alle, menge) => laeufe(alle, menge).map(([a, b, z]) => (z ? a + z + b : a)).join(',');
  function textNummern(alle, t) {
    const aus = [];
    for (const s of t.split(',')) { const m = /^(\d{1,4})(?:([-=])(\d{1,4}))?$/.exec(s); if (!m) throw new Error('Hausnummer'); const a = +m[1], b = m[2] ? +m[3] : a; aus.push(...alle.filter((x) => x >= a && x <= b && (m[2] !== '=' || x % 2 === a % 2))); }
    return aus;
  }
  // Zum Lesen: „Nr. 2 bis 38“, „Nr. 1 bis 23 (ungerade)“, „Nr. 1 bis 7, 12, 14“
  function spanne(D, s, n) {
    const l = laeufe(D.str.get(s), n), halb = l.some((q) => q[2] === '='), art = halb && n.every((x) => x % 2 === n[0] % 2) ? (n[0] % 2 ? ' (ungerade)' : ' (gerade)') : '';
    if (n.length === 2) return `Nr. ${n[0]} und ${n[1]}`; return 'Nr. ' + l.map(([a, b, z]) => (z ? `${a} bis ${b}${z === '=' && !art ? (a % 2 ? ' (ungerade)' : ' (gerade)') : ''}` : a)).join(', ') + art;
  }

  // --- Abschnitte: Grundkarte, darüber die eigenen; ein Haus gehört zum neuesten eigenen Abschnitt, der es enthält
  function abschnitte(D, stand) {
    const E = einheiten(D), zu = new Array(E.length).fill(null), gr = new Map();
    for (const id of Object.keys(stand.a).filter((i) => stand.a[i][0]).sort((x, y) => stand.a[x][1] - stand.a[y][1] || (x < y ? -1 : 1))) for (const k of stand.a[id][0]) { const i = D.nach.get(k); if (i !== undefined) zu[i] = id; }
    for (const e of E) { const id = zu[e.i] || 'b' + D.abschnitte[e.z].id; if (!gr.has(id)) gr.set(id, []); gr.get(id).push(e); }
    return [...gr].map(([id, l]) => {
      const str = [...new Set(l.map((e) => e.s))].sort((a, b) => l.filter((e) => e.s === b).length - l.filter((e) => e.s === a).length || (a < b ? -1 : 1)), f = l.filter((e) => da(stand, e));
      l.sort((a, b) => str.indexOf(a.s) - str.indexOf(b.s) || a.z - b.z || a.o - b.o || a.n - b.n);
      return { id, e: l, strassen: str, s: str.length > 3 ? `${str.slice(0, 2).join(', ')} und ${str.length - 2} weitere` : str.join(', '), eigen: id[0] === 'a', w: summe(l), wf: summe(f), nf: f.length, ganz: f.length === l.length, zeit: f.reduce((m, e) => Math.max(m, stand.h[e.k][1]), 0), wer: [...new Set(f.map((e) => stand.h[e.k]).filter((v) => v[2]).sort((x, y) => y[1] - x[1]).map((v) => v[2]))] };
    }).sort((a, b) => a.s.localeCompare(b.s, 'de') || a.e[0].z - b.e[0].z || a.e[0].o - b.e[0].o);
  }
  const summe = (l) => l.reduce((s, e) => s + e.w, 0);
  const nummern = (D, a) => a.strassen.map((s) => (a.strassen.length > 1 ? s + ' ' : '') + spanne(D, s, a.e.filter((e) => e.s === s).map((e) => e.n).sort((x, y) => x - y))).join('; ');

  // --- Teilstand: erledigt bis zu einem Haus.
  // Schnitt einer Häuserreihe: e = letztes erledigtes Haus; ab = erstes, wenn von hinten gezählt wird; null, wenn nichts, alles oder Verstreutes erledigt ist
  // Häuser an einem kleinen Stichweg (r) zählen dabei nicht mit, sie werden für sich erledigt.
  const vorn = (l) => { const m = l.filter((e) => !e.r); return m.length ? m : l; };
  function kante(alle, stand) { const l = vorn(alle), m = l.map((e) => da(stand, e)), k = m.filter(Boolean).length; return !k || k === l.length ? null : m.slice(0, k).every(Boolean) ? { e: l[k - 1], zurueck: false } : m.slice(-k).every(Boolean) ? { e: l[l.length - k], ab: l[l.length - 1], zurueck: true } : null; }
  const reihe = (a, e, seite) => a.e.filter((x) => x.s === e.s && (!seite || x.g === e.g));
  // zurueck: vom anderen Ende her, seite: nur die Straßenseite dieses Hauses. -> [erledigt, wieder offen]; offen wird, was direkt dahinter schon erledigt war
  function bisHaus(a, e, w, stand) {
    const l = reihe(a, e, w.seite); if (w.zurueck) l.reverse(); const p = l.indexOf(e), rest = l.slice(p + 1), n = rest.findIndex((x) => !da(stand, x)); return [l.slice(0, p + 1), n < 0 ? rest : rest.slice(0, n)];
  }
  // Ist schon etwas erledigt, geht es in derselben Richtung und auf derselben Straßenseite weiter
  function vorschlag(a, e, stand) {
    const beide = kante(reihe(a, e), stand); if (beide) return { zurueck: beide.zurueck, seite: false };
    const hier = reihe(a, e, true), dort = reihe(a, e).filter((x) => x.g !== e.g), k = (l) => l.filter((x) => da(stand, x)).length, h = kante(hier, stand), d = kante(dort, stand); if (h) return { zurueck: h.zurueck, seite: true };
    return { zurueck: !!d && d.zurueck, seite: dort.length > 0 && (k(hier) === 0 || k(hier) === hier.length) && (!!d || k(dort) === 0 || k(dort) === dort.length) && k(hier) + k(dort) > 0 && k(hier) + k(dort) < hier.length + dort.length };
  }
  // Wie weit ist ein angefangener Abschnitt? Je Straße ein Schnitt über beide Seiten, sonst einer je Seite (e: letztes erledigtes Haus, ab: erstes bei
  // umgekehrter Richtung, leer: Seite ganz erledigt). Keine Angabe, wenn die erledigten Häuser verstreut liegen.
  function schnitte(a, stand) {
    return a.strassen.flatMap((s) => {
      const l = vorn(a.e.filter((e) => e.s === s)), q = kante(l, stand); if (q) return [{ s, ...q }];
      const seiten = [0, 1].map((g) => l.filter((e) => e.g === g)).map((x) => ({ x, k: x.filter((e) => da(stand, e)).length, q: kante(x, stand) }));
      if (seiten.some((y) => !y.x.length || (y.k && y.k < y.x.length && !y.q)) || seiten.every((y) => !y.k || y.k === y.x.length) && seiten[0].k * seiten[1].k) return [];
      return seiten.filter((y) => y.k).map((y) => ({ s, ...y.q, seite: y.x.every((e) => e.n % 2) ? 'ungerade Seite' : y.x.every((e) => e.n % 2 === 0) ? 'gerade Seite' : `Seite von Nr. ${y.x[0].n}` }));
    });
  }
  const kanten = (a, stand) => schnitte(a, stand).filter((q) => q.e);
  const bisText = (e, ab) => `${ab ? `von Nr. ${ab.n} ` : ''}bis Nr. ${e.n}`;
  const kantenText = (a, stand) => schnitte(a, stand).map((q) => `${a.strassen.length > 1 ? q.s + ' ' : ''}${q.seite ? q.seite + ' ' : ''}${q.e ? bisText(q.e, q.ab) : 'ganz'}`).join(', ');

  // --- Linien als kurzer Text (Schritte von 0,00001 Grad, rund 1 m)
  function linieText(ring) {
    let aus = '', x = 0, y = 0;
    const z = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { aus += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } aus += String.fromCharCode(v + 63); };
    for (const [a, b] of ring) { const p = Math.round(a * 1e5), q = Math.round(b * 1e5); z(p - x); z(q - y); x = p; y = q; }
    return aus;
  }
  function textLinie(t) {
    const aus = []; let i = 0, x = 0, y = 0;
    const z = () => { let r = 0, s = 0, b; do { if (i >= t.length) throw new Error('Linie unvollständig'); b = t.charCodeAt(i++) - 63; if (b < 0 || b > 63 || s > 30) throw new Error('Linie ungültig'); r |= (b & 31) << s; s += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < t.length) { x += z(); y += z(); aus.push([x / 1e5, y / 1e5]); if (aus.length > 400) throw new Error('Linie zu lang'); }
    return aus;
  }

  // --- Verpacken: kurzer Text (JSON) für den Abgleich
  const nachStrassen = (l) => { const m = new Map(); for (const k of l) { const i = k.lastIndexOf('|'), s = k.slice(0, i); if (!m.has(s)) m.set(s, []); m.get(s).push(+k.slice(i + 1)); } return [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)); };
  function alsText(stand, D) {
    einheiten(D); const alle = (s, n) => D.str.get(s) || n.slice().sort((a, b) => a - b), auf = (o) => Object.keys(o).sort(), haus = { ...stand.alt, ...stand.h };
    const h = nachStrassen(Object.keys(haus)).map(([s, n]) => { const m = new Map(); for (const x of n) { const [v, t, wer] = haus[s + '|' + x], k = (v ? '' : '-') + t.toString(36) + (wer ? '*' + wer : ''); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [s, [...m].map(([k, l]) => k + ':' + nummernText(alle(s, l), l)).sort().join(' ')]; });
    const a = auf(stand.a).map((i) => [i, stand.a[i][1], stand.a[i][0] ? nachStrassen(stand.a[i][0]).map(([s, n]) => [s, nummernText(alle(s, n), n)]) : 0]);
    const p = auf(stand.p).map((s) => {
      const q = stand.p[s], o = { s }; if (q.n) o.n = [q.n[0] === null ? 0 : q.n[0], q.n[1]]; if (q.w) o.w = q.w; if (q.u) o.u = [q.u[0] ? q.u[0].map(linieText) : 0, q.u[1]];
      const k = auf(q.k || {}).map((i) => [i, ...q.k[i]]); if (k.length) o.k = k; return o;
    }).filter((o) => Object.keys(o).length > 1);
    return JSON.stringify({ v: 3, b: D.kennung, h, a, p });
  }
  // Alles, was von anderen kommt, streng prüfen und nur Bekanntes übernehmen. Fassung 2 ist dasselbe ohne Kurzkennungen.
  // milde (Team-Abgleich): eine unpassende Angabe überspringen statt alles zu verwerfen
  function lesen(text, D, milde) {
    const j = JSON.parse(text), z = leer(), grenze = jetzt() + 90000;
    einheiten(D); if (![2, 3].includes(j.v)) throw new Error('version'); if (j.b !== D.kennung) throw new Error('bezirk');
    const t = (v) => { if (!Number.isInteger(v) || v < 0 || v > 4e9) throw new Error('Zeit'); return Math.min(v, grenze); };
    const satz = (v, n) => { if (typeof v !== 'string') throw new Error('Text'); return sauber(v, n); };
    const liste = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []), jede = (l, f) => { for (const q of l) try { f(q); } catch (e) { if (!milde) throw e; } };
    jede(liste(j.h, 500), ([s, l]) => { const alle = D.str.get(s); if (typeof l !== 'string') throw new Error('Hausnummern'); if (alle) for (const q of l.split(' ')) { const m = /^(-?)([0-9a-z]{1,7})(?:\*([0-9A-Za-z_-]{6}))?:([\d,=-]+)$/.exec(q); if (!m) throw new Error('Hausnummern'); for (const n of textNummern(alle, m[4])) z.h[s + '|' + n] = neuer(z.h[s + '|' + n], [m[1] ? 0 : 1, t(parseInt(m[2], 36)), ...(m[3] ? [m[3]] : [])]); } });
    jede(liste(j.a, 1000), ([i, w, l]) => { if (!/^a[0-9a-z]{4,14}$/.test(i)) throw new Error('Abschnitt'); z.a[i] = [l ? liste(l, 100).flatMap(([s, n]) => (D.str.has(s) ? textNummern(D.str.get(s), String(n)).map((x) => s + '|' + x) : [])) : null, t(w)]; });
    const [w, s, o, n] = D.rahmen, drin = (r) => r.length >= 4 && r.length <= 400 && r.every(([x, y]) => x >= w && x <= o && y >= s && y <= n);
    jede(liste(j.p, 300), (q) => {
      if (typeof q.s !== 'string' || !/^(\d{1,3}|n[0-9a-z]{1,12})$/.test(q.s)) throw new Error('Problemstelle');
      const x = { k: {} };
      if (q.n) x.n = [q.n[0] === 0 ? null : satz(q.n[0], 60), t(q.n[1])];
      if (q.w) x.w = [q.w[0] ? 1 : 0, t(q.w[1])];
      if (q.u && q.u[0] === 0) x.u = [null, t(q.u[1])];
      else if (q.u) { if (!Array.isArray(q.u[0]) || !q.u[0].length || q.u[0].length > 6) throw new Error('Umriss'); const r = q.u[0].map((l) => textLinie(String(l))); if (!r.every(drin)) throw new Error('Umriss liegt außerhalb'); x.u = [r, t(q.u[1])]; }
      for (const k of liste(q.k, 200)) { if (!/^[0-9a-z]{1,16}$/.test(k[0])) throw new Error('Kommentar'); x.k[k[0]] = [t(k[1]), satz(k[2], 600), k[3] ? 1 : 0, ...(/^[0-9A-Za-z_-]{6}$/.test(k[4]) ? [k[4]] : [])]; }
      z.p[q.s] = x;
    });
    return saison(z);
  }
  // Vereinskennwort aus dem Link einer Einladung (#v=…)
  const kennwortAusText = (t) => { const m = /[#&?]v=([^&\s]{6,120})/.exec(String(t)); try { return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } };

  // --- Problemstellen: Grundbestand aus der Karte plus eigene Änderungen
  function probleme(D, stand) {
    const aus = D.probleme.map((p) => ({ s: p.kennung || String(p.nr), nr: p.nr, name: p.name, hinweis: p.hinweis || '', umriss: p.umriss, neu: false }));
    const schon = new Set(aus.map((p) => p.s));                           // in die Grundkarte übernommen: nicht doppelt zeigen
    const neue = Object.keys(stand.p).filter((s) => s[0] === 'n' && !schon.has(s) && stand.p[s].u && stand.p[s].u[0] && stand.p[s].n).sort((a, b) => (a < b ? -1 : 1));
    let nr = Math.max(0, ...D.probleme.map((p) => p.nr));
    for (const s of neue) aus.push({ s, nr: ++nr, name: 'Problemstelle', hinweis: '', umriss: [], neu: true });
    for (const p of aus) {
      const q = stand.p[p.s] || {};
      if (q.n && q.n[0] !== null) { p.umbenannt = !p.neu && q.n[0] !== p.name; p.name = q.n[0]; }
      if (q.u && q.u[0]) { p.versetzt = !p.neu; p.umriss = q.u[0]; p.vonHand = true; }
      p.weg = !!(q.w && q.w[0]);
      p.kommentare = Object.keys(q.k || {}).filter((i) => !q.k[i][2]).map((i) => ({ id: i, t: q.k[i][0], text: q.k[i][1], wer: q.k[i][3] || '' })).filter((k) => !p.hinweis.includes(k.text)).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    }
    return aus;
  }
  const neuerSchluessel = (art) => art + Math.floor(jetzt() / 60).toString(36).padStart(5, '0') + zufall().slice(0, 3);      // sortiert sich nach der Zeit

  // --- Fortschritt in Wohneinheiten
  function fortschritt(D, stand) {
    const str = new Map(); let wf = 0, w = 0, nf = 0;
    for (const e of einheiten(D)) { const f = da(stand, e), s = str.get(e.s) || { name: e.s, e: [], w: 0, wf: 0, nf: 0 }; s.e.push(e); s.w += e.w; w += e.w; if (f) { s.wf += e.w; s.nf++; wf += e.w; nf++; } str.set(e.s, s); }
    const l = [...str.values()].sort((a, b) => a.name.localeCompare(b.name, 'de')); for (const s of l) s.ganz = s.nf === s.e.length;
    return { wf, w, nf, n: D.e.length, ganz: nf === D.e.length, strassen: l };
  }
  const prozent = (a, b) => (a >= b ? 100 : Math.min(99, Math.round(100 * a / b)));
  const einheitenText = (w) => (!w ? 'keine Wohneinheiten bekannt' : w === 1 ? 'ca. 1 Wohneinheit' : `ca. ${zahl(w)} Wohneinheiten`);

  const GS = { START, jetzt, zeit, wann, zufall, zahl, gleich, sauber, einheiten, leer, neueZeit, saisonAb, saison, gekuerzt, beginn: () => beginn, zusammen, zuruecknehmen, ohneNamen, namenDa, da, spanne, abschnitte, summe, nummern, bisHaus, vorschlag, kanten, bisText, kantenText, linieText, textLinie, alsText, lesen, kennwortAusText, nummernText, textNummern, nachStrassen, probleme, neuerSchluessel, fortschritt, prozent, einheitenText };
  if (typeof module !== 'undefined' && module.exports) module.exports = GS; else g.GS = GS;
})(typeof window !== 'undefined' ? window : globalThis);
