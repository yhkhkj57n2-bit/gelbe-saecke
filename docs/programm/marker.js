// Marker: Aus einer Fingerspur wird ein Weg auf den Straßen, und daraus die Häuser, an denen der Finger vorbeigekommen ist.
// Läuft im Browser (window.MARKER) und in Node (Tests). Alles in Metern.
(function (g) {
  'use strict';
  const weit = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  // Fußpunkt von p auf a-b: Stelle in Metern ab a, Abstand, seite > 0: p liegt links
  function lot(p, a, b, l) { const dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l, t = Math.max(0, Math.min(l, (p[0] - a[0]) * dx + (p[1] - a[1]) * dy)); return { t, d: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), seite: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) }; }

  // stuecke: [{l: Linie, li, re: Haus links und rechts, n: Nummer des Stichwegs oder leer}], ort: Lage je Haus, haus: {s: Straße, r: Nummer des Stichwegs oder leer}, wege: alle Straßenlinien [{l}]
  function netz(stuecke, ort, haus, wege) {
    const ecken = [], nr = new Map(), K = [], an = [];
    // Die Koordinaten sind auf etwa 10 cm gerundet: Was näher als 30 cm beieinanderliegt, ist dieselbe Ecke. Sonst zerfällt ein Stichweg in Stücke, und die Kreuzung, an der er abzweigt, ist nicht mehr zu erkennen.
    const ecke = (p) => {
      const x = Math.floor(p[0] / .3), y = Math.floor(p[1] / .3); let n = -1, d = .3; for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (const e of nr.get(i + ' ' + j) || []) { const w = weit(ecken[e], p); if (w < d) { d = w; n = e; } }
      if (n < 0) { n = ecken.length; ecken.push(p); an.push([]); const s = x + ' ' + y; if (nr.has(s)) nr.get(s).push(n); else nr.set(s, [n]); } return n;
    };
    const kante = (a, b, li, re, n) => { const l = weit(ecken[a], ecken[b]); if (a === b || l < .01) return; an[a].push(K.length); an[b].push(K.length); K.push({ a, b, l, li, re, n }); };
    for (const q of stuecke) for (let i = 1; i < q.l.length; i++) kante(ecke(q.l[i - 1]), ecke(q.l[i]), q.li, q.re, q.n || 0);
    const aufWeg = (p) => wege.some((w) => { if (w.k && (p[0] < w.k[0] - 2 || p[0] > w.k[2] + 2 || p[1] < w.k[1] - 2 || p[1] > w.k[3] + 2)) return false; for (let i = 1; i < w.l.length; i++) { const l = weit(w.l[i - 1], w.l[i]); if (l && lot(p, w.l[i - 1], w.l[i], l).d < 1.5) return true; } return false; }), N = { ecken, an, K };
    // Lose Enden verbinden. Erst die, die schon auf der nächsten Straße liegen; dann die, die kurz davor aufhören: mit einem Stück ohne Häuser, sofern dort wirklich eine Straße liegt.
    // In dieser Reihenfolge, damit das Ende einer Sackgasse als solches zu erkennen ist: Es hängt über seinen Anfang längst an derselben Straße und bleibt lose.
    for (const grenze of [1.5, 32]) {
      const echt = N.K, tueren = new Map(); N.an.forEach((an, i) => {
        if (an.length !== 1) return; const p = ecken[i]; let best = null; echt.forEach((k, j) => { if (k.ohne || k.a === i || k.b === i) return; const q = lot(p, ecken[k.a], ecken[k.b], k.l); if (q.d < grenze && (!best || q.d < best.d)) best = { ...q, k, j }; }); if (!best) return;
        const { k, j, t, d } = best, eigen = echt[an[0]], schon = wege_(N, { k: an[0], t: eigen.a === i ? 0 : eigen.l }, 3 * d + 12)({ k: j, t }); if (schon && schon.l <= 3 * d + 12) return;
        const A = ecken[k.a], B = ecken[k.b], z = [A[0] + (B[0] - A[0]) * t / k.l, A[1] + (B[1] - A[1]) * t / k.l]; if (d > .6 && ![.25, .5, .75].every((f) => aufWeg([p[0] + (z[0] - p[0]) * f, p[1] + (z[1] - p[1]) * f]))) return;
        if (!tueren.has(j)) tueren.set(j, []); tueren.get(j).push([t, i]);
      });
      // Kanten an diesen Stellen teilen, damit es dort eine Ecke gibt
      const neu = (a, b, li, re, n, ohne) => { const l = weit(ecken[a], ecken[b]); if (a === b) return; while (N.an.length < ecken.length) N.an.push([]); N.an[a].push(N.K.length); N.an[b].push(N.K.length); N.K.push({ a, b, l: Math.max(l, .01), li, re, n, ohne }); };
      N.K = []; N.an = ecken.map(() => []); const verbunden = new Set(); echt.forEach((k, j) => { let von = k.a; for (const [t, i] of (tueren.get(j) || []).sort((x, y) => x[0] - y[0])) { const A = ecken[k.a], B = ecken[k.b], m = t < 1 ? k.a : t > k.l - 1 ? k.b : ecke([A[0] + (B[0] - A[0]) * t / k.l, A[1] + (B[1] - A[1]) * t / k.l]); if (m !== von) neu(von, m, k.li, k.re, k.n, k.ohne); von = m; const s = Math.min(i, m) + ' ' + Math.max(i, m); if (!verbunden.has(s)) { verbunden.add(s); neu(i, m, -1, -1, 0, true); } } if (von !== k.b) neu(von, k.b, k.li, k.re, k.n, k.ohne); });
    }
    // Jedes Haus bekommt seine Stelle: an seinem Stichweg oder an der Straße, Häuser in zweiter Reihe die nächste in derselben Straße. Abgelegene Häuser ohne Straße lassen sich nur antippen.
    N.haeuser = N.K.map(() => []);
    ort.forEach((p, i) => { let b = null, r = 9; N.K.forEach((k, j) => { if (k.ohne || k.n !== (haus[i].r || 0)) return; const q = k.li === i || k.re === i ? 0 : [k.li, k.re].some((e) => haus[e].s === haus[i].s) ? 1 : 2; if (q > r) return; const o = lot(p, ecken[k.a], ecken[k.b], k.l); if (q < r || o.d < b.d) { r = q; b = { ...o, j }; } });
      if (!b || (r === 2 && b.d > 60)) return; const k = N.K[b.j]; N.haeuser[b.j].push({ i, t: b.t, d: b.d, s: k.li === k.re || (k.li !== i && k.re !== i) ? Math.sign(b.seite) || 1 : k.li === i ? 1 : -1 }); });
    // Sackgassen: So weit vor dem Ende gilt es als erreicht. Die Grenze liegt in der Mitte zwischen den letzten Häusern und dem Haus davor, mindestens aber 12 m vor dem Ende:
    // Das ist auf dem Handy nur etwa eine Fingerkuppe, und kurz vor dem Ende hört beim Verteilen kaum jemand auf.
    N.rund = new Map(); N.an.forEach((l, e) => {
      if (l.length !== 1) return; const s = []; let n = e, j = l[0], L = 0; for (let i = 0; i < 60; i++) { const k = N.K[j], vorn = k.a === n; for (const h of N.haeuser[j]) s.push(L + (vorn ? h.t : k.l - h.t)); L += k.l; n = vorn ? k.b : k.a; if (N.an[n].length !== 2) break; j = N.an[n].find((x) => x !== j); }
      s.sort((a, b) => a - b); let i = 0; while (i + 1 < s.length && s[i + 1] - s[0] < 6) i++; N.rund.set(e, { mind: Math.max(Math.min(12, L / 2), s.length ? Math.min(25, L * .7, i + 1 < s.length ? (s[i] + s[i + 1]) / 2 : L * .6) : 0), hoechstens: L * .6 });
    });
    return N;
  }
  // Steht k, t (in Richtung hoch) kurz vor dem Ende einer Sackgasse? grob: so ungenau ist der Finger bei diesem Zoom (m) -> Stücke bis zum Ende oder null
  function bisEnde(N, k, t, hoch, grob = 0) { const aus = []; for (let L = 0, i = 0; i < 12; i++) { const K = N.K[k], e = hoch ? K.b : K.a, z = hoch ? K.l : 0; L += Math.abs(z - t); aus.push([k, t, z]); if (L > 25) return null; if (N.an[e].length === 1) { const r = N.rund.get(e); return L <= Math.max(r.mind, Math.min(grob, r.hoechstens)) ? aus : null; } if (N.an[e].length !== 2) return null; k = N.an[e].find((x) => x !== k); if (k === undefined) return null; hoch = N.K[k].a === e; t = hoch ? 0 : N.K[k].l; } return null; }

  // Kürzester Weg von einer Stelle {k, t} zu allen anderen, höchstens bis grenze Meter: liefert f(ziel) -> {l, schritte} oder null
  function wege_(N, ab, grenze) {
    const d = new Map(), her = new Map(), fertig = new Set(), K = N.K[ab.k]; d.set(K.a, ab.t); d.set(K.b, Math.min(d.has(K.b) ? d.get(K.b) : Infinity, K.l - ab.t));
    for (;;) { let n = -1, m = grenze; for (const [e, w] of d) if (!fertig.has(e) && w <= m) { m = w; n = e; } if (n < 0) break; fertig.add(n); for (const j of N.an[n]) { const k = N.K[j], z = k.a === n ? k.b : k.a; if (!d.has(z) || m + k.l < d.get(z)) { d.set(z, m + k.l); her.set(z, [n, j]); } } }
    return (ziel) => {
      if (ziel.k === ab.k) return { l: Math.abs(ziel.t - ab.t), schritte: [{ k: ab.k, von: ab.t, bis: ziel.t }] };
      const z = N.K[ziel.k], uebrig = (e) => (e === z.a ? ziel.t : z.l - ziel.t); let best = null; for (const e of [z.a, z.b]) if (fertig.has(e) && (!best || d.get(e) + uebrig(e) < best.l)) best = { l: d.get(e) + uebrig(e), e }; if (!best) return null;
      const s = [{ k: ziel.k, von: best.e === z.a ? 0 : z.l, bis: ziel.t }]; let e = best.e; while (her.has(e)) { const [n, j] = her.get(e), k = N.K[j]; s.unshift({ k: j, von: k.a === n ? 0 : k.l, bis: k.a === n ? k.l : 0 }); e = n; } s.unshift({ k: ab.k, von: ab.t, bis: e === K.a ? 0 : K.l }); return { l: best.l, schritte: s };
    };
  }

  // Ein Strich. weiter(p, fang): nächster Punkt der Fingerspur, fang = so weit daneben darf er liegen
  function strich(N) {
    let W = [], teile = [], sack = [], fest = new Map(), seiten = 0, letzter = null, weg = 0; const S = {};
    const ende = () => { const s = W[W.length - 1]; return { k: s.k, t: s.bis }; }, eckeVon = (s, t) => (t <= .001 ? N.K[s.k].a : t >= N.K[s.k].l - .001 ? N.K[s.k].b : -1), lang = (s) => Math.abs(s.bis - s.von);
    // Zurück auf demselben Weg kürzt den Strich
    function dazu(s) {
      const l = W[W.length - 1];
      if (l && l.k === s.k) { l.bis = s.bis; if (W.length > 1 && lang(l) < .001) W.pop(); return; }
      if (lang(s) < .001) return; const n = eckeVon(s, s.von);
      // Ganz in einen Stichweg hinein und wieder heraus: der bleibt markiert, wenn es danach anderswo weitergeht
      sack = sack.filter((q) => { if (q.n !== n || q.w[0].k === s.k) return q.n !== n; teile.push({ w: q.w, neben: true }); return false; }); W.push(s);
    }
    // Ein kleiner Stichweg, dessen Ende der Strich erreicht hat, bleibt markiert, auch wenn man darin hin- und herwischt oder gleich wieder umkehrt: Kürzen lohnt sich auf den paar Metern nicht.
    function merkeStichweg(e, zum) {
      const n = N.K[e.k].n; if (!n) return; let i = W.length - 1; while (i > 0 && (N.K[W[i - 1].k].n === n || N.K[W[i - 1].k].ohne)) i--;
      const w = W.slice(i).map((s) => ({ ...s })); w[w.length - 1].bis = zum[0][2]; for (const [k, a, b] of zum.slice(1)) w.push({ k, von: a, bis: b }); const l = w.reduce((s, x) => s + lang(x), 0), z = eckeVon(w[w.length - 1], w[w.length - 1].bis); if (!fest.has(z) || fest.get(z).l < l) fest.set(z, { l, w });
    }
    // Steht die Spur am Ende einer Sackgasse? Dann den Weg seit der letzten Kreuzung merken
    function pruefeSack() {
      const e = W[W.length - 1], zum = e.bis === e.von ? null : bisEnde(N, e.k, e.bis, e.bis > e.von); if (!zum) return; merkeStichweg(e, zum);
      let i = W.length - 1; while (i >= 0 && N.an[eckeVon(W[i], W[i].von)] && N.an[eckeVon(W[i], W[i].von)].length < 3) i--; if (i < 1) return;
      const w = W.slice(i).map((s) => ({ ...s })); w[w.length - 1].bis = zum[0][2]; for (const [k, a, b] of zum.slice(1)) w.push({ k, von: a, bis: b }); sack = sack.filter((q) => q.n !== eckeVon(W[i], W[i].von)); sack.push({ n: eckeVon(W[i], W[i].von), w });
    }
    function einer(p, fang) {
      weg += letzter ? weit(p, letzter) : 0; letzter = p; const nah = []; N.K.forEach((k, j) => { if (k.ohne) return; const a = N.ecken[k.a], b = N.ecken[k.b]; if (Math.min(a[0], b[0]) - fang > p[0] || Math.max(a[0], b[0]) + fang < p[0] || Math.min(a[1], b[1]) - fang > p[1] || Math.max(a[1], b[1]) + fang < p[1]) return; const o = lot(p, a, b, k.l); if (o.d <= fang) nah.push({ k: j, ...o }); });
      if (!nah.length) return; nah.sort((a, b) => a.d - b.d); let best = null;
      if (W.length) { const f = wege_(N, ende(), weg * 2.5 + 40); for (const z of nah) { const r = f(z); if (!r) continue; const wert = z.d + .6 * Math.max(0, r.l - weg); if (!best || wert < best.wert) best = { z, r, wert }; } }
      if (best) { for (const s of best.r.schritte) dazu(s); if (!W.length) W = [{ k: best.z.k, von: best.z.t, bis: best.z.t }]; pruefeSack(); } else { if (W.length) { if (nah[0].d > fang * .6) return; teile.push({ w: W }); } best = { z: nah[0] }; W = [{ k: nah[0].k, von: nah[0].t, bis: nah[0].t }]; sack = []; }
      weg = 0; const s = W[W.length - 1]; if (best.z.d > 2) seiten = seiten * .97 + Math.max(-15, Math.min(15, best.z.seite)) * (s.bis >= s.von ? 1 : -1);
    }
    let vor = null; S.weiter = (p, fang) => { const n = vor ? Math.max(1, Math.ceil(weit(p, vor) / Math.max(4, fang / 3))) : 1, a = vor || p; for (let i = 1; i <= n; i++) einer([a[0] + (p[0] - a[0]) * i / n, a[1] + (p[1] - a[1]) * i / n], fang); vor = p; return S; };
    // Kurze Stummel um eine Kreuzung herum sind Zittern, kein Wille
    function gestutzt(w, kurz, grob) {
      const von = (l) => { const a = l[0]; if (!a || (lang(a) && bisEnde(N, a.k, a.von, a.von > a.bis, grob))) return l; let s = 0; for (let i = 0; i < l.length - 1; i++) { s += lang(l[i]); if (s > kurz) return l; if (N.an[eckeVon(l[i], l[i].bis)].length > 2) return l.slice(i + 1); } return l; };
      const um = (l) => l.slice().reverse().map((s) => ({ ...s, von: s.bis, bis: s.von })); return um(von(um(von(w))));
    }
    // kurz: Stummel bis zu dieser Länge weglassen, luft: so weit vor und hinter dem Strich zählen Häuser noch mit, einseitig: nur die Seite, auf der der Finger lief
    S.ergebnis = ({ kurz = 0, luft = 5, grob = 0, einseitig = false } = {}) => {
      const seite = einseitig ? Math.sign(seiten) || 1 : 0, haeuser = new Map(), linien = []; let letztes = null;
      const alle = [...(einseitig ? [] : [...fest.values()].map((q) => ({ w: q.w, neben: true }))), ...teile.filter((q) => q.neben || q.w.reduce((s, x) => s + lang(x), 0) > kurz), ...(sack.length && W.length && sack.some((q) => q.n === eckeVon(W[W.length - 1], W[W.length - 1].bis)) ? sack.filter((q) => q.n === eckeVon(W[W.length - 1], W[W.length - 1].bis)).map((q) => ({ w: q.w, neben: true })) : []), { w: W }];
      for (const q of alle) {
        if (!q.w.length) continue; const w = q.neben ? q.w : gestutzt(q.w, kurz, grob), dran = [], anfang = [], schluss = [];
        const strecke = (k, t0, t1, hin) => { const a = Math.min(t0, t1) - .01, b = Math.max(t0, t1) + .01, r = t1 >= t0 === hin ? 1 : -1; return N.haeuser[k].filter((h) => h.t >= a && h.t <= b && (!seite || h.s * r * (q.neben ? 0 : 1) === seite || (q.neben && seite))).sort((x, y) => (t1 >= t0 ? x.t - y.t : y.t - x.t)); };
        const verlaenger = (s, vorn) => { const aus = []; let k = s.k, t = vorn ? s.von : s.bis, hoch = vorn ? s.bis < s.von : s.bis >= s.von, rest = luft; if (w.length === 1 && lang(s) < .01 && vorn) hoch = false; const zum = lang(s) > .01 && bisEnde(N, k, t, hoch, grob); if (zum) { (vorn ? anfang : schluss).push(...zum); return zum; } for (let n = 0; n < 12; n++) { const K = N.K[k], e = hoch ? K.b : K.a, platz = hoch ? K.l - t : t; const d = Math.min(rest, platz); aus.push([k, t, hoch ? t + d : t - d]); rest -= d; if (rest <= .001 || N.an[e].length !== 2) break; const j = N.an[e].find((x) => x !== k); if (j === undefined) break; hoch = N.K[j].a === e; t = hoch ? 0 : N.K[j].l; k = j; } return aus; };
        for (const [k, a, b] of verlaenger(w[0], true).reverse()) dran.push(...strecke(k, b, a, true)); for (const s of w) dran.push(...strecke(s.k, s.von, s.bis, true)); for (const [k, a, b] of verlaenger(w[w.length - 1], false)) dran.push(...strecke(k, a, b, true));
        for (const h of dran) { haeuser.set(h.i, h); if (!q.neben) letztes = h.i; }
        linien.push([...anfang.map(([k, a, b]) => ({ k, von: b, bis: a })).reverse(), ...w, ...schluss.map(([k, a, b]) => ({ k, von: a, bis: b }))].flatMap((s, i) => { const K = N.K[s.k], A = N.ecken[K.a], B = N.ecken[K.b], o = (t) => [A[0] + (B[0] - A[0]) * t / K.l, A[1] + (B[1] - A[1]) * t / K.l]; return i ? [o(s.bis)] : [o(s.von), o(s.bis)]; }));
      }
      return { haeuser: [...haeuser.keys()], letztes, linien, seite: -seite };
    };
    return S;
  }
  // Nächste Stelle auf einer Straße: d Abstand in Metern, p der Punkt dort
  function naechste(N, p) {
    let b = { d: Infinity, p: null }; for (const k of N.K) { if (k.ohne) continue; const A = N.ecken[k.a], B = N.ecken[k.b], o = lot(p, A, B, k.l); if (o.d < b.d) b = { d: o.d, p: [A[0] + (B[0] - A[0]) * o.t / k.l, A[1] + (B[1] - A[1]) * o.t / k.l] }; } return b;
  }

  const MARKER = { netz, strich, naechste, wege: wege_ };
  if (typeof module !== 'undefined' && module.exports) module.exports = MARKER; else g.MARKER = MARKER;
})(typeof window !== 'undefined' ? window : globalThis);
