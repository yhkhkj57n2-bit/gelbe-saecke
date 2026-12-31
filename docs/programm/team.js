// Abgleich: alle Handys eines Teams teilen sich denselben Stand über eine Firebase-Datenbank (nur einfache Netzaufrufe, kein Google-Programm).
// laufend() gilt für beide Wege: mit Konto (Speicher aus konto.js) und für das bisherige Team mit Code, das hier oben steht.
// Mit Code wird der Stand auf dem Handy verschlüsselt. Ablageort und Schlüssel entstehen aus dem Team-Code; der Speicher sieht nur Zeichensalat.
// Muster und Regeln wie beim Strom-Berater: /raum/<64 Zeichen> = {t: Serverzeit, d: Text unter 30000 Zeichen}
(function (g) {
  'use strict';
  const SPEICHER = 'https://strom-berater-default-rtdb.europe-west1.firebasedatabase.app';     // auch in index.html (connect-src) eingetragen
  const ZEICHEN = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', HOECHSTENS = 29900, TAKT = 15000;
  const bytes = (t) => new TextEncoder().encode(t), hex = (b) => Array.from(b, (z) => z.toString(16).padStart(2, '0')).join('');
  const b64 = (b) => { let s = ''; for (const z of b) s += String.fromCharCode(z); return btoa(s); }, ub64 = (t) => Uint8Array.from(atob(t), (z) => z.charCodeAt(0));

  // --- Code: 16 Zeichen ohne verwechselbare Buchstaben
  const neuerCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (z) => ZEICHEN[z & 31]).join('');
  const liesCode = (t) => { const c = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return /^[0-9A-HJKMNP-TV-Z]{16}$/.test(c) ? c : null; };
  const zeigeCode = (c) => c.match(/.{4}/g).join('-');

  async function oeffne(code, bezirk) {
    const roh = await crypto.subtle.importKey('raw', bytes(code), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes('gelbe-saecke-team-1/' + bezirk), iterations: 300000 }, roh, 512));
    return { raum: hex(b.slice(0, 32)), aes: await crypto.subtle.importKey('raw', b.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  async function verschluessle(text, s) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(s.raum) }, s.aes, bytes(text))), a = new Uint8Array(12 + c.length); a.set(iv); a.set(c, 12); return b64(a); }
  async function entschluessle(d, s) { const a = ub64(d); return new TextDecoder('utf-8', { fatal: true }).decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12), additionalData: bytes(s.raum) }, s.aes, a.slice(12))); }

  // -> {wert, marke}; marke (ETag) kennzeichnet den Stand des Raums
  async function ruf(pfad, art, koerper, headers) {
    const c = new AbortController(), uhr = setTimeout(() => c.abort(), 12000);
    try {
      const r = await fetch(SPEICHER + pfad, { method: art || 'GET', body: koerper, headers, signal: c.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: !!koerper && document.visibilityState === 'hidden' });
      if (r.status === 412) throw new Error('inzwischen'); if (!r.ok) throw new Error('Speicher antwortet mit ' + r.status); return { marke: r.headers.get('ETag'), wert: await r.json() };
    } finally { clearTimeout(uhr); }
  }
  // -> {t, text, marke} oder null, wenn es das Team nicht (mehr) gibt
  async function hole(s) { const { wert: r, marke } = await ruf(`/raum/${s.raum}.json`, 'GET', undefined, { 'X-Firebase-ETag': 'true' }); return r && r.d ? { t: r.t, text: await entschluessle(r.d, s), marke } : null; }
  // marke: nur schreiben, wenn der Raum noch auf diesem Stand ist, sonst Fehler „inzwischen“
  async function lege(s, text, marke) {
    const d = await verschluessle(text, s); if (d.length > HOECHSTENS) throw new Error('voll');
    const { wert: a } = await ruf(`/raum/${s.raum}.json`, 'PUT', JSON.stringify({ t: { '.sv': 'timestamp' }, d }), marke ? { 'if-match': marke } : undefined); return a && typeof a.t === 'number' ? a.t : null;
  }
  const loesche = (s) => ruf(`/raum/${s.raum}.json`, 'DELETE');

  // Anschluss an den Raum eines Teams mit Code
  const raum = (code, bezirk, schluessel) => { let s = schluessel || null; const auf = async () => (s = s || await oeffne(code, bezirk)); return { zeit: async () => (await ruf(`/raum/${(await auf()).raum}/t.json`)).wert, hole: async () => hole(await auf()), lege: async (text, marke) => lege(await auf(), text, marke) }; };

  // Laufender Abgleich mit einem Speicher (lager): zeit() -> Serverzeit des letzten Schreibens; hole() -> {t, text, marke} oder null;
  // lege(text, marke) -> t, Fehler „inzwischen“, wenn jemand schneller war; neu: true, wenn ein leerer Speicher „noch nichts da“ heißt und nicht „gibt es nicht mehr“.
  // eigen(): eigener Stand als Text; nimm(text oder null): fremden Stand einarbeiten, true = hier steht mehr als dort; danach(t): nach jedem eigenen Schreiben;
  // melde(art): 'gut', 'offen' (noch nicht übertragen), 'netz', 'voll', 'neuer' (Karte veraltet), 'ende' (Team gibt es nicht mehr), mit Konto auch 'verboten' und 'abgemeldet'
  function laufend({ lager, eigen, nimm, melde, danach }) {
    let bekannt, offen = true, nr = 0, laeuft = false, nochmal = false, aus = false, wecker = null;
    const sichtbar = () => document.visibilityState === 'visible', plane = (ms) => { clearTimeout(wecker); if (!aus && sichtbar()) wecker = setTimeout(runde, ms); };
    async function runde() {
      if (aus) return; if (laeuft) { nochmal = true; return; } laeuft = true; nochmal = false; clearTimeout(wecker); let art = 'gut';
      try {
        const n = nr;
        if (offen || bekannt === undefined || (await lager.zeit()) !== bekannt) {
          for (let i = 0; ; i++) {
            const r = await lager.hole(); if (aus) return; if (!r && !lager.neu) { aus = true; melde('ende'); return; }
            const mehr = nimm(r ? r.text : null); bekannt = r ? r.t : null; if (!mehr) break;
            try { const t = await lager.lege(eigen(), r && r.marke); bekannt = t; if (danach) danach(t); break; } catch (e) { if (e.message !== 'inzwischen' || i > 5) throw e; }      // jemand war schneller: neu holen, zusammenführen, noch einmal
          }
          if (n === nr) offen = false; else nochmal = true;
        }
      } catch (e) { art = { voll: 'voll', version: 'neuer', verboten: 'verboten', abgemeldet: 'abgemeldet' }[e.message] || 'netz'; } finally { laeuft = false; }
      if (aus) return; melde(art === 'gut' && offen ? 'offen' : art); plane(nochmal ? 300 : TAKT);
    }
    const wach = () => { if (sichtbar()) runde(); else if (offen && !laeuft) runde(); };         // beim Weglegen noch schnell abschicken
    document.addEventListener('visibilitychange', wach); window.addEventListener('online', wach); runde();
    return {
      geaendert() { nr++; offen = true; melde('offen'); if (laeuft) nochmal = true; else plane(1000); }, jetzt: runde, offen: () => offen,
      stopp() { aus = true; clearTimeout(wecker); document.removeEventListener('visibilitychange', wach); window.removeEventListener('online', wach); },
    };
  }

  g.TEAM = { SPEICHER, neuerCode, liesCode, zeigeCode, oeffne, hole, lege, loesche, raum, laufend };
})(window);
