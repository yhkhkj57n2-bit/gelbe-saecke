// Rechenteil der Handy-Karte, ohne Oberfläche: Stand zusammenführen, als Link verpacken, Linien glätten.
// Läuft im Browser (window.GS) und in Node (Tests, skripte/uebernehmen.js).
(function (g) {
  'use strict';
  const START = Date.UTC(2026, 0, 1);
  const jetzt = () => Math.round((Date.now() - START) / 60000);           // Minuten seit 1.1.2026
  const alsDatum = (m) => new Date(START + m * 60000);
  const zwei = (n) => String(n).padStart(2, '0');
  const zeit = (m) => { const d = alsDatum(m); return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}., ${zwei(d.getHours())}:${zwei(d.getMinutes())} Uhr`; };
  const zufall = () => Math.random().toString(36).slice(2, 8);

  // --- Stand: e = erledigte Abschnitte {id: [1|0, Zeit]}, p = Änderungen an Problemstellen {schlüssel: {n,u,w: [Wert, Zeit], k: {id: [Zeit, Text, gelöscht]}}}
  const leer = () => ({ e: {}, p: {} });
  const neuer = (a, b) => (!a ? b : !b ? a : b[1] > a[1] ? b : a);
  function zusammen(a, b) {
    const z = { e: { ...a.e }, p: {} };
    for (const id in b.e) z.e[id] = neuer(z.e[id], b.e[id]);
    for (const k of new Set([...Object.keys(a.p), ...Object.keys(b.p)])) {
      const x = a.p[k] || {}, y = b.p[k] || {}, n = {};
      for (const f of ['n', 'u', 'w']) { const v = neuer(x[f], y[f]); if (v) n[f] = v; }
      n.k = { ...(x.k || {}) };
      for (const i in y.k || {}) n.k[i] = n.k[i] && n.k[i][2] ? n.k[i] : y.k[i][2] || !n.k[i] ? y.k[i] : n.k[i];
      z.p[k] = n;
    }
    return z;
  }

  // --- Linien als kurzer Text (Schritte von 0,00001 Grad, rund 1 m)
  function linieText(ring) {
    let aus = '', x = 0, y = 0;
    const zahl = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { aus += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } aus += String.fromCharCode(v + 63); };
    for (const [a, b] of ring) { const p = Math.round(a * 1e5), q = Math.round(b * 1e5); zahl(p - x); zahl(q - y); x = p; y = q; }
    return aus;
  }
  function textLinie(t) {
    const aus = []; let i = 0, x = 0, y = 0;
    const zahl = () => { let r = 0, s = 0, b; do { if (i >= t.length) throw new Error('Linie unvollständig'); b = t.charCodeAt(i++) - 63; if (b < 0 || b > 63 || s > 30) throw new Error('Linie ungültig'); r |= (b & 31) << s; s += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < t.length) { x += zahl(); y += zahl(); aus.push([x / 1e5, y / 1e5]); if (aus.length > 400) throw new Error('Linie zu lang'); }
    return aus;
  }

  // --- Verpacken für den Link: JSON -> UTF-8 -> Base64 (URL-Schreibweise)
  const b64 = (t) => { const b = new TextEncoder().encode(t); let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const ub64 = (t) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
  function packen(stand, bezirk) {
    const e = Object.keys(stand.e).map((id) => (stand.e[id][0] ? '' : '-') + (+id).toString(36) + '.' + stand.e[id][1].toString(36)).join(',');
    const p = Object.keys(stand.p).map((s) => {
      const q = stand.p[s], o = { s };
      if (q.n) o.n = q.n; if (q.w) o.w = q.w; if (q.u) o.u = [q.u[0].map(linieText), q.u[1]];
      const k = Object.keys(q.k || {}).map((i) => [i, ...q.k[i]]); if (k.length) o.k = k;
      return o;
    }).filter((o) => Object.keys(o).length > 1);
    return b64(JSON.stringify({ v: 1, b: bezirk, e, p }));
  }
  // Alles, was aus einem Link kommt, ist fremd: streng prüfen, nur Bekanntes übernehmen
  function auspacken(text, D) {
    const j = JSON.parse(ub64(text)), z = leer(), ids = new Set(D.abschnitte.map((a) => a.id)), grenze = jetzt() + 1500;
    if (j.v !== 1) throw new Error('version'); if (j.b !== D.kennung) throw new Error('bezirk');
    const t = (v) => { if (!Number.isInteger(v) || v < 0 || v > 1e8) throw new Error('Zeit'); return Math.min(v, grenze); };
    const satz = (v, n) => { if (typeof v !== 'string') throw new Error('Text'); return v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, n); };
    for (const s of String(j.e || '').split(',').filter(Boolean).slice(0, 5000)) {
      const m = /^(-?)([0-9a-z]{1,5})\.([0-9a-z]{1,6})$/.exec(s); if (!m) throw new Error('Abschnitt');
      const id = parseInt(m[2], 36); if (ids.has(id)) z.e[id] = [m[1] ? 0 : 1, t(parseInt(m[3], 36))];
    }
    const [w, s, o, n] = D.rahmen, drin = (r) => r.length >= 4 && r.length <= 400 && r.every(([x, y]) => x >= w && x <= o && y >= s && y <= n);
    for (const q of (Array.isArray(j.p) ? j.p : []).slice(0, 300)) {
      if (typeof q.s !== 'string' || !/^(\d{1,3}|n[0-9a-z]{1,12})$/.test(q.s)) throw new Error('Problemstelle');
      const x = { k: {} };
      if (q.n) x.n = [satz(q.n[0], 60), t(q.n[1])];
      if (q.w) x.w = [q.w[0] ? 1 : 0, t(q.w[1])];
      if (q.u) { if (!Array.isArray(q.u[0]) || !q.u[0].length || q.u[0].length > 6) throw new Error('Umriss'); const r = q.u[0].map((l) => textLinie(String(l))); if (!r.every(drin)) throw new Error('Umriss liegt außerhalb'); x.u = [r, t(q.u[1])]; }
      for (const k of (Array.isArray(q.k) ? q.k : []).slice(0, 200)) { if (!/^[0-9a-z]{1,14}$/.test(k[0])) throw new Error('Kommentar'); x.k[k[0]] = [t(k[1]), satz(k[2], 600), k[3] ? 1 : 0]; }
      z.p[q.s] = x;
    }
    return z;
  }
  // Findet den Stand in einem Link oder in einer ganzen Nachricht
  const ausText = (t) => { const m = /[#&?]s=([A-Za-z0-9_-]{8,})/.exec(String(t).replace(/\s*\n\s*(?=[A-Za-z0-9_-]{20,}\s*$)/, '')); return m ? m[1] : null; };

  // --- Problemstellen: Grundbestand aus der Karte plus eigene Änderungen
  function probleme(D, stand) {
    const aus = D.probleme.map((p) => ({ s: p.kennung || String(p.nr), nr: p.nr, name: p.name, hinweis: p.hinweis || '', umriss: p.umriss, neu: false }));
    const da = new Set(aus.map((p) => p.s));                              // schon in die Grundkarte übernommen: nicht doppelt zeigen
    const neue = Object.keys(stand.p).filter((s) => s[0] === 'n' && !da.has(s) && stand.p[s].u && stand.p[s].n).sort((a, b) => a < b ? -1 : 1);
    let nr = Math.max(0, ...D.probleme.map((p) => p.nr));
    for (const s of neue) aus.push({ s, nr: ++nr, name: '', hinweis: '', umriss: [], neu: true });
    for (const p of aus) {
      const q = stand.p[p.s] || {};
      if (q.n) { p.umbenannt = !p.neu && q.n[0] !== p.name; p.name = q.n[0]; }
      if (q.u) { p.versetzt = !p.neu; p.umriss = q.u[0]; p.vonHand = true; }
      p.weg = !!(q.w && q.w[0]);
      p.kommentare = Object.keys(q.k || {}).filter((i) => !q.k[i][2]).map((i) => ({ id: i, t: q.k[i][0], text: q.k[i][1] })).filter((k) => !p.hinweis.includes(k.text)).sort((a, b) => a.t - b.t);
    }
    return aus;
  }
  const neuerSchluessel = () => 'n' + jetzt().toString(36).padStart(5, '0') + zufall().slice(0, 3);      // sortiert sich nach der Zeit

  // --- Fortschritt
  function fortschritt(D, stand) {
    let da = 0, alle = 0; const str = new Map();
    for (const a of D.abschnitte) {
      const f = !!(stand.e[a.id] && stand.e[a.id][0]), s = str.get(a.s) || { name: a.s, ab: [], fertig: 0, nr: 0, nrFertig: 0 };
      s.ab.push(a); s.nr += a.n.length; alle += a.n.length; if (f) { s.fertig++; s.nrFertig += a.n.length; da += a.n.length; } str.set(a.s, s);
    }
    return { da, alle, strassen: [...str.values()].sort((a, b) => a.name.localeCompare(b.name, 'de')) };
  }
  const prozent = (a, b) => (a >= b ? 100 : Math.min(99, Math.round(100 * a / b)));

  // --- Nachricht zum Verschicken
  function nachricht(D, stand, adresse) {
    const f = fortschritt(D, stand), z = [`Gelbe Säcke, ${D.name}`, `Stand ${zeit(jetzt())}`, `Erledigt: ${f.da} von ${f.alle} Hausnummern (${prozent(f.da, f.alle)} %)`];
    const fertig = f.strassen.filter((s) => s.fertig === s.ab.length).map((s) => s.name), halb = f.strassen.filter((s) => s.fertig && s.fertig < s.ab.length).map((s) => `${s.name} (${s.nrFertig} von ${s.nr})`);
    if (fertig.length) z.push('Fertig: ' + fertig.join(', '));
    if (halb.length) z.push('Teilweise: ' + halb.join(', '));
    const pr = [];
    for (const p of probleme(D, stand)) {
      const t = []; if (p.neu && !p.weg) t.push('neu'); if (p.weg) { if (p.neu) continue; t.push('entfernt'); } if (p.versetzt) t.push('neu eingekreist'); if (p.umbenannt) t.push('umbenannt');
      if (!p.weg) for (const k of p.kommentare) t.push(`„${k.text}“`);
      if (t.length) pr.push(`${p.nr} ${p.name}: ${t.join(', ')}`);
    }
    if (pr.length) z.push('', 'Problemstellen:', ...pr);
    z.push('', 'Zum Übernehmen antippen:', adresse + '#s=' + packen(stand, D.kennung));
    return z.join('\n');
  }

  // --- Geometrie in Metern (x nach Osten, y nach Norden, Ursprung Kartenmitte)
  function meter(D) {
    const [w, s, o, n] = D.rahmen, x0 = (w + o) / 2, y0 = (s + n) / 2, kx = 111320 * Math.cos(y0 * Math.PI / 180), ky = 111200;
    return { hin: ([x, y]) => [(x - x0) * kx, (y - y0) * ky], her: ([x, y]) => [x / kx + x0, y / ky + y0] };
  }
  const flaeche = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
  function innen(p, r) { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; }
  function abstand(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
  const zurLinie = (p, l) => { let m = Infinity; for (let i = 1; i < l.length; i++) m = Math.min(m, abstand(p, l[i - 1], l[i])); return m; };
  function einfacher(l, tol) {                                           // Douglas-Peucker
    if (l.length < 3) return l.slice(); let k = 0, m = 0;
    for (let i = 1; i < l.length - 1; i++) { const d = abstand(l[i], l[0], l[l.length - 1]); if (d > m) { m = d; k = i; } }
    return m <= tol ? [l[0], l[l.length - 1]] : [...einfacher(l.slice(0, k + 1), tol).slice(0, -1), ...einfacher(l.slice(k), tol)];
  }
  // Fingerstrich (Meter) -> geschlossener Ring mit wenigen Punkten; null, wenn es kein Bereich ist
  function strichRing(l) {
    if (l.length < 6) return null; let r = l.slice(); const a = r[0], b = r[r.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) r.pop();
    if (flaeche(r) < 60) return null;
    let weit = 0; r.forEach((p, i) => { if (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > Math.hypot(r[weit][0] - r[0][0], r[weit][1] - r[0][1])) weit = i; });
    for (let tol = 1; tol < 40; tol *= 1.4) { const q = [...einfacher(r.slice(0, weit + 1), tol).slice(0, -1), ...einfacher([...r.slice(weit), r[0]], tol).slice(0, -1)]; if (q.length <= 60) return q.length >= 4 && flaeche(q) >= 60 ? q : null; }
    return null;
  }
  function glatt(r, n = 2) { let c = r; for (let k = 0; k < n; k++) c = c.flatMap((p, i) => { const q = c[(i + 1) % c.length]; return [[.75 * p[0] + .25 * q[0], .75 * p[1] + .25 * q[1]], [.25 * p[0] + .75 * q[0], .25 * p[1] + .75 * q[1]]]; }); return c; }

  // Hausnummern kurz: „2–23“, wenn keine andere Gruppe der Straße dazwischenliegt, sonst einzeln
  function spanne(a, alle) {
    const n = a.n, lo = n[0], hi = n[n.length - 1]; if (n.length === 1) return `Nr. ${lo}`; if (n.length === 2) return `Nr. ${lo} und ${hi}`;
    return alle.some((b) => b !== a && b.n.some((x) => x > lo && x < hi)) ? 'Nr. ' + n.join(', ') : `Nr. ${lo} bis ${hi}`;
  }

  const GS = { jetzt, alsDatum, zeit, zufall, leer, zusammen, packen, auspacken, ausText, probleme, neuerSchluessel, fortschritt, prozent, nachricht, meter, flaeche, innen, abstand, zurLinie, einfacher, strichRing, glatt, spanne, linieText, textLinie };
  if (typeof module !== 'undefined' && module.exports) module.exports = GS; else g.GS = GS;
})(typeof window !== 'undefined' ? window : globalThis);
