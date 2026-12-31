// Luftbilder des Landes: holen, auf dem Handy aufheben, bei schlechtem Netz Ersatz liefern. Umgeschaltet und eingefärbt wird in app.js.
// Die Karte fragt nach luftbild://z/x/y. Kommt ein Bild nicht, bekommt sie, was gröber oder feiner schon da ist, sonst ein durchsichtiges, und fragt nach ein paar Sekunden von selbst wieder.
(function (g) {
  'use strict';
  const DIENST = 'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IMAGES_DOP_20_RGB&STYLES=&CRS=EPSG:3857&WIDTH=512&HEIGHT=512&FORMAT=image/jpeg&BBOX=';
  const ABLAGE = 'gelbe-saecke-luftbild', HOECHSTENS = 600, FRISCH = 60 * 864e5, KANTE = 512, HALB = 20037508.342789244, WARTE = [2, 4, 8, 15];      // 600 Bilder sind rund 35 MB, die ältesten gehen zuerst
  const adresse = (z, x, y) => { const k = 2 * HALB / Math.pow(2, z); return DIENST + [x * k - HALB, HALB - (y + 1) * k, (x + 1) * k - HALB, HALB - y * k].map((v) => v.toFixed(2)).join(','); };
  // Dieselbe Stelle i Stufen gröber: [z, x, y, links, oben, Breite des Ausschnitts]
  const groeber = (z, x, y, i) => { const n = 1 << i, b = KANTE / n; return [z - i, x >> i, y >> i, (x % n) * b, (y % n) * b, b]; };
  // Die Bilder i Stufen feiner: [z, x, y, links, oben, Breite] im großen Bild
  const feiner = (z, x, y, i) => { const n = 1 << i, b = KANTE / n, l = []; for (let q = 0; q < n * n; q++) l.push([z + i, x * n + q % n, y * n + Math.floor(q / n), (q % n) * b, Math.floor(q / n) * b, b]); return l; };

  let offen = null, abgelegt = 0, unterwegs = 0; const pech = new Map();       // pech: Adresse -> {n: wie oft vergeblich, z, x, y}
  const ablage = () => offen || (offen = ('caches' in g ? g.caches.open(ABLAGE) : Promise.resolve(null)).catch(() => null));
  const liegt = async (z, x, y) => { const c = await ablage(); return c ? c.match(adresse(z, x, y)).catch(() => null) : null; };
  async function aufheben(url, bild) {
    const c = await ablage(); if (!c) return; await c.put(url, new Response(bild, { headers: { 'content-type': bild.type, 'x-geholt': String(Date.now()) } }));
    if (abgelegt++ % 25 === 0) { const k = await c.keys(); for (const q of k.slice(0, Math.max(0, k.length - HOECHSTENS))) await c.delete(q); }
  }
  async function hole(url, signal) {
    const ab = new AbortController(), halt = () => ab.abort(), uhr = setTimeout(halt, 25000); if (signal) { if (signal.aborted) halt(); signal.addEventListener('abort', halt); }
    if (++unterwegs === 1) LUFTBILD.sag('laedt');
    try {
      const r = await fetch(url, { signal: ab.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }), b = await r.blob(); if (!r.ok || !b.type.startsWith('image/')) throw new Error(`Luftbild: ${r.status} ${b.type}`);
      const bild = await createImageBitmap(b); aufheben(url, b).catch(() => {}); return bild;
    } finally { clearTimeout(uhr); if (signal) signal.removeEventListener('abort', halt); if (!--unterwegs) LUFTBILD.sag('fertig'); }
  }
  async function ersatz(z, x, y) {
    const c = document.createElement('canvas'); c.width = c.height = KANTE; const k = c.getContext('2d'); let etwas = false;
    for (let i = 1; i < 5 && !etwas; i++) { const [gz, gx, gy, l, o, b] = groeber(z, x, y, i), da = await liegt(gz, gx, gy); if (da) { k.drawImage(await createImageBitmap(await da.blob()), l, o, b, b, 0, 0, KANTE, KANTE); etwas = true; } }
    for (const i of [2, 1]) for (const [fz, fx, fy, l, o, b] of z + i <= LUFTBILD.quelle.maxzoom ? feiner(z, x, y, i) : []) { const da = await liegt(fz, fx, fy); if (da) { k.drawImage(await createImageBitmap(await da.blob()), l, o, b, b); etwas = true; } }
    const bild = await createImageBitmap(etwas ? c : new ImageData(1, 1)); c.width = c.height = 0; return bild;          // Speicher gleich freigeben, das iPhone hat für Zeichenflächen wenig
  }
  // Antwort für MapLibre. cacheControl sagt der Karte, wann sie wieder fragen soll
  async function lade(anfrage, abbruch) {
    const [z, x, y] = anfrage.url.split('/').slice(-3).map(Number), url = adresse(z, x, y), gut = (data) => ({ data, cacheControl: 'max-age=86400' }), da = await liegt(z, x, y);
    if (da) try { const bild = await createImageBitmap(await da.blob()); if (Date.now() - da.headers.get('x-geholt') > FRISCH) hole(url).catch(() => {}); return gut(bild); } catch (e) { /* beschädigt: neu holen */ }
    try { const bild = await hole(url, abbruch.signal); pech.delete(url); LUFTBILD.sag('da'); return gut(bild); } catch (e) {
      if (abbruch.signal.aborted) throw e; const n = pech.has(url) ? pech.get(url).n + 1 : 1; pech.set(url, { n, z, x, y }); if (n > 1) LUFTBILD.sag('fehlt');
      return { data: await ersatz(z, x, y).catch(() => createImageBitmap(new ImageData(1, 1))), cacheControl: 'max-age=' + WARTE[Math.min(n, WARTE.length) - 1] };
    }
  }
  // sag(art): laedt, fertig (nichts mehr unterwegs), da (Bild kam übers Netz), fehlt (auch der zweite Versuch ging schief)
  const LUFTBILD = { quelle: { type: 'raster', tiles: ['luftbild://{z}/{x}/{y}'], tileSize: 256, minzoom: 11, maxzoom: 18 }, sag() {}, fehlende: () => [...pech.values()], ersatz, adresse, groeber, feiner };
  if (typeof module !== 'undefined' && module.exports) module.exports = LUFTBILD; else { g.LUFTBILD = LUFTBILD; g.maplibregl.addProtocol('luftbild', lade); }
})(typeof window !== 'undefined' ? window : globalThis);
