// Formen in Metern: aus einem Fingerstrich einen schönen Umriss machen, der sich um die eingekreisten Häuser und Straßen legt.
// Läuft im Browser (window.FORM) und in Node (Tests).
(function (g) {
  'use strict';
  const flaeche = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };       // gegen den Uhrzeigersinn positiv
  function innen(p, r) { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; }
  function abstand(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
  const zurLinie = (p, l) => { let m = Infinity; for (let i = 1; i < l.length; i++) m = Math.min(m, abstand(p, l[i - 1], l[i])); return m; };
  const kasten = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
  const laenge = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
  function einfacher(l, tol) {                                           // Douglas-Peucker
    if (l.length < 3) return l.slice(); let k = 0, m = 0;
    for (let i = 1; i < l.length - 1; i++) { const d = abstand(l[i], l[0], l[l.length - 1]); if (d > m) { m = d; k = i; } }
    return m <= tol ? [l[0], l[l.length - 1]] : [...einfacher(l.slice(0, k + 1), tol).slice(0, -1), ...einfacher(l.slice(k), tol)];
  }
  function ringEinfacher(r, hoechstens, ab = .5) {
    let weit = 0; r.forEach((p, i) => { if (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > Math.hypot(r[weit][0] - r[0][0], r[weit][1] - r[0][1])) weit = i; });
    for (let tol = ab; ; tol *= 1.3) { const q = [...einfacher(r.slice(0, weit + 1), tol).slice(0, -1), ...einfacher([...r.slice(weit), r[0]], tol).slice(0, -1)]; if (q.length <= hoechstens) return q; }
  }
  // Ecken abrunden (Chaikin); so wird ein gespeicherter Umriss gezeichnet
  function glatt(r, n = 2) { let c = r; for (let k = 0; k < n; k++) c = c.flatMap((p, i) => { const q = c[(i + 1) % c.length]; return [[.75 * p[0] + .25 * q[0], .75 * p[1] + .25 * q[1]], [.25 * p[0] + .75 * q[0], .25 * p[1] + .75 * q[1]]]; }); return c; }
  function gleichmaessig(r, n) {                                         // Ring in n gleich lange Schritte teilen
    const c = [...r, r[0]], L = laenge(c), aus = []; let i = 1, s = 0;
    for (let k = 0; k < n; k++) { const ziel = L * k / n; for (;;) { const d = Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]); if (s + d >= ziel || i === c.length - 1) { const t = d ? Math.min(1, (ziel - s) / d) : 0; aus.push([c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])]); break; } s += d; i++; } }
    return aus;
  }
  function weich(r, schritte) {                                          // Ring glätten: jeder Punkt wird zum gewichteten Mittel seiner Nachbarn
    const n = r.length, w = []; let s = 0; for (let i = -3 * Math.ceil(schritte); i <= 3 * Math.ceil(schritte); i++) { const v = Math.exp(-i * i / (2 * schritte * schritte)); w.push([i, v]); s += v; }
    return r.map((_, k) => { let x = 0, y = 0; for (const [i, v] of w) { const p = r[(((k + i) % n) + n) % n]; x += p[0] * v; y += p[1] * v; } return [x / s, y / s]; });
  }

  // --- Raster: Flächen füllen, Abstände, Höhenlinie
  function raster(k, rand, felder) { const f = Math.max(.7, (Math.max(k[2] - k[0], k[3] - k[1]) + 2 * rand) / felder); return { f, x0: k[0] - rand, y0: k[1] - rand, b: Math.ceil((k[2] - k[0] + 2 * rand) / f) + 1, h: Math.ceil((k[3] - k[1] + 2 * rand) / f) + 1 }; }
  function fuelle(R, m, r) {                                             // zählt Umläufe, damit auch doppelt gefahrene Kreise voll sind
    for (let j = 0; j < R.h; j++) {
      const y = R.y0 + j * R.f, s = []; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] > y) !== (q[1] > y)) s.push([p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1]), q[1] > p[1] ? 1 : -1]); }
      s.sort((a, b) => a[0] - b[0]); let u = 0; for (let i = 0; i < s.length - 1; i++) { u += s[i][1]; if (u) for (let x = Math.max(0, Math.ceil((s[i][0] - R.x0) / R.f)), e = Math.min(R.b - 1, Math.floor((s[i + 1][0] - R.x0) / R.f)); x <= e; x++) m[j * R.b + x] = 1; }
    }
  }
  // Abstand jedes Felds zum nächsten Feld mit m == wert, in Metern (Felzenszwalb und Huttenlocher)
  function fern(R, m, wert = 1) {
    const { b, h, f } = R, d = new Float64Array(b * h), n = Math.max(b, h), q = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < d.length; i++) d[i] = m[i] === wert ? 0 : 1e12;
    const reihe = (ab, schritt, l) => { let k = 0; v[0] = 0; z[0] = -1e15; z[1] = 1e15; for (let i = 0; i < l; i++) q[i] = d[ab + i * schritt];
      for (let i = 1; i < l; i++) { let s; do { const p = v[k]; s = (q[i] + i * i - q[p] - p * p) / (2 * i - 2 * p); } while (s <= z[k] && --k >= 0); k++; v[k] = i; z[k] = s; z[k + 1] = 1e15; }
      k = 0; for (let i = 0; i < l; i++) { while (z[k + 1] < i) k++; d[ab + i * schritt] = (i - v[k]) * (i - v[k]) + q[v[k]]; } };
    for (let x = 0; x < b; x++) reihe(x, b, h); for (let y = 0; y < h; y++) reihe(y * b, 1, b);
    for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]) * f; return d;
  }
  // Linien F = 0 als geschlossene Ringe, größter zuerst; F >= 0 ist innen und liegt links der Laufrichtung
  function ringe(R, F) {
    const { b, h, f, x0, y0 } = R, weiter = new Map(), S = 0, E = 1, N = 2, W = 3, TAFEL = [[], [S, W], [E, S], [E, W], [N, E], [S, W, N, E], [N, S], [N, W], [W, N], [S, N], [E, S, W, N], [E, N], [W, E], [S, E], [W, S], []];
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < b - 1; x++) { const i = y * b + x, c = (F[i] >= 0 ? 1 : 0) | (F[i + 1] >= 0 ? 2 : 0) | (F[i + b + 1] >= 0 ? 4 : 0) | (F[i + b] >= 0 ? 8 : 0), k = [2 * i, 2 * (i + 1) + 1, 2 * (i + b), 2 * i + 1], t = TAFEL[c]; for (let q = 0; q < t.length; q += 2) weiter.set(k[t[q]], k[t[q + 1]]); }
    const punkt = (k) => { const i = k >> 1, j = k & 1 ? i + b : i + 1, t = F[i] === F[j] ? .5 : F[i] / (F[i] - F[j]), x = i % b, y = Math.floor(i / b); return k & 1 ? [x0 + x * f, y0 + (y + t) * f] : [x0 + (x + t) * f, y0 + y * f]; }, aus = [];
    while (weiter.size) { const r = [], a = weiter.keys().next().value; let k = a; do { r.push(punkt(k)); const n = weiter.get(k); weiter.delete(k); k = n; } while (k !== undefined && k !== a); if (r.length > 3) aus.push(r); }
    return aus.filter((r) => flaeche(r) > 0).sort((p, q) => flaeche(q) - flaeche(p));
  }
  const deckung = (a, b) => { let s = 0, v = 0; for (let i = 0; i < a.length; i++) { if (a[i] && b[i]) s++; if (a[i] || b[i]) v++; } return v ? s / v : 0; };

  // --- Fingerstrich -> eingekreiste Fläche; null, wenn es kein Bereich ist
  function strichFlaeche(l) {
    if (l.length < 6) return null; const k = kasten(l), R = raster(k, 6, 180), m = new Uint8Array(R.b * R.h); fuelle(R, m, l);
    const D = fern(R, m), F = D.map((d) => 1.5 - d), r = ringe(R, F)[0]; return r && flaeche(r) >= 90 ? r : null;
  }
  const linieLang = (r, sigma) => { const n = Math.max(40, Math.min(400, Math.round(laenge([...r, r[0]]) / 2))), q = gleichmaessig(r, n); return weich(q, sigma * n / laenge([...r, r[0]])); };          // glätten mit sigma Metern
  const halbDrin = (h, ring) => h.r.filter((p) => innen(p, ring)).length >= h.r.length / 2;
  // Der Strich, ruhig gezogen; eingekreiste Häuser liegen ganz drin, dafür gibt die Linie nach außen nach
  function geglaettet(ring, haeuser) {
    const gross = Math.sqrt(Math.abs(flaeche(ring))), k = kasten(ring), drin = haeuser.filter((h) => h.k[0] < k[2] && h.k[2] > k[0] && h.k[1] < k[3] && h.k[3] > k[1] && halbDrin(h, ring)), r = linieLang(ring, Math.max(4, Math.min(16, gross * .12))); if (!drin.length) return r;
    const schluss = Math.max(16, Math.min(45, gross * .35)), R = raster(kasten([...r, ...drin.flatMap((h) => h.r)]), schluss + 12, 240), m = new Uint8Array(R.b * R.h), s = new Uint8Array(m.length); fuelle(R, s, r);
    for (const h of drin) { fuelle(R, m, h.r); for (const p of h.r) m[Math.round((p[1] - R.y0) / R.f) * R.b + Math.round((p[0] - R.x0) / R.f)] = 1; }
    const dHaus = fern(R, m), dStrich = fern(R, s), a = new Uint8Array(m.length); for (let i = 0; i < a.length; i++) a[i] = Math.min(dStrich[i], dHaus[i] - 6) <= schluss ? 1 : 0;
    const q = ringe(R, fern(R, a, 0).map((d) => d - schluss))[0]; return q ? linieLang(q, 5) : r;
  }
  // Eng um die eingekreisten Häuser und Straßenstücke
  function umHaeuser(ring, haeuser, linien) {
    const k = kasten(ring), nah = (q) => q[0] < k[2] && q[2] > k[0] && q[1] < k[3] && q[3] > k[1], drin = haeuser.filter((h) => nah(h.k) && halbDrin(h, ring)), kern = [...drin.flatMap((h) => h.r)], wege = [];
    for (const l of linien) if (nah(l.k)) for (let i = 1; i < l.l.length; i++) { const a = l.l[i - 1], b = l.l[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)); for (let j = 0; j <= n; j++) { const p = [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]; if (innen(p, ring)) wege.push(p); } }
    if (!drin.length && wege.length < 12) return null;
    for (const p of wege) kern.push(p); const R = raster(kasten(kern.concat(ring)), 78, 240), m = new Uint8Array(R.b * R.h), feld = (p) => Math.round((p[1] - R.y0) / R.f) * R.b + Math.round((p[0] - R.x0) / R.f);
    for (const h of drin) { fuelle(R, m, h.r); for (const p of h.r) m[feld(p)] = 1; } const s = new Uint8Array(m.length); fuelle(R, s, ring); const zumStrich = fern(R, s);
    for (const p of wege) m[feld(p)] = 1; const weit = fern(R, m), RAND = 5.5, von = Math.max(22, Math.min(45, Math.sqrt(Math.abs(flaeche(ring))) * .3));
    for (const schluss of [von, von * 1.5]) {                            // Lücken zwischen den Häusern schließen, notfalls großzügiger
      const a = new Uint8Array(m.length); for (let i = 0; i < a.length; i++) a[i] = weit[i] <= RAND + schluss ? 1 : 0; const tief = fern(R, a, 0), F = new Float64Array(m.length);
      for (let i = 0; i < F.length; i++) F[i] = Math.min(tief[i] - schluss, 9 - zumStrich[i]);
      const r = ringe(R, F); if (r.length && (schluss > von || !r[1] || flaeche(r[1]) < 60)) return linieLang(r[0], 4.5);
    }
    return null;
  }
  // Längliche, runde Form mit gleicher Lage, Richtung und Größe
  function oval(ring) {
    const R = raster(kasten(ring), 4, 90), m = new Uint8Array(R.b * R.h); fuelle(R, m, ring); let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
    for (let j = 0; j < R.h; j++) for (let i = 0; i < R.b; i++) if (m[j * R.b + i]) { n++; x += i; y += j; xx += i * i; yy += j * j; xy += i * j; }
    x /= n; y /= n; xx = xx / n - x * x; yy = yy / n - y * y; xy = xy / n - x * y; const w = Math.atan2(2 * xy, xx - yy) / 2, d = Math.sqrt((xx - yy) ** 2 / 4 + xy * xy), a = 2 * Math.sqrt((xx + yy) / 2 + d) * R.f, b = Math.max(4, 2 * Math.sqrt(Math.max(0, (xx + yy) / 2 - d)) * R.f), E = 2 / 2.7;
    let r = Array.from({ length: 36 }, (_, i) => { const t = i * Math.PI / 18, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** E * a, Math.sign(s) * Math.abs(s) ** E * b]; });
    const f = Math.sqrt(flaeche(ring) / flaeche(r)); return r.map(([p, q]) => [R.x0 + x * R.f + f * (p * Math.cos(w) - q * Math.sin(w)), R.y0 + y * R.f + f * (p * Math.sin(w) + q * Math.cos(w))]);
  }
  // Alle passenden Formen, die beste zuerst. haeuser: [{r: Ring, k: Kasten}], linien: [{l: Linie, k: Kasten}]
  function formen(ring, haeuser, linien) {
    const R = raster(kasten(ring), 20, 130), voll = (r) => { const m = new Uint8Array(R.b * R.h); fuelle(R, m, r); return m; }, S = voll(ring);
    return [['strich', geglaettet(ring, haeuser)], ['haeuser', umHaeuser(ring, haeuser, linien)], ['oval', oval(ring)]].filter((q) => q[1]).map(([art, r]) => ({ art, ring: ringEinfacher(r, 60), wert: deckung(voll(r), S) })).filter((q) => q.art === 'strich' || q.wert > .3);
  }

  // Umrechnung Grad <-> Meter (x nach Osten, y nach Norden, Ursprung Kartenmitte)
  function meter([w, s, o, n]) { const x0 = (w + o) / 2, y0 = (s + n) / 2, kx = 111320 * Math.cos(y0 * Math.PI / 180), ky = 111200; return { hin: ([x, y]) => [(x - x0) * kx, (y - y0) * ky], her: ([x, y]) => [x / kx + x0, y / ky + y0] }; }

  const FORM = { meter, flaeche, innen, abstand, zurLinie, kasten, laenge, glatt, einfacher, ringEinfacher, strichFlaeche, formen, geglaettet, umHaeuser, oval };
  if (typeof module !== 'undefined' && module.exports) module.exports = FORM; else g.FORM = FORM;
})(typeof window !== 'undefined' ? window : globalThis);
