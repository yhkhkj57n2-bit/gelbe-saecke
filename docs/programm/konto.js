// Konto: Anmelden bei Firebase Authentication, Lesen und Schreiben in der Datenbank des Vereins. Nur einfache Netzaufrufe, kein Google-Programm.
// Die Mailadresse geht ausschließlich an den Anmeldedienst. Sie steht nie in der Datenbank (firebase/regeln.js weist sie ab) und wird auf dem Handy nicht gespeichert.
// Läuft im Browser (window.KONTO) und in Node (Prüfwert für firebase/regeln.js, Tests).
(function (g) {
  'use strict';
  const DIENST = g.DIENST || {}, KONTEN = 'https://identitytoolkit.googleapis.com/v1/accounts:', AUSWEISE = 'https://securetoken.googleapis.com/v1/token', ORT = 'gelbe-saecke/konto', JETZT = { '.sv': 'timestamp' };
  const HOECHSTENS = 190000, ZEICHEN = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', WARTEN = 10500;      // WARTEN: Abstand zwischen zwei Versuchen mit dem Vereinskennwort (Regel: 10 s)
  const bytes = (t) => new TextEncoder().encode(t), hex = (b) => Array.from(new Uint8Array(b), (z) => z.toString(16).padStart(2, '0')).join('');

  // --- Vereinskennwort: Groß und klein, Striche und Leerzeichen sind egal. In die Datenbank geht beim Anmelden nur der Prüfwert,
  // damit dort nichts Lesbares steht, wenn jemand aus Versehen sein eigenes Passwort eintippt.
  const kennwortKern = (t) => String(t || '').normalize('NFC').toLowerCase().replace(/[^0-9a-zäöüß]/g, '');
  async function probe(kennwort) {
    const roh = await crypto.subtle.importKey('raw', bytes(kennwortKern(kennwort)), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes('gelbe-saecke-kennwort-1'), iterations: 300000 }, roh, 256));
  }
  const neuesKennwort = () => 'Gelb-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (z) => ZEICHEN[z & 31]).join('');
  // --- Vorname, höchstens 20 Zeichen, nur Buchstaben, Leerzeichen und Bindestrich („Jonas K“); null, wenn es keiner ist
  const nameAus = (t) => { const s = String(t || '').normalize('NFC').replace(/[.\s]+/g, ' ').trim().replace(/(^|[ -])(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase()); return s.length <= 20 && /^\p{L}[\p{L}\p{M} -]+$/u.test(s) ? s : null; };
  const kurz = (uid) => String(uid || '').slice(0, 6);                    // steht an Häkchen und Kommentaren; den Namen dazu kennt nur die Mitgliederliste

  // --- Netz. Fehler kommen als kurzes Wort: 'netz', 'verboten', 'inzwischen', 'abgemeldet' oder die Kennung des Anmeldedienstes (EMAIL_EXISTS …)
  async function netz(url, opt) {
    const c = new AbortController(), uhr = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: c.signal, ...opt }); return { r, j: await r.json().catch(() => null) }; } catch (e) { throw new Error('netz'); } finally { clearTimeout(uhr); }
  }
  const grund = ({ r, j }) => String((j && j.error && (j.error.message || j.error)) || 'Dienst ' + r.status).split(' : ')[0];
  // referrerPolicy origin: So lässt sich der Schlüssel später in der Google-Konsole auf diese Webadresse beschränken
  async function dienst(was, koerper) { const a = await netz(KONTEN + was + '?key=' + DIENST.schluessel, { method: 'POST', referrerPolicy: 'origin', headers: { 'content-type': 'application/json', 'X-Firebase-Locale': 'de' }, body: JSON.stringify(koerper) }); if (!a.r.ok) throw new Error(grund(a)); return a.j; }

  // --- Wer ist angemeldet? {uid, name, r: Schlüssel zum Erneuern des Ausweises, stufe}. Unterbricht jemand das Anlegen, geht es bei der gemerkten Stufe weiter:
  // 'eintritt' (Vereinskennwort und Vorname fehlen), 'mail' (wartet auf die Bestätigung), 'drin' (Mitglied). Ohne r: abgelaufen, neu anmelden.
  let ich = null, ausweis = null, frisch = null, melder = () => {};
  function lade() { try { ich = JSON.parse(localStorage.getItem(ORT)); } catch (e) { ich = null; } if (!ich || !ich.uid || !ich.stufe) ich = null; }
  function merke(neu) { ich = neu && { ...ich, ...neu }; try { if (ich) localStorage.setItem(ORT, JSON.stringify(ich)); else localStorage.removeItem(ORT); } catch (e) { /* privates Fenster: gilt bis zum Schließen */ } melder(); }
  if (typeof localStorage !== 'undefined' && typeof window !== 'undefined') { lade(); window.addEventListener('storage', (e) => { if (e.key === ORT) { const alt = ich && ich.uid; lade(); if ((ich && ich.uid) !== alt) ausweis = null; melder(); } }); }

  const nimmAusweis = (a) => { ausweis = { t: a.idToken || a.id_token, bis: Date.now() + (a.expiresIn || a.expires_in) * 1000 - 300000 }; return ausweis.t; };
  const imAusweis = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return {}; } };
  async function erneuere() {
    const { uid, r } = ich, a = await netz(AUSWEISE + '?key=' + DIENST.schluessel, { method: 'POST', referrerPolicy: 'origin', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: r }) }), noch = ich && ich.uid === uid;
    if (a.r.ok && a.j) { if (!noch) throw new Error('abgemeldet'); if (a.j.refresh_token !== r) merke({ r: a.j.refresh_token }); return nimmAusweis(a.j); }
    if (/^(TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN|INVALID_GRANT_TYPE|MISSING_REFRESH_TOKEN)$/.test(grund(a))) { if (noch) { ausweis = null; merke({ r: null }); } throw new Error('abgemeldet'); }
    throw new Error('netz');
  }
  // Der Ausweis gilt eine Stunde und wird still erneuert
  async function zeige(neu) { if (!ich || !ich.r) throw new Error('abgemeldet'); if (!neu && ausweis && Date.now() < ausweis.bis) return ausweis.t; frisch = frisch || erneuere().finally(() => { frisch = null; }); return frisch; }

  // --- Datenbank des Vereins -> {wert, marke}; marke (ETag) kennzeichnet den Stand dieser Stelle
  // pfad darf eine Abfrage mitbringen: verlauf/6_west?orderBy="t"&startAt=5
  async function db(art, pfad, wert, kopf, nochmal) {
    const t = await zeige(nochmal), [ort, frage] = pfad.split('?'), a = await netz(`${DIENST.ablage}/${ort.split('/').map(encodeURIComponent).join('/')}.json?${frage ? encodeURI(frage) + '&' : ''}auth=${t}`, { method: art, headers: kopf, body: wert === undefined ? undefined : JSON.stringify(wert), keepalive: art !== 'GET' && document.visibilityState === 'hidden' });
    if (a.r.ok) return { wert: a.j, marke: a.r.headers.get('ETag') }; if (a.r.status === 412) throw new Error('inzwischen');
    if (a.r.status === 401 && !nochmal && !/permission/i.test(grund(a))) return db(art, pfad, wert, kopf, true); throw new Error(a.r.status === 401 || a.r.status === 403 ? 'verboten' : 'netz');
  }
  const lies = async (pfad) => (await db('GET', pfad)).wert, schreib = (pfad, wert) => db('PUT', pfad, wert), aendere = (teile) => db('PATCH', '', teile), loesche = (pfad) => db('DELETE', pfad);
  // Der gemeinsame Stand eines Bezirks, Anschluss für TEAM.laufend
  const lager = (bezirk) => ({
    neu: true, zeit: () => lies(`stand/${bezirk}/t`),
    hole: async () => { const { wert: r, marke } = await db('GET', 'stand/' + bezirk, undefined, { 'X-Firebase-ETag': 'true' }); return r && typeof r.d === 'string' ? { t: r.t, text: r.d, marke } : null; },
    lege: async (text, marke) => { if (text.length > HOECHSTENS) throw new Error('voll'); return (await db('PUT', 'stand/' + bezirk, { t: JETZT, von: ich.uid, d: text }, { 'if-match': marke || 'null_etag' })).wert.t; },
  });

  // --- Anlegen und Anmelden
  const angemeldet = (a, mehr) => { nimmAusweis(a); if (ich && ich.uid !== a.localId) ich = null; merke({ uid: a.localId, r: a.refreshToken, ...mehr }); };
  async function anlegen(mail, passwort) { angemeldet(await dienst('signUp', { email: mail, password: passwort, returnSecureToken: true }), { stufe: 'eintritt', name: null }); }
  const gesperrt = async () => (await lies('gesperrt/' + ich.uid)) === true;
  // Vereinskennwort prüfen lassen und den Vornamen belegen. Fehler: 'kennwort', 'name' (vergeben), 'gesperrt'
  async function eintreten(name, kennwort) {
    const { uid } = ich, alt = ich.name, wort = name.toLowerCase();
    if (!(await lies('zugang/' + uid))) {
      const k = await probe(kennwort), rest = (ich.versuch || 0) + WARTEN - Date.now(); if (rest > 0) await new Promise((ok) => setTimeout(ok, Math.min(rest, WARTEN)));
      try { await schreib('eintritt/' + uid, { t: JETZT, k }); } catch (e) { if (e.message === 'verboten') throw new Error(await gesperrt() ? 'gesperrt' : 'warten'); throw e; } merke({ versuch: Date.now() });
      try { await schreib('zugang/' + uid, true); } catch (e) { throw e.message === 'verboten' ? new Error('kennwort') : e; }
    }
    try { await schreib('namen/' + wort, uid); } catch (e) { if (e.message === 'verboten') throw new Error(await gesperrt() ? 'gesperrt' : 'name'); throw e; }
    if (alt && alt.toLowerCase() !== wort) await loesche('namen/' + alt.toLowerCase()).catch(() => {}); merke({ name, stufe: 'mail' });
  }
  // zurueck: Nach dem Bestätigen führt eine Taste zurück zur Karte. Das geht nur, wenn die Webadresse im Firebase-Projekt eingetragen ist (Authentication, Autorisierte Domains); sonst ohne
  async function brief(was) { const zurueck = typeof location !== 'undefined' && location.origin + location.pathname; try { await dienst('sendOobCode', { ...was, continueUrl: zurueck }); } catch (e) { if (!/CONTINUE_URI|DOMAIN/.test(e.message)) throw e; await dienst('sendOobCode', was); } }
  const schickeMail = async () => brief({ requestType: 'VERIFY_EMAIL', idToken: await zeige() });
  const meineMail = async () => { const a = await dienst('lookup', { idToken: await zeige() }); return a.users[0].email; };
  // Ist die Mail bestätigt? Dann Mitglied werden -> true. Fehler 'name': inzwischen hat ihn jemand anderes
  async function bestaetigt() {
    if (ich.stufe === 'drin') return true; const { uid, name } = ich; if (!imAusweis(await zeige(true)).email_verified) return false;
    const schon = await lies('mitglieder/' + uid); if (schon) { merke({ name: schon.name, stufe: 'drin' }); return true; }      // auf einem anderen Handy fertig geworden
    try { await schreib('mitglieder/' + uid, { name, seit: JETZT }); } catch (e) { if (e.message !== 'verboten') throw e; if (await gesperrt()) throw new Error('gesperrt'); merke({ stufe: 'eintritt' }); throw new Error('name'); }
    await gruenden(); merke({ stufe: 'drin' }); return true;
  }
  // Wer sich mit dem Gründercode aus den Regeln angemeldet hat, wird Verwalter, solange es noch keinen gibt; bei allen anderen lehnt die Datenbank ab
  async function gruenden() { if (!(await lies('verwaltung'))) await schreib('verwaltung/' + ich.uid, true).catch((e) => { if (e.message !== 'verboten') throw e; }); }
  async function anmelden(mail, passwort) {
    // Dasselbe Konto wie zuletzt, nur die Anmeldung war abgelaufen: Stufe behalten, sonst ginge verloren, was noch nicht übertragen ist
    const a = await dienst('signInWithPassword', { email: mail, password: passwort, returnSecureToken: true }), noch = !!ich && ich.uid === a.localId && ich.stufe === 'drin'; if (noch) { angemeldet(a); return; }
    angemeldet(a, { stufe: 'eintritt', name: null });
    try { const m = await lies('mitglieder/' + ich.uid); if (m) merke({ name: m.name, stufe: 'drin' }); else if (await gesperrt()) throw new Error('gesperrt'); } catch (e) { abmelden(); throw e; }      // halb angemeldet gibt es nicht
  }
  const vergessen = (mail) => brief({ requestType: 'PASSWORD_RESET', email: mail });
  function abmelden() { ausweis = null; merke(null); }
  async function umbenennen(name) {
    const { uid } = ich, m = await lies('mitglieder/' + uid), alt = m.name.toLowerCase(), neu = name.toLowerCase(), teile = { ['mitglieder/' + uid]: { name, seit: m.seit }, ['namen/' + neu]: uid }; if (alt !== neu) teile['namen/' + alt] = null;
    try { await aendere(teile); } catch (e) { throw e.message === 'verboten' ? new Error('name') : e; } merke({ name });
  }
  const nenne = (name) => merke({ name });                                  // auf einem anderen Handy umbenannt
  // Alles entfernen, was die Datenbank über mich weiß, dann das Konto selbst mitsamt Mailadresse. teams: Bezirke, in denen ich etwas darf
  async function raeume(teams) { const { uid, name } = ich, t = { ['mitglieder/' + uid]: null, ['zugang/' + uid]: null }; if (name) t['namen/' + name.toLowerCase()] = null; for (const b of teams) t[`rechte/${b}/${uid}`] = null; await aendere(t); await loesche('eintritt/' + uid).catch(() => {}); }
  async function loeschen(passwort, teams) { angemeldet(await dienst('signInWithPassword', { email: await meineMail(), password: passwort, returnSecureToken: true })); await raeume(teams); await dienst('delete', { idToken: ausweis.t }); abmelden(); }
  // Vor der Bestätigung noch einmal von vorn (vertippte Mailadresse). Klappt das Löschen nicht, bleibt nur ein unbestätigtes Konto ohne Rechte zurück.
  async function verwerfen() { try { await raeume([]); await dienst('delete', { idToken: await zeige() }); } catch (e) { if (e.message === 'netz') throw e; } abmelden(); }

  const KONTO = { an: !!(DIENST.schluessel && DIENST.ablage), JETZT, ORT, ich: () => ich, beiWechsel: (f) => { melder = f; }, kennwortKern, probe, neuesKennwort, nameAus, kurz, lies, schreib, aendere, loesche, lager, anlegen, eintreten, schickeMail, meineMail, bestaetigt, gruenden, anmelden, vergessen, abmelden, umbenennen, nenne, loeschen, verwerfen };
  if (typeof module !== 'undefined' && module.exports) module.exports = KONTO; else g.KONTO = KONTO;
})(typeof window !== 'undefined' ? window : globalThis);
