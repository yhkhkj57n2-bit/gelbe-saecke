// Nur für die Probeseite: erfundene Bearbeitungsstände für alle Bezirke, danach startet die Karte.
(function () {
  'use strict';
  const ANTEIL = { '1_nord': 1, '1_sued': .45, '2_ost': 1, '2_west': .6, 3: .3, '4_ost': .75, '4_west': 0, '5_ost': .5, '5_west': .85, '6_ost': .35, '6_west': .55, '7_ost': .2, '7_west': 1, '8_ost': 1, '8_mitte': .4, '8_west': 0, 9: .7, hirschau: .9, hagelloch: 1, sulzau: .4 }, SAAT = 'gelbe-saecke/probe-uebersicht';
  const mitte = (f) => { const r = (f.type === 'Polygon' ? f.coordinates : f.coordinates[0])[0]; return [r.reduce((a, p) => a + p[0], 0) / r.length * .66, r.reduce((a, p) => a + p[1], 0) / r.length]; };
  // Wie eine echte Tour: an einer Ecke anfangen, immer zum nächsten Abschnitt, mit etwas Unordnung; die letzten zwei sind nur angefangen
  function stand(b, teil) {
    const jetzt = Math.round((Date.now() - Date.UTC(2026, 0, 1)) / 1000), h = {}, ab = b.ab.filter((a) => a.f).map((a, i) => ({ a, m: mitte(a.f), x: ((i * 7919) % 97) / 97 })); if (!teil) return { v: 2, h, a: {}, p: {} };
    const start = ab.reduce((p, q) => (q.m[0] + q.m[1] < p.m[0] + p.m[1] ? q : p)), soll = b.w * teil; let ist = 0, t = jetzt - 86400 * (2 + (b.w % 5)) * (teil === 1 ? 2 : 1); const d = (q) => Math.hypot(q.m[0] - start.m[0], q.m[1] - start.m[1]) * (1 + q.x * .35);
    ab.sort((p, q) => d(p) - d(q)); let halb = 2;
    for (const { a } of ab) { const voll = ist < soll || teil === 1; if (!voll && !halb--) break; t = Math.min(t + 1500 + (a.n.length * 131) % 2400, jetzt - 600); a.n.slice(0, voll ? undefined : Math.ceil(a.n.length * .4)).forEach((n, j) => { h[a.s + '|' + n] = [1, tags(t) + (j >> 3) * 60]; ist += a.w[j]; }); }
    if (teil === 1) for (const a of b.ab) for (const n of a.n) h[a.s + '|' + n] = h[a.s + '|' + n] || [1, tags(t)]; return { v: 2, h, a: {}, p: {} };
  }
  // Uhrzeiten wie bei einer echten Tour: zwischen 10 und 17 Uhr
  const tags = (s) => { const d = new Date(Date.UTC(2026, 0, 1) + s * 1000); d.setHours(10 + d.getHours() % 7); return Math.min(Math.round((d - Date.UTC(2026, 0, 1)) / 1000), Math.round((Date.now() - Date.UTC(2026, 0, 1)) / 1000) - 300); };
  window.PROBE = { oeffne(b) { try { localStorage.setItem('gelbe-saecke/bezirk', b); } catch (e) { /* dann bleibt es bei 6 West */ } location.reload(); } };
  (async () => {
    try {
      localStorage.setItem('gelbe-saecke/start', '1'); if (!localStorage.getItem('gelbe-saecke/bezirk')) localStorage.setItem('gelbe-saecke/bezirk', '5_west');
      if (localStorage.getItem(SAAT) !== '1') { const U = await (await fetch('daten/uebersicht.json')).json(); for (const b of U.bezirke) localStorage.setItem(`gelbe-saecke/${b.b}/2`, JSON.stringify(stand(b, ANTEIL[b.b]))); localStorage.setItem(SAAT, '1'); }
    } catch (e) { console.warn('Probe', e); }
    const s = document.createElement('script'); s.src = 'programm/app.js'; document.body.append(s);
    const p = document.createElement('div'); p.id = 'probe'; p.textContent = 'Probe mit erfundenen Ständen'; document.body.append(p);
  })();
})();
