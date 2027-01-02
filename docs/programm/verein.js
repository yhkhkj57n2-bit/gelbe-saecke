// Verein: Konto anlegen und anmelden, Teams, Leitungen, Verwaltung. Oberfläche und Rechte zu konto.js.
// Mitmachen nimmt und gibt sich jeder selbst, auch die Leitung eines freien Bezirks. Wieder abgeben lässt sich die nur über einen Verwalter.
// Was hier ausgeblendet ist, lehnt auch die Datenbank ab (firebase/regeln.js); die Karte zeigt nur, was ohnehin geht.
// H: Bausteine und Anschlüsse aus app.js
window.VEREIN = function (H) {
  'use strict';
  const K = window.KONTO, { TEAMS, KARTEN, name: bezirk } = window.BEZIRKE, { GS, BEZIRK, SEITE, el, taste, satz, leise, blatt, zu, melde, waehle, merke, verschicke, saison: M } = H, ORT = 'gelbe-saecke/verein', TAKT = 60000;
  const ZEIGE = [...TEAMS].sort((a, b) => KARTEN.includes(b[0]) - KARTEN.includes(a[0]));      // Bezirke mit Karte zuerst
  const paar = (...l) => el('div', { className: 'paar' }, l), flach = (text, tun) => taste('rand flach', text, tun);

  // ---------------------------------------------------------------- Wer ist im Verein, wer darf was? Auf dem Handy abgelegt, damit es auch ohne Netz stimmt
  // m = Mitglieder {Person: {name, seit, kann?}}, v = Verwalter {Person: true}, l = Leitung {Bezirk: Person}, r = Teams {Bezirk: {Person: bearbeiten}} (leitung, lesen und anfrage stammen von früher),
  // f = Fortschritt {Bezirk: {t, e, g}}, s = gesperrte Bezirke {Bezirk: {t, von, grund}}, j = laufende Saison (saison.js), null = noch keine angelegt
  const LEER = () => ({ m: {}, v: {}, l: {}, r: {}, f: {}, s: {}, j: null }); let V = LEER(), holt = null, naechstes = null, wecker = null, geholt = 0, unbekannt = false, gemeldet = [0, 0]; const gesucht = new Set();
  try { V = { ...V, ...JSON.parse(merke(ORT)) }; } catch (e) { /* kommt beim nächsten Holen */ }
  const ich = K.ich, drin = () => !!(ich() && ich().stufe === 'drin'), ichId = () => (ich() || {}).uid, verwalter = () => drin() && !!V.v[ichId()], rechtIn = (W, b, uid) => (uid && W.l[b] === uid ? 'leitung' : (W.r[b] || {})[uid] || '');
  const recht = (b, uid = ichId()) => rechtIn(V, b, uid), gesperrt = (b) => V.s[b] || null, imTeam = (b) => drin() && /^(leitung|bearbeiten)$/.test(recht(b)), darf = (b) => imTeam(b) && !gesperrt(b), leitet = (b) => darf(b) && recht(b) === 'leitung', fuehrt = (b) => leitet(b) || verwalter();      // fuehrt: darf das Team zusammenstellen
  const nameVon = (uid) => (V.m[uid] || {}).name || 'Unbekannt', nachName = (a, b) => nameVon(a).localeCompare(nameVon(b), 'de'), und = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1]);
  const mitIn = (W, b, r) => [...new Set([W.l[b], ...Object.keys(W.r[b] || {})])].filter((u) => W.m[u] && rechtIn(W, b, u) === r), mit = (b, r) => mitIn(V, b, r).sort(nachName), leiter = (b) => mit(b, 'leitung')[0] || '';      // leiter: '' = der Bezirk ist frei
  // Name zur Kurzkennung an Häkchen und Kommentaren; '' für ehemalige Mitglieder
  function werIst(kurz) { const u = kurz && Object.keys(V.m).find((x) => K.kurz(x) === kurz); if (kurz && !u && !gesucht.has(kurz)) { unbekannt = true; gesucht.add(kurz); } return u ? nameVon(u) : ''; }
  const werSind = (l) => und(l.map(werIst).filter(Boolean));
  const anfragen = () => (drin() ? H.feedback.zahl() : 0);      // Zahl am Reiter „Team“: neues Feedback, nur für Verwalter
  const sichern = () => merke(ORT, drin() ? JSON.stringify(V) : null);
  const neuZuMelden = (t, e) => typeof t === 'number' && (t > gemeldet[0] || t === gemeldet[0] && e !== gemeldet[1]);      // gemeldet: [Zeit des Stands, erledigte Wohneinheiten], zuletzt von diesem Handy. Beim Saisonwechsel ändert sich nur das Zweite

  // Stehen in Firebase noch die Regeln von davor, gibt es dort weder Leitung noch Saison (fehlt). Dann läuft die Karte ohne, und erst das nächste Öffnen fragt wieder danach.
  const fehlt = new Set(), alteRegeln = () => fehlt.size > 0, neues = async (pfad, alles) => { if (fehlt.has(pfad) && !alles) return null; try { const w = await K.lies(pfad); fehlt.delete(pfad); return w; } catch (e) { if (e.message !== 'verboten') throw e; fehlt.add(pfad); return null; } };
  // alles: Mitglieder, Verwalter, Teams, Fortschritt, Sperren und Saison; sonst nur Sperren, Leitungen, das Team in diesem Bezirk und ob noch dieselbe Saison läuft (kleine Anfragen, jede Minute)
  async function holeNeu(alles) {
    const alt = V, vorher = JSON.stringify(V), erstes = !V.m[ichId()]; let N, neueSaison = false;
    if (alles || unbekannt) {
      const [s, l, j, m, v, r, f] = await Promise.all([...['sperre', 'leitung', 'saison/jetzt'].map((p) => neues(p, true)), ...['mitglieder', 'verwaltung', 'rechte', 'fortschritt'].map((p) => K.lies(p))]); N = { m: m || {}, v: v || {}, l: l || {}, r: r || {}, f: f || {}, s: s || {}, j: j || null }; unbekannt = false;
      if (!Object.keys(N.v).length) { await K.gruenden(); N.v = (await K.lies('verwaltung')) || {}; } if (!N.j && N.v[ichId()] && !alteRegeln()) { N = await richteEin(N); neueSaison = !!N.j; }
    } else {
      const [s, l, r, ab] = await Promise.all([neues('sperre'), neues('leitung'), K.lies('rechte/' + BEZIRK), V.j ? K.lies('saison/jetzt/ab') : null]); if (V.j && ab !== V.j.ab) return holeNeu(true);
      const m = { ...V.m }; await Promise.all(Object.keys(r || {}).filter((u) => !(V.r[BEZIRK] || {})[u]).map(async (u) => { const x = await K.lies('mitglieder/' + u); if (x) m[u] = x; }));      // neu im Team: wie heißt sie oder er, Fahrer oder Läufer?
      N = { ...V, m, l: l || {}, r: { ...V.r, [BEZIRK]: r || {} }, s: s || {} };
    }
    if (!drin()) return; V = N; geholt = Date.now(); H.feedback.nachreichen(); H.feedback.hole(alles); if (!alles) for (const u of Object.keys(V.r[BEZIRK] || {})) if (!V.m[u]) werIst(K.kurz(u)); if (V.m[ichId()] && V.m[ichId()].name !== ich().name) K.nenne(V.m[ichId()].name);
    if (JSON.stringify(V) !== vorher) { sichern(); H.wechsel(); if (neueSaison) melde(`Die Saison ${SAISON.lesbar(V.j.n)} ist eingerichtet. Ab jetzt könnt Ihr Einsätze melden.`, ['Ansehen', () => M.saisonBlatt()], 12000); else if (!erstes) neuigkeit(alt); } if (alles) { M.hole(); dabei(); }
  }
  // Das erste Mal mit Saison: Die Karte eines Verwalters legt sie an und trägt die Leitungen um, die bisher bei den Rechten standen. Jetzt gibt es je Bezirk genau eine, bei mehreren die Person, die am längsten dabei ist.
  async function richteEin(N) {
    const t = { 'saison/jetzt': { ...SAISON.erste(Date.now()), t: K.JETZT, von: ichId() } }; for (const [b] of TEAMS) { const l = Object.keys(N.r[b] || {}).filter((u) => N.r[b][u] === 'leitung' && N.m[u]).sort((x, y) => N.m[x].seit - N.m[y].seit); if (l.length && !N.l[b]) t['leitung/' + b] = l[0]; for (const u of l) t[`rechte/${b}/${u}`] = 'bearbeiten'; }
    try { await K.aendere(t); const [l, j, r] = await Promise.all(['leitung', 'saison/jetzt', 'rechte'].map((p) => K.lies(p))); return { ...N, l: l || {}, j, r: r || {} }; } catch (e) { return N; }
  }
  // Wer noch auf eine Freigabe wartet (so war es früher), ist jetzt einfach dabei
  async function dabei() { if (alteRegeln() || !V.j) return; for (const [b, n] of TEAMS) if (recht(b) === 'anfrage' && !gesperrt(b) && await gib(b, ichId(), 'bearbeiten')) melde(`Mitmachen geht jetzt ohne Freigabe: Du bist in ${n} dabei.`, null, 10000); }
  // Was haben andere seit dem letzten Mal geändert? Höchstens eine Meldung, das Wichtigste zuerst
  function neuigkeit(alt) {
    const sag = (text, b) => melde(text, b ? ['Mehr', () => teamBlatt(b)] : null, 10000), war = !!alt.s[BEZIRK]; if (alt.j && V.j && alt.j.n !== V.j.n) { sag(V.j.war ? `Saison ${SAISON.lesbar(V.j.n)} hat begonnen. Alle Karten sind wieder leer.` : `Es läuft wieder die Saison ${SAISON.lesbar(V.j.n)}.`); return; } if (!!gesperrt(BEZIRK) !== war) { if (war) sag(`${bezirk(BEZIRK)} ist wieder frei.${darf(BEZIRK) ? ' Du kannst weitermachen.' : ''}`); else sag(sperrText(BEZIRK), BEZIRK); return; }
    for (const [b, n] of TEAMS) {
      const x = rechtIn(alt, b, ichId()), y = recht(b), l = leiter(b); if (x === y) continue;
      const text = y === 'leitung' ? `Du leitest jetzt ${n}.` : x === 'leitung' ? (l ? `${nameVon(l)} leitet jetzt ${n}.` : `Du leitest ${n} nicht mehr.`) : y === 'bearbeiten' ? `Du bist jetzt im Team von ${n}.` : x === 'bearbeiten' ? `Du bist nicht mehr im Team von ${n}.` : ''; if (text) { sag(text, b); return; }
    }
    for (const [b, n] of TEAMS) if (leitet(b) && rechtIn(alt, b, ichId()) === 'leitung') {      // im eigenen Team: Wer ist dazugekommen, wer gegangen?
      const x = mitIn(alt, b, 'bearbeiten'), y = mit(b, 'bearbeiten'), neu = y.filter((u) => !x.includes(u)), weg = x.filter((u) => !y.includes(u) && u !== leiter(b)), wer = (l) => und(l.map((u) => (V.m[u] || alt.m[u]).name));
      if (neu.length) { sag(`${wer(neu)} ${neu.length > 1 ? 'machen' : 'macht'} jetzt in ${n} mit.`, b); return; } if (weg.length) { sag(`${wer(weg)} ${weg.length > 1 ? 'sind' : 'ist'} in ${n} nicht mehr dabei.`, b); return; }
    }
  }
  // Nicht mehr Mitglied: vom Verwalter entfernt oder auf einem anderen Handy gelöscht. Der Grund steht dann auf dem Anmeldebildschirm (torwort)
  async function ausgeschlossen() { const uid = ichId(); if (!drin() || await K.lies('mitglieder/' + uid)) return; const weg = await K.lies('gesperrt/' + uid).catch(() => null); K.abmelden(); if (H.offen() === 'team') zu(); H.torwort(weg ? 'Der Verwalter hat Dein Konto entfernt.' : 'Dieses Konto gibt es nicht mehr.'); }
  function hole(alles) {
    if (!drin()) return Promise.resolve(); if (holt) { if (!alles) return holt; naechstes = naechstes || holt.then(() => { naechstes = null; return hole(true); }); return naechstes; } clearTimeout(wecker);      // wer alles braucht, wartet das laufende Holen ab und holt dann neu
    holt = holeNeu(alles).catch((e) => (e.message === 'verboten' ? ausgeschlossen() : e.message === 'abgemeldet' ? H.wechsel() : null)).catch(() => {}).finally(() => { holt = null; plane(); }); return holt;
  }
  function plane() { clearTimeout(wecker); if (drin() && ich().r && document.visibilityState === 'visible') wecker = setTimeout(() => hole(), TAKT); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (drin()) hole(Date.now() - geholt > 3600000); else if (ich() && ich().stufe === 'mail') pruefeMail(true); } else clearTimeout(wecker); });
  let warDrin = drin(); K.beiWechsel(() => { const war = warDrin; warDrin = drin(); if (!warDrin) { V = LEER(); geholt = 0; clearTimeout(wecker); sichern(); M.raeume(); if (war && H.offen() === 'team') zu(); } H.wechsel(); });

  // ---------------------------------------------------------------- Formulare
  const FEHLER = {
    netz: 'Das braucht gerade Internet. Bitte gleich noch einmal versuchen.', abgemeldet: 'Bitte noch einmal anmelden.', verboten: 'Das hat die Datenbank abgelehnt. Bitte die Karte neu laden und noch einmal versuchen.', warten: 'Bitte einen Moment warten und dann noch einmal versuchen.', gesperrt: 'Dieses Konto hat der Verwalter entfernt.',
    kennwort: 'Das Vereinskennwort stimmt nicht. Es steht in der Vereinsgruppe.', name: 'Diesen Vornamen hat schon jemand. Bitte ergänzen, zum Beispiel „Jonas K“.', EMAIL_EXISTS: 'Zu dieser Mailadresse gibt es schon ein Konto. Bitte unten auf „Schon ein Konto?“ tippen.', INVALID_EMAIL: 'Die Mailadresse stimmt so nicht.', WEAK_PASSWORD: 'Das Passwort ist zu kurz.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Dieses Passwort ist zu einfach.',
    INVALID_LOGIN_CREDENTIALS: 'Mailadresse oder Passwort stimmt nicht.', EMAIL_NOT_FOUND: 'Mailadresse oder Passwort stimmt nicht.', INVALID_PASSWORD: 'Mailadresse oder Passwort stimmt nicht.', USER_DISABLED: 'Dieses Konto ist gesperrt.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Zu viele Versuche. Bitte ein paar Minuten warten.', QUOTA_EXCEEDED: 'Heute sind schon zu viele Mails verschickt worden. Bitte morgen noch einmal versuchen.',
  };
  const ALT = 'In Firebase stehen noch die alten Regeln. Ein Verwalter muss dort zuerst die neuen einfügen, danach bitte die Karte neu laden.', grund = (e) => (e.message === 'verboten' && alteRegeln() ? ALT : FEHLER[e.message]) || e.text || `Das hat nicht geklappt (${e.message}).`, falsch = (text, feld) => { throw Object.assign(new Error('Eingabe'), { text, feld }); };
  const feld = (kopf, name, hinweis, eig, gross = 'off') => { const e = el('input', { id: 'f-' + name, name, type: 'text', autocomplete: 'off', ...eig }); e.setAttribute('autocapitalize', gross); e.setAttribute('autocorrect', 'off'); e.setAttribute('spellcheck', 'false'); return { e, alles: [el('label', { className: 'feldname', htmlFor: 'f-' + name }, kopf), e, hinweis ? satz(hinweis, 'unter') : null] }; };
  // Echtes Formular: Eingabetaste und Passwortspeicher des Handys funktionieren. tun() läuft beim Absenden; Fehler stehen über der Taste
  function formular(felder, knopf, tun, danach, klasse = 'blau', fehler = '') {
    const f = el('p', { className: 'fehler', role: 'alert', hidden: !fehler }, fehler), b = el('button', { type: 'submit', className: klasse }, knopf);
    return el('form', { noValidate: true, onsubmit: async (ev) => { ev.preventDefault(); if (b.disabled) return; for (const x of felder) if (x.verdecke) x.verdecke(); f.hidden = true; b.disabled = true; b.textContent = 'Einen Moment …'; try { await tun(); } catch (e) { f.textContent = grund(e); f.hidden = false; f.scrollIntoView({ block: 'nearest' }); if (e.feld) e.feld.focus(); } finally { b.disabled = false; b.textContent = knopf; } } }, felder.map((x) => x.alles || x), f, b, danach || []);
  }
  const NAME = (wert) => feld('Vorname', 'vorname', 'So sehen Dich die anderen.', { autocomplete: 'given-name', maxLength: 24, value: wert || '', enterKeyHint: 'next' }, 'words'), KENNWORT = (wert) => feld('Vereinskennwort', 'vereinskennwort', 'Steht in der Vereinsgruppe. Nur beim ersten Mal nötig.', { maxLength: 40, value: wert || '', enterKeyHint: 'go' });
  const MAIL = (wert, hinweis, art) => feld('Mailadresse', 'mail', hinweis, { type: 'email', inputMode: 'email', autocomplete: art, maxLength: 100, value: wert || '', enterKeyHint: 'next' });
  // Zum Anzeigen kommt ein zweites, offenes Feld an dieselbe Stelle: Ein Feld, in das das iPhone ein gespeichertes Passwort eingesetzt hat, hält Safari
  // verdeckt, auch wenn man nur seine Art umstellt. Beim Absenden steht wieder das ursprüngliche da, damit das Handy das Passwort speichern kann.
  function PASSWORT(wert, hinweis, art) {
    const eig = { autocomplete: art, maxLength: 100, enterKeyHint: art === 'new-password' ? 'next' : 'go' }, f = feld('Passwort', 'passwort', hinweis, { type: 'password', value: wert || '', ...eig }), zu = f.e, auf = feld('Passwort', 'passwort', '', { ...eig, autocomplete: 'off' }).e;
    const z = el('button', { type: 'button', className: 'zeigen', 'aria-pressed': 'false', onclick: () => stelle(f.e === zu) }, 'Anzeigen');
    function stelle(an) { const alt = f.e, neu = an ? auf : zu, dran = document.activeElement === alt; if (alt === neu) return; neu.value = alt.value; f.e = neu; alt.replaceWith(neu); if (dran) { neu.focus(); neu.setSelectionRange(neu.value.length, neu.value.length); } z.textContent = an ? 'Verbergen' : 'Anzeigen'; z.setAttribute('aria-pressed', String(an)); }
    f.verdecke = () => stelle(false); f.alles[1] = el('div', { className: 'mitTaste' }, zu, z); return f;
  }
  const liesName = (f) => K.nameAus(f.e.value) || falsch('Bitte einen Vornamen eintragen, nur Buchstaben und höchstens 20 Zeichen.', f.e), liesMail = (f) => { const m = f.e.value.trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m) ? m : falsch('Die Mailadresse stimmt so nicht.', f.e); }, liesKennwort = (f) => (K.kennwortKern(f.e.value).length >= 6 ? f.e.value : falsch('Bitte das Vereinskennwort eintragen. Es steht in der Vereinsgruppe.', f.e));

  // ---------------------------------------------------------------- Konto anlegen und anmelden
  let entwurf = {}, mailUhr = null;                                      // Eingaben, solange die Karte offen ist; das Passwort wird nie abgelegt
  const DATEN = (zurueck = () => anlegenBlatt()) => el('p', { className: 'unter mitte' }, 'Was mit Deinen Daten passiert: ', el('button', { type: 'button', className: 'imText', onclick: () => datenschutzBlatt(zurueck) }, 'Datenschutz'));
  // Der einzige Bildschirm ohne Anmeldung. erstes: beim Öffnen der Karte, da geht es gleich bei dem weiter, was noch fehlt
  function tor(wort, erstes) {
    const i = ich(); if (i && erstes) { weiter(); pruefeMail(true); return; }
    blatt(i ? 'Fast geschafft' : 'Willkommen', [wort ? satz(wort, 'hinweis') : null, el('img', { src: 'bild/zeichen-192.png', alt: '', className: 'torbild' }),
      satz(i ? (i.r ? 'Dein Konto ist noch nicht ganz fertig.' : 'Bitte noch einmal anmelden. Dein Stand ist im Team sicher.') : 'Die Karte ist für alle da, die im Verein mit verteilen. Zum Ansehen und Abhaken brauchst Du ein Konto.'),
      i ? [taste('blau', i.r ? 'Weiter' : 'Anmelden', weiter), flach('Mit einem anderen Konto', () => { K.abmelden(); tor(); })] : [taste('blau', 'Konto anlegen', () => anlegenBlatt()), taste('rand', 'Anmelden', () => anmeldenBlatt()), satz('Beim ersten Mal ein Konto anlegen. Das Vereinskennwort dafür steht in der Vereinsgruppe. Danach bleibst Du auf diesem Handy angemeldet, auch ohne Netz.', 'leise absatz'), H.eigenes() ? leise('Was Du auf diesem Handy schon abgehakt hast, geht nicht verloren. Sobald Du in Deinem Team mitmachst, kannst Du es dorthin mitnehmen.') : null],
      DATEN(() => tor())], { hoch: true, art: 'konto', boden: true, still: true });
  }
  function anlegenBlatt(neu) {
    if (ich() && !drin()) { weiter(); return; } Object.assign(entwurf, neu); waehle(null); const n = NAME(entwurf.name), m = MAIL(entwurf.mail, 'Zum Bestätigen und falls Du das Passwort vergisst. Die anderen sehen sie nicht.', 'email'), p = PASSWORT(entwurf.passwort, 'Mindestens 8 Zeichen. Das Handy merkt es sich für Dich.', 'new-password'), k = KENNWORT(entwurf.kennwort);
    const merken = () => { entwurf = { name: n.e.value, mail: m.e.value, passwort: p.e.value, kennwort: k.e.value }; }; for (const f of [n, m, p, k]) f.alles[1].addEventListener('input', merken);
    blatt('Konto anlegen', [satz('Einmal anlegen, dann bleibst Du auf diesem Handy angemeldet.'), formular([n, m, p, k], 'Konto anlegen', async () => {
      const name = liesName(n), mail = liesMail(m); if (p.e.value.length < 8) falsch('Bitte ein Passwort mit mindestens 8 Zeichen wählen.', p.e); const kennwort = liesKennwort(k); entwurf = { name, mail, passwort: p.e.value, kennwort };
      await K.anlegen(mail, p.e.value); entwurf.passwort = ''; await tritt(name, kennwort).catch((e) => eintrittBlatt(e));
    }, [flach('Schon ein Konto?', () => { merken(); anmeldenBlatt(); }), DATEN()])], { hoch: true, art: 'konto' });
  }
  async function tritt(name, kennwort) { await K.eintreten(name, kennwort); if (await pruefeMail(true)) return; await K.schickeMail().catch((e) => { entwurf.mailfehler = grund(e); }); mailBlatt(); }
  // Das Konto gibt es schon, aber Vereinskennwort oder Vorname haben noch nicht gepasst
  function eintrittBlatt(e) {
    waehle(null); const n = NAME(entwurf.name || (ich() || {}).name), k = KENNWORT(entwurf.kennwort), text = e ? (e.message === 'name' ? `„${entwurf.name}“ gibt es schon. Bitte ergänzen, zum Beispiel „${entwurf.name} K“.` : grund(e)) : '';
    blatt('Fast geschafft', [satz('Jetzt fehlen noch Dein Vorname und das Vereinskennwort.'), formular([n, k], 'Weiter', async () => { entwurf.name = liesName(n); entwurf.kennwort = k.e.value; try { await tritt(entwurf.name, liesKennwort(k)); } catch (x) { if (x.message === 'gesperrt') K.abmelden(); if (x.message === 'name') falsch(`„${entwurf.name}“ gibt es schon. Bitte ergänzen, zum Beispiel „${entwurf.name} K“.`, n.e); throw x; } }, [flach('Abmelden', () => { K.abmelden(); zu(); })], 'blau', text)], { hoch: true, art: 'konto' });
    if (e && (e.message === 'name' || e.message === 'kennwort')) (e.message === 'name' ? n : k).e.focus();
  }
  function mailBlatt() {
    waehle(null); const adresse = el('b', {}, entwurf.mail || 'Deine Adresse'), lage = el('p', { className: 'fehler', role: 'alert', hidden: !entwurf.mailfehler }, entwurf.mailfehler || ''); entwurf.mailfehler = ''; if (!entwurf.mail) K.meineMail().then((m) => { entwurf.mail = adresse.textContent = m; }).catch(() => {});
    blatt('Mail bestätigen', [el('p', {}, 'Wir haben eine Mail an ', adresse, ' geschickt. Bitte den Link darin antippen und dann hierher zurückkommen.'), lage,
      taste('blau', 'Ich habe bestätigt', async (ev) => { const b = ev.target; b.disabled = true; lage.hidden = true; try { if (!(await pruefeMail())) { lage.textContent = 'Die Bestätigung ist noch nicht da. Bitte den Link in der Mail antippen.'; lage.hidden = false; } } catch (e) { lage.textContent = grund(e); lage.hidden = false; } b.disabled = false; }),
      satz('Keine Mail da? Sie kommt manchmal erst nach ein paar Minuten und landet gern im Spam-Ordner. Der Absender endet auf „firebaseapp.com“.', 'leise absatz'),
      taste('rand', 'Mail noch einmal schicken', async (ev) => { const b = ev.target; b.disabled = true; try { await K.schickeMail(); melde('Die Mail ist noch einmal unterwegs.'); } catch (e) { melde(grund(e), null, 9000); } b.disabled = false; }),
      flach('Andere Mailadresse', async () => { try { await K.verwerfen(); entwurf.mail = ''; anlegenBlatt(); } catch (e) { melde(grund(e)); } })], { hoch: true, art: 'mail' });
    clearInterval(mailUhr); mailUhr = setInterval(() => { if (H.offen() !== 'mail') clearInterval(mailUhr); else if (document.visibilityState === 'visible') pruefeMail(true); }, 4000);
  }
  let prueft = null;
  // Link in der Mail schon angetippt? Dann geht es von selbst weiter. leiseSein: im Hintergrund, ohne Fehlermeldung
  function pruefeMail(leiseSein) {
    if (!ich() || ich().stufe !== 'mail') return Promise.resolve(drin());
    prueft = prueft || (async () => {
      try { if (!(await K.bestaetigt())) return false; } catch (e) { if (e.message === 'name') { entwurf.name = ich().name; eintrittBlatt(e); return true; } if (e.message === 'gesperrt') { K.abmelden(); zu(); melde(FEHLER.gesperrt, null, 12000); return true; } throw e; }
      entwurf = {}; await willkommen(); return true;
    })().finally(() => { prueft = null; }); return leiseSein ? prueft.catch(() => false) : prueft;
  }
  const weiter = () => { if (!ich()) anlegenBlatt(); else if (!ich().r) anmeldenBlatt('Bitte noch einmal anmelden. Dein Stand ist im Team sicher.'); else if (ich().stufe === 'mail') mailBlatt(); else eintrittBlatt(); };
  function anmeldenBlatt(hinweis) {
    waehle(null); const m = MAIL(entwurf.mail, '', 'username'), p = PASSWORT('', '', 'current-password'); m.e.addEventListener('input', () => { entwurf.mail = m.e.value; });
    blatt('Anmelden', [typeof hinweis === 'string' ? satz(hinweis) : null, formular([m, p], 'Anmelden', async () => { const mail = liesMail(m); if (!p.e.value) falsch('Bitte das Passwort eintragen.', p.e); await K.anmelden(mail, p.e.value); entwurf = { mail }; if (drin()) await willkommen(); else eintrittBlatt(); },
      [paar(flach('Passwort vergessen?', vergessenBlatt), flach('Noch kein Konto?', () => { if (ich()) K.abmelden(); anlegenBlatt(); }))])], { hoch: true, art: 'konto' });
  }
  function vergessenBlatt() {
    const m = MAIL(entwurf.mail, '', 'username'); blatt('Passwort vergessen', [satz('Wir schicken Dir eine Mail. Darin kannst Du ein neues Passwort setzen.'), formular([m], 'Mail schicken', async () => { const mail = liesMail(m); await K.vergessen(mail).catch((e) => { if (e.message !== 'EMAIL_NOT_FOUND') throw e; }); entwurf.mail = mail; blatt('Passwort vergessen', [satz('Wenn es zu dieser Adresse ein Konto gibt, ist jetzt eine Mail unterwegs. Bitte auch im Spam-Ordner nachsehen.'), satz('Neues Passwort gesetzt? Dann hier damit anmelden:'), taste('blau', 'Anmelden', () => anmeldenBlatt())], { hoch: true, art: 'konto' }); }, [flach('Zurück', () => anmeldenBlatt())])], { hoch: true, art: 'konto' });
  }
  // Frisch angemeldet: Rechte holen, dann zum nächsten sinnvollen Schritt
  async function willkommen() {
    await hole(true); if (!drin()) return; if (H.vorTor()) { H.einlass(); return; } await begruesse();      // vor dem Tor lädt erst jetzt die Karte; danach ruft sie begruesse() auf
  }
  async function begruesse() {
    if (H.imModus()) { melde(`Willkommen, ${ich().name}. Unter „Team“ geht es weiter.`, null, 9000); return; } if (verwalter() && !(await K.lies('intern/kennwort').catch(() => 'da'))) { kennwortBlatt(true); return; }
    teamsBlatt(); melde(TEAMS.some(([b]) => imTeam(b)) ? `Willkommen, ${ich().name}.` : `Willkommen, ${ich().name}. Jetzt unten Dein Team aussuchen.`, null, 9000);
  }

  // ---------------------------------------------------------------- Reiter „Team“
  function reiter(still) { if (!drin() || !ich().r) { weiter(); return; } teamsBlatt(still); if (!still) hole(true); }
  // Fortschritt eines Bezirks {e, g} in Wohneinheiten; der offene Bezirk zählt selbst, die anderen melden ihn,
  // und was aus der vorigen Saison stammt, zählt nicht
  function fort(b) { if (b === BEZIRK && H.geladen()) { const f = H.fortschritt(); return { e: f.wf, g: f.w, ganz: f.ganz }; } const f = V.f[b]; return f && f.g && !(V.j && f.t < V.j.ab) ? { e: f.e, g: f.g, ganz: f.e >= f.g } : null; }
  const leitungText = (b) => (leiter(b) ? 'Leitung: ' + nameVon(leiter(b)) : 'Noch keine Leitung'), balken = (f) => el('div', { className: 'lauf' }, el('i', { style: `width:${f ? GS.prozent(f.e, f.g) : 0}%` })), zahl = (n) => (n ? el('span', { className: 'zahl', 'aria-label': n + ' neu' }, String(n)) : null);
  const einheiten = (b) => (fort(b) || {}).g || H.einheiten(b), groesse = (b) => (einheiten(b) ? `ca. ${GS.zahl(einheiten(b))} Wohneinheiten` : ''), kette = (...l) => l.filter(Boolean).join(' · ');
  // Taste, die erst etwas in der Datenbank tut
  const warteTaste = (klasse, text, tun) => taste(klasse, text, async (e) => { const k = e.currentTarget; k.disabled = true; await tun(); k.disabled = false; });

  // ---------------------------------------------------------------- Gesperrte Bezirke: bleiben überall stehen und lesbar, ändern kann dort niemand etwas. Häkchen und Team ruhen bis zur Freigabe
  const grundVon = (b) => (gesperrt(b) || {}).grund || '', sperrText = (b) => `${bezirk(b)} ist gesperrt${grundVon(b) ? ': ' + grundVon(b) : ''}.`, schloss = () => { const s = el('span', { className: 'schloss' }); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.3a4 4 0 0 1 8 0v3.2"/></svg>'; return s; };
  function sperrKasten(b) { const { t, von } = gesperrt(b); return el('div', { className: 'sperre' }, schloss(), el('p', {}, el('b', {}, 'Gesperrt'), grundVon(b) ? ' · ' + grundVon(b) : '', el('small', {}, `Seit ${new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}${V.m[von] ? ', von ' + nameVon(von) : ''}`))); }
  const setzeSperre = (b, s) => { const l = { ...V.s }; if (s) l[b] = s; else delete l[b]; V = { ...V, s: l }; sichern(); H.wechsel(); };
  function sperrBlatt(b) {
    const g = feld('Grund', 'grund', 'Den sehen alle im Verein. Darf leer bleiben.', { maxLength: 60, placeholder: 'zum Beispiel: erst ab März', enterKeyHint: 'done' }, 'sentences'), wer = [...mit(b, 'leitung'), ...mit(b, 'bearbeiten')].map((u) => (u === ichId() ? 'Du' : nameVon(u)));
    blatt(`${bezirk(b)} sperren?`, [satz('Der Bezirk bleibt in allen Listen und auf der Karte stehen. Mitmachen, leiten und abhaken geht dort nicht mehr, bis ein Verwalter ihn wieder freigibt.'), satz(`${wer.length ? `Im Team: ${und(wer)}. Alle können dann nur noch lesen.` : 'Im Team ist dort noch niemand.'} Häkchen, Einsätze und Team bleiben gespeichert.`),
      formular([g], 'Ja, sperren', async () => {
        const grund = g.e.value.trim(); await K.schreib('sperre/' + b, { t: K.JETZT, von: ichId(), ...(grund ? { grund } : {}) });
        setzeSperre(b, { t: Date.now(), von: ichId(), ...(grund ? { grund } : {}) }); teamBlatt(b); melde(`${bezirk(b)} ist gesperrt.`);
      }, [flach('Abbrechen', () => teamBlatt(b))])], { art: 'team', hoch: true });
  }
  async function freigeben(b) { try { await K.loesche('sperre/' + b); } catch (e) { melde(grund(e), null, 9000); return; } setzeSperre(b, null); teamBlatt(b); melde(`${bezirk(b)} ist wieder frei.`); }
  // Team-Seite eines gesperrten Bezirks
  function gesperrtBlatt(b, still) {
    const wer = [...mit(b, 'leitung'), ...mit(b, 'bearbeiten')], da = KARTEN.includes(b), wann = `geht hier erst wieder, wenn ${verwalter() ? 'Du den Bezirk freigibst' : 'der Verwalter den Bezirk freigibt'}.`;
    blatt(bezirk(b), [sperrKasten(b), b === BEZIRK ? el('p', { id: 'teamlage' }) : null, b === BEZIRK && H.wartet() ? satz('Auf diesem Handy warten noch Änderungen von Dir, die nicht mehr übertragen wurden. Nach der Freigabe kommen sie von selbst dazu. Bitte so lange nicht abmelden.') : null, leise(`Die Karte ${verwalter() ? 'können alle' : 'kannst Du'} weiter ansehen. Mitmachen, leiten und abhaken ${wann}`), verwalter() ? taste('blau', 'Wieder freigeben', () => freigeben(b)) : null, da && b !== BEZIRK ? taste('rand', 'Karte öffnen', () => H.oeffne(b)) : null, M.team(b), da ? H.dinoTaste(b) : null,
      wer.length ? [el('h3', {}, 'Im Team'), leise('Nach der Freigabe geht es mit diesem Team weiter.'), el('ul', { className: 'liste' }, wer.map((u) => person(b, u)))] : null,
      verwalter() ? [el('h3', {}, 'Verwaltung'), leitungTasten(b)] : null, imTeam(b) && recht(b) !== 'leitung' ? flach('Team verlassen', () => verlasse(b)) : null, flach('Alle Teams', () => teamsBlatt())], { art: 'team', hoch: true, still, neu: () => teamBlatt(b, true) }); H.zeichen();
  }

  // ---------------------------------------------------------------- Alle Teams
  function teamsBlatt(still) {
    waehle(null); const meine = TEAMS.filter(([b]) => imTeam(b)), offen = meine.filter(([b]) => darf(b)), ziel = darf(BEZIRK) ? BEZIRK : offen.length === 1 ? offen[0][0] : '', menge = (b) => { const { k } = M.mengen(b); return k ? `${GS.zahl(k)} Kiste${k === 1 ? '' : 'n'}` : ''; };
    const karte = ([b, n]) => {
      const f = fort(b); if (gesperrt(b)) return el('button', { type: 'button', className: 'deins ruht', onclick: () => teamBlatt(b) }, el('b', {}, n), el('small', {}, schloss(), 'Gesperrt' + (grundVon(b) ? ' · ' + grundVon(b) : '')), el('small', {}, 'Dein Platz im Team bleibt.'));
      return el('button', { type: 'button', className: 'deins', onclick: () => teamBlatt(b) }, el('b', {}, n), el('small', {}, leitet(b) ? 'Du leitest dieses Team' : leitungText(b)), balken(f), el('small', {}, kette(f ? `${GS.zahl(f.e)} von ${GS.zahl(f.g)} Wohneinheiten` : 'Noch nichts erledigt', menge(b))));
    };
    const reihe = ([b, n]) => {
      const auf = () => teamBlatt(b); if (gesperrt(b)) return el('li', { className: 'team grau' }, el('button', { type: 'button', onclick: auf }, el('span', {}, el('b', {}, n), el('small', {}, grundVon(b) || 'Nur zum Ansehen'))), el('span', { className: 'klein still' }, schloss(), 'Gesperrt'));
      const f = fort(b), ganz = !!f && f.ganz, frei = !leiter(b) && !ganz, m = menge(b), klein = el('small', {}, frei ? [M.marke('frei'), ' Noch keine Leitung'] : leiter(b) ? leitungText(b) : ''), dran = (x) => { if (klein.hasChildNodes() && klein.textContent) klein.append(' · '); klein.append(x); }; if (ganz) dran(el('span', { className: 'gut' }, '✓ fertig')); else if (f && f.e) dran(`${GS.prozent(f.e, f.g)} %`); if (m) dran(m);
      return el('li', { className: 'team' }, el('button', { type: 'button', onclick: auf }, el('span', {}, el('b', {}, n), klein)), darf(b) ? el('span', { className: 'klein still' }, leitet(b) ? 'Du leitest' : 'Dabei') : ganz ? null : el('button', { type: 'button', className: 'klein', 'aria-label': `In ${n} mitmachen`, onclick: () => mitmachBlatt(b) }, 'Mitmachen'));
    };
    blatt('Teams', [el('p', { className: 'leise angemeldet' }, `Angemeldet als ${ich().name} · `, el('button', { type: 'button', className: 'imText', onclick: () => kontoBlatt() }, 'Konto')), el('p', { id: 'teamlage' }), verwalter() && alteRegeln() ? satz(ALT, 'hinweis') : null,
      meine.length ? [el('h3', {}, meine.length > 1 ? 'Deine Teams' : 'Dein Team'), meine.map(karte)] : satz('Du bist noch in keinem Team. Such Dir unten Deinen Bezirk aus und tippe auf „Mitmachen“.'), ziel ? M.meldeTaste(ziel, 'blau', offen.length > 1 ? `Einsatz melden: ${bezirk(ziel)}` : 'Einsatz melden') : null,
      meine.length && !kannVon(ichId()) && !alteRegeln() ? el('div', { className: 'bitte' }, el('p', {}, el('b', {}, 'Fährst oder läufst Du?'), ' Das hilft, wenn Ihr Eure Einsätze plant.'), rollenWahl((k) => setzeRolle(k)).e) : null, M.karte(),
      verwalter() ? [el('h3', {}, 'Verwaltung'), paar(taste('rand', 'Mitglieder', () => mitgliederBlatt()), taste('rand', 'Einladen', () => kennwortBlatt())), taste('rand', ['Feedback', zahl(H.feedback.zahl())], () => H.feedback.fach())] : null,
      el('h3', {}, 'Alle Teams'), leise('Antippen zeigt Team, Fortschritt und Mengen.'), el('ul', { className: 'liste' }, ZEIGE.map(reihe))], { art: 'team', hoch: true, still, neu: () => teamsBlatt(true) }); H.zeichen();
  }

  // ---------------------------------------------------------------- Mitmachen und leiten: Beides nimmt sich jeder selbst. Nur ein Verwalter kann eine Leitung wieder abnehmen oder übertragen.
  const ROLLEN = [['fahrer', 'Fahrer'], ['laeufer', 'Läufer'], ['beides', 'Beides']], kannVon = (u) => (V.m[u] || {}).kann || '', rolleVon = (u) => ({ fahrer: 'Fahrer', laeufer: 'Läufer', beides: 'Fahrer und Läufer' })[kannVon(u)] || '';
  // Ändert Teams, Leitungen und Rollen in einem Zug, t = {Pfad: Wert}, und zeigt es gleich. Scheitert es, bleibt alles, wie es war -> false. sonst(): bessere Erklärung, wenn die Datenbank ablehnt
  async function stelle(t, b, sonst) {
    try { await K.aendere(t); } catch (e) { const text = grund(e); if (e.message === 'verboten') await hole(true); melde(e.message === 'verboten' && (b && gesperrt(b) ? sperrText(b) : sonst && sonst()) || text, null, 9000); return false; }
    const N = JSON.parse(JSON.stringify(V)), setze = (o, k, w) => { if (w) o[k] = w; else delete o[k]; }; for (const p in t) { const [was, x, y] = p.split('/'); if (was === 'leitung') setze(N.l, x, t[p]); else if (was === 'rechte') setze(N.r[x] = N.r[x] || {}, y, t[p]); else if (was === 'mitglieder' && N.m[x]) setze(N.m[x], y, t[p]); }
    V = N; sichern(); H.wechsel(); plane(); return true;
  }
  const gib = (b, uid, r) => stelle({ [`rechte/${b}/${uid}`]: r }, b), karteAuf = (b) => (b === BEZIRK ? null : ['Karte öffnen', () => H.oeffne(b)]), rolleNeu = (k) => (k && k !== kannVon(ichId()) ? { [`mitglieder/${ichId()}/kann`]: k } : {});
  const setzeRolle = async (k) => { if (await stelle(rolleNeu(k))) melde(`Gespeichert: ${rolleVon(ichId())}.`); H.frischen(); };
  // Auswahl Fahrer oder Läufer; wert() ist '', solange nichts angetippt ist
  function rollenWahl(geht) { let k = kannVon(ichId()); const e = el('div', {}), zeig = () => e.replaceChildren(M.wahl('Fahrer oder Läufer', ROLLEN, k, (neu) => { k = neu; zeig(); geht(neu); })); zeig(); return { e, wert: () => k }; }
  // Beim Mitmachen ist wählbar, ob man nur hilft oder die Leitung übernimmt, solange die noch frei ist
  function mitmachBlatt(b) {
    if (!drin()) { reiter(); return; } if (imTeam(b) || gesperrt(b)) { teamBlatt(b); return; } waehle(null); const fehler = el('p', { className: 'fehler', role: 'alert', hidden: true }, 'Bitte antippen, ob Du fährst oder läufst.'), rolle = rollenWahl(() => { fehler.hidden = true; }), mitRolle = (tun) => async () => { if (rolle.wert()) await tun(rolle.wert()); else { fehler.hidden = false; fehler.scrollIntoView({ block: 'nearest' }); } };
    const helfen = mitRolle(async (k) => { const ok = await stelle({ [`rechte/${b}/${ichId()}`]: 'bearbeiten', ...rolleNeu(k) }, b); if (ok || gesperrt(b)) teamBlatt(b, !ok); if (ok) melde(`Du bist in ${bezirk(b)} dabei.`, karteAuf(b), 9000); });
    blatt('Mitmachen', [leise(kette(bezirk(b), groesse(b), leiter(b) ? leitungText(b) : '')), el('div', { className: 'feldname' }, 'Als was bist Du dabei?'), rolle.e, satz('Meist ist ein Fahrer mit zwei Läufern unterwegs.', 'unter'), fehler,
      !leiter(b) && V.j ? [satz('Hier fehlt noch jemand für die Leitung. Helfen kannst Du auch so.', 'absatz'), taste('blau', 'Leitung übernehmen', mitRolle((k) => nehmenBlatt(b, k))), warteTaste('rand', 'Nur mitmachen', helfen)] : warteTaste('blau abstand', 'Mitmachen', helfen), flach('Abbrechen', () => teamBlatt(b))], { art: 'team', hoch: true });
  }
  // Was die Leitung bedeutet, steht vor der Zusage da. Wer zuerst kommt, leitet
  function nehmenBlatt(b, k) {
    waehle(null); const schneller = () => (leiter(b) && leiter(b) !== ichId() ? `${nameVon(leiter(b))} war schneller und leitet ${bezirk(b)} jetzt.` : '');
    blatt('Leitung übernehmen?', [leise(kette(bezirk(b), groesse(b))), satz('Damit bist Du für diesen Bezirk verantwortlich:'), M.folgen(M.punkt('', '✓', 'Du suchst Helfer und planst die Termine.'), M.punkt('', '✓', 'Ihr meldet nach jedem Einsatz Kisten, Helfer und Dauer.'), M.punkt('', '✓', 'Du sorgst dafür, dass der Bezirk fertig wird.'), M.punkt('achtung', '!', el('b', {}, 'Abgeben geht nur über einen Verwalter.'), ' Du kannst die Leitung nicht selbst ablegen.')),
      warteTaste('blau', 'Ja, ich übernehme', async () => { const ok = await stelle({ ['leitung/' + b]: ichId(), [`rechte/${b}/${ichId()}`]: 'bearbeiten', ...rolleNeu(k) }, b, schneller); if (ok || gesperrt(b) || schneller()) teamBlatt(b, !ok); if (ok) melde(`Du leitest jetzt ${bezirk(b)}.`, karteAuf(b), 9000); }), flach('Abbrechen', () => teamBlatt(b))], { art: 'team', hoch: true });
  }
  async function verlasse(b) { if (await gib(b, ichId(), null)) melde(`Du bist in ${bezirk(b)} nicht mehr dabei.`, ['Rückgängig', () => gib(b, ichId(), 'bearbeiten')], 9000); H.frischen(); }
  async function nimmRaus(b, u) { const n = nameVon(u); if (await gib(b, u, null)) melde(`${n} ist nicht mehr im Team.`, ['Rückgängig', () => gib(b, u, 'bearbeiten')], 9000); H.frischen(); }
  // Nur für Verwalter: Leitung vergeben, übertragen oder (u leer) entziehen. Wer sie abgibt, bleibt im Team.
  const leitungTasten = (b) => (!V.j ? null : leiter(b) ? paar(taste('rand', 'Leitung übertragen …', () => leitungBlatt(b)), taste('rand', 'Leitung entziehen …', () => entziehBlatt(b))) : taste('rand', 'Leitung vergeben …', () => leitungBlatt(b)));
  async function setzeLeitung(b, u) {
    const alt = leiter(b), vorher = { ['leitung/' + b]: alt || null }, t = { ['leitung/' + b]: u || null }; for (const x of [u, alt]) if (x) { t[`rechte/${b}/${x}`] = 'bearbeiten'; vorher[`rechte/${b}/${x}`] = (V.r[b] || {})[x] || null; }
    const ok = await stelle(t, b); if (!ok) return; teamBlatt(b); melde(u ? `${u === ichId() ? 'Du leitest' : nameVon(u) + ' leitet'} jetzt ${bezirk(b)}.` : `${nameVon(alt)} leitet ${bezirk(b)} nicht mehr. Die Leitung ist wieder frei.`, ['Rückgängig', async () => { await stelle(vorher, b); H.frischen(); }], 12000);
  }
  const leute = (l, tun) => el('ul', { className: 'liste' }, l.map((u) => el('li', {}, el('button', { type: 'button', onclick: () => tun(u) }, el('span', {}, el('b', {}, nameVon(u) + (u === ichId() ? ' (Du)' : '')), el('small', {}, kette(rolleVon(u), rollen(u) || 'noch in keinem Team')))))));
  function leitungBlatt(b) {
    waehle(null); const alt = leiter(b), da = (u) => +imTeamVon(b, u), l = Object.keys(V.m).filter((u) => u !== alt).sort((x, y) => da(y) - da(x) || nachName(x, y));
    blatt(alt ? 'Leitung übertragen' : 'Leitung vergeben', [satz(`Wer soll ${bezirk(b)} leiten?`), alt ? leise(`Jetzt leitet ${nameVon(alt)} und bleibt danach im Team.`) : null, l.length ? leute(l, (u) => setzeLeitung(b, u)) : leise('Es gibt noch kein anderes Mitglied.'), flach('Abbrechen', () => teamBlatt(b))], { art: 'team', hoch: true });
  }
  function entziehBlatt(b) {
    waehle(null); const n = nameVon(leiter(b)); blatt('Leitung entziehen?', [satz(`${bezirk(b)} hat dann keine Leitung mehr. Wer will, kann sie übernehmen.`), satz(`${n} bleibt im Team und kann weiter abhaken und melden.`), warteTaste('blau', 'Ja, entziehen', () => setzeLeitung(b, '')), flach('Abbrechen', () => teamBlatt(b))], { art: 'team', hoch: true });
  }

  // ---------------------------------------------------------------- Seite eines Teams
  // Hinweis samt Taste für alle, die in diesem Bezirk nur lesen
  const mitlesen = (b) => (gesperrt(b) ? [sperrKasten(b)] : [leise('Du liest in diesem Bezirk nur mit. Zum Abhaken einfach mitmachen.'), taste('blau', 'Mitmachen', () => mitmachBlatt(b))]);
  const imTeamVon = (b, u) => /^(leitung|bearbeiten)$/.test(recht(b, u)), person = (b, u, raus) => el('li', { className: 'person' }, el('span', { className: 'mensch' }, el('b', {}, nameVon(u) + (u === ichId() ? ' (Du)' : '')), el('small', {}, kette(recht(b, u) === 'leitung' ? 'Leitung' : '', rolleVon(u)))), raus ? el('button', { type: 'button', className: 'klein', 'aria-label': `${nameVon(u)} aus dem Team nehmen`, onclick: () => nimmRaus(b, u) }, 'Entfernen') : null);
  // „1 Fahrer, 2 Läufer“; leer, solange es niemand angegeben hat
  const besetzung = (l) => { const n = (k) => l.filter((u) => kannVon(u) === k).length, t = [['fahrer', 'Fahrer'], ['laeufer', 'Läufer'], ['beides', 'für beides']].filter(([k]) => n(k)).map(([k, w]) => `${n(k)} ${w}`); return t.length && n('') ? [...t, `${n('')} ohne Angabe`].join(', ') : t.join(', '); };
  function teamBlatt(b, still) {
    if (!drin()) { reiter(); return; } waehle(null); if (gesperrt(b)) { gesperrtBlatt(b, still); return; } const f = fort(b), ganz = !!f && f.ganz, l = leiter(b), dabei = imTeam(b), wer = [...(l ? [l] : []), ...mit(b, 'bearbeiten')], hier = b === BEZIRK, da = KARTEN.includes(b), i = [];
    i.push(leise(`${leitet(b) ? 'Du leitest dieses Team.' : leitungText(b) + '.'} ${!f || !f.e ? 'Noch nichts erledigt.' : ganz ? 'Alles erledigt.' : `${GS.prozent(f.e, f.g)} % erledigt, noch ${GS.zahl(f.g - f.e)} Wohneinheiten offen.`}`)); if (hier) i.push(el('p', { id: 'teamlage' }));
    const fehlt = !l && !ganz && V.j; if (dabei) i.push(M.meldeTaste(b, 'blau'), fehlt ? [leise('Hier fehlt noch jemand für die Leitung.'), taste('rand', 'Leitung übernehmen', () => nehmenBlatt(b))] : null); else i.push(fehlt ? leise('Hier fehlt noch jemand für die Leitung. Helfen kannst Du auch so.') : null, taste(ganz ? 'rand' : 'blau', 'Mitmachen', () => mitmachBlatt(b)), M.meldeTaste(b, 'rand'));
    if (da && !hier) i.push(taste('rand', 'Karte öffnen', () => H.oeffne(b))); i.push(M.team(b)); if (da) i.push(H.dinoTaste(b));
    if (da && (dabei || verwalter()) && !ganz) i.push(taste('rand', ['✓ Ganzen Bezirk als erledigt melden …', el('small', {}, 'für Teams mit der Papierkarte')], () => H.ganzerBezirk(b)));
    if (da && leitet(b)) i.push(taste('rand', '✕ Alle Häkchen zurücksetzen …', () => H.alleHaken(b)));
    if (wer.length || fuehrt(b)) i.push(el('h3', {}, 'Im Team'), wer.length ? [besetzung(wer) ? leise(besetzung(wer)) : null, el('ul', { className: 'liste' }, wer.map((u) => person(b, u, fuehrt(b) && u !== l && u !== ichId())))] : leise('Noch niemand.'), fuehrt(b) ? taste('rand', 'Jemanden dazunehmen …', () => dazuBlatt(b)) : null);
    const mehr = hier && leitet(b) ? [H.eigeneAbschnitte().length ? taste('rand', 'Alle Abschnitte wie am Anfang', H.abschnitteZurueck) : null, H.namenDa() ? taste('rand', 'Namen und Verlauf löschen …', H.namenLoeschen) : null].filter(Boolean) : []; if (mehr.length) i.push(el('h3', {}, 'Mehr'), mehr);
    if (verwalter()) i.push(el('h3', {}, 'Verwaltung'), leitungTasten(b), taste('rand', [schloss(), 'Bezirk sperren …'], () => sperrBlatt(b))); else if (leitet(b)) i.push(satz(`Die Leitung kannst Du nicht selbst abgeben. Das macht ein Verwalter${chefs() ? ': ' + chefs() : ''}.`, 'leise absatz'));
    if (dabei && !leitet(b)) i.push(flach('Team verlassen', () => verlasse(b))); i.push(flach('Alle Teams', () => teamsBlatt())); blatt(bezirk(b), i, { art: 'team', hoch: true, still, neu: () => teamBlatt(b, true) }); H.zeichen();
  }
  const chefs = () => und(Object.keys(V.v).filter((u) => V.m[u]).sort(nachName).map(nameVon));
  function dazuBlatt(b) {
    const l = Object.keys(V.m).filter((u) => !imTeamVon(b, u)).sort(nachName); blatt('Wer kommt dazu?', [leise(l.length ? `Antippen nimmt jemanden ins Team von ${bezirk(b)}. Mitmachen kann jeder auch selbst.` : 'Alle Mitglieder sind schon in diesem Team.'), leute(l, async (u) => { if (await gib(b, u, 'bearbeiten')) { teamBlatt(b); melde(`${u === ichId() ? 'Du bist' : nameVon(u) + ' ist'} jetzt im Team.`, ['Rückgängig', () => gib(b, u, null)], 9000); } }), flach('Zurück', () => teamBlatt(b))], { art: 'team', hoch: true });
  }

  // ---------------------------------------------------------------- Eigenes Konto
  function kontoBlatt() {
    const mail = el('b', {}, '…'); K.meineMail().then((m) => { mail.textContent = m; }).catch(() => { mail.textContent = 'gerade nicht abrufbar'; });
    blatt('Konto', [satz(`Angemeldet als ${ich().name}.`), el('p', { className: 'leise' }, 'Mailadresse: ', mail, '. Die anderen im Verein sehen sie nicht.'), alteRegeln() ? null : [el('div', { className: 'feldname' }, 'Beim Verteilen bin ich'), rollenWahl((k) => setzeRolle(k)).e], taste('rand', 'Vorname ändern', nameBlatt),
      taste('rand', 'Passwort ändern', async (e) => { const b = e.target; b.disabled = true; try { await K.vergessen(await K.meineMail()); melde('Mail ist unterwegs. Darin kannst Du ein neues Passwort setzen.', null, 9000); } catch (x) { melde(grund(x)); } b.disabled = false; }),
      taste('rand', 'Abmelden', abmeldenBlatt), taste('rand', 'Datenschutz', () => datenschutzBlatt(kontoBlatt)), flach('Konto löschen …', loeschBlatt), flach('Zurück', () => teamsBlatt())], { art: 'team', hoch: true });
  }
  function nameBlatt() { const n = NAME(ich().name); blatt('Vorname ändern', [formular([n], 'Speichern', async () => { const name = liesName(n); if (name !== ich().name) { await K.umbenennen(name); await hole(true); } teamsBlatt(); melde(`Du heißt hier jetzt ${name}.`); }, [flach('Abbrechen', kontoBlatt)])], { art: 'konto', hoch: true }); }
  function abmeldenBlatt() { const los = () => { K.abmelden(); zu(); H.torwort('Du bist abgemeldet.'); }; if (!H.ungesichert()) { los(); return; } blatt('Noch nicht alles übertragen', [satz('Deine letzten Änderungen sind noch nicht im Team angekommen. Wenn Du Dich jetzt abmeldest, gehen sie verloren.'), taste('blau', 'Angemeldet bleiben', () => zu()), taste('rand', 'Trotzdem abmelden', los)], { art: 'team' }); }
  function loeschBlatt() {
    if (verwalter()) { blatt('Konto löschen', [satz('Du bist Verwalter. Bitte zuerst jemand anderen zum Verwalter machen (Mitglieder antippen). Er kann Dich dann ablösen, danach lässt sich Dein Konto löschen.'), flach('Zurück', kontoBlatt)], { art: 'team', hoch: true }); return; }
    const fuehre = TEAMS.filter(([b]) => V.l[b] === ichId()).map(([, n]) => n); if (fuehre.length) { blatt('Konto löschen', [satz(`Du leitest noch ${und(fuehre)}. Die Leitung kann Dir nur ein Verwalter abnehmen${chefs() ? ': ' + chefs() : ''}. Danach lässt sich Dein Konto löschen.`), flach('Zurück', kontoBlatt)], { art: 'team', hoch: true }); return; }
    const p = PASSWORT('', 'Zur Sicherheit noch einmal eingeben.', 'current-password'); blatt('Konto löschen?', [satz('Damit verschwinden Dein Vorname, Deine Mailadresse und Deine Teams. Deine Häkchen, Kommentare, gemeldeten Einsätze und Einträge im Verlauf bleiben, aber ohne Deinen Namen.'), formular([p], 'Konto endgültig löschen', async () => { if (!p.e.value) falsch('Bitte das Passwort eintragen.', p.e); await K.loeschen(p.e.value, TEAMS.map(([b]) => b).filter((b) => recht(b))).catch((e) => { if (/^INVALID/.test(e.message)) falsch('Das Passwort stimmt nicht.', p.e); throw e; }); zu(); H.torwort('Dein Konto ist gelöscht.'); }, [flach('Abbrechen', kontoBlatt)], 'rot')], { art: 'konto', hoch: true });
  }

  // ---------------------------------------------------------------- Verwaltung
  const rollen = (u) => [V.v[u] ? 'Verwalter' : null, ...TEAMS.filter(([b]) => imTeamVon(b, u)).map(([b, n]) => (recht(b, u) === 'leitung' ? 'Leitung ' : '') + n)].filter(Boolean).join(', ');
  const EINLADUNG = (k) => `Gelbe Säcke Tübingen: unsere Karte fürs Handy.\n1. Link antippen und Konto anlegen (Vorname, Mailadresse, Passwort).\n2. In der Bestätigungsmail den Link antippen.\n3. Unter „Team“ Deinen Bezirk suchen und auf „Mitmachen“ tippen.\nVereinskennwort: ${k}\n${SEITE}#v=${encodeURIComponent(k)}`;
  // Vereinskennwort ansehen, ändern, Einladung verschicken; erstes: direkt nach der Gründung
  async function kennwortBlatt(erstes) {
    let k = null; blatt(erstes ? 'Du bist der Verwalter' : 'Einladen', [satz('Einen Moment …')], { art: 'team', hoch: true }); if (!erstes) { try { k = await K.lies('intern/kennwort'); } catch (e) { blatt('Einladen', [satz(grund(e)), flach('Zurück', () => teamsBlatt())], { art: 'team', hoch: true }); return; } }
    const f = feld('Vereinskennwort', 'neueskennwort', 'Mindestens 6 Buchstaben oder Ziffern. Groß und klein ist egal.', { maxLength: 40, value: k || K.neuesKennwort() }), setze = async () => { const neu = f.e.value.trim(); if (K.kennwortKern(neu).length < 6) falsch('Bitte mindestens 6 Buchstaben oder Ziffern.', f.e); if (neu !== k) await K.schreib('intern', { kennwort: neu, probe: await K.probe(neu) }); await kennwortBlatt(); melde(neu === k ? 'Das Kennwort bleibt, wie es ist.' : 'Vereinskennwort gespeichert. Jetzt die Einladung verschicken.', null, 9000); };
    if (!k) { blatt(erstes ? 'Du bist der Verwalter' : 'Einladen', [satz('Leg jetzt das Vereinskennwort fest. Nur wer es kennt, kann sich anmelden. Der Vorschlag lässt sich schwer erraten.'), formular([f], 'Speichern', setze)], { art: 'team', hoch: true }); return; }
    blatt('Einladen', [satz('Diese Nachricht gehört in die Vereinsgruppe. Wer den Link antippt, legt sein Konto an, das Kennwort ist dort schon eingetragen.'), taste('blau', 'Einladung verschicken', () => verschicke(EINLADUNG(k), 'Einladung kopiert. Jetzt in die Vereinsgruppe einfügen.')), el('h3', {}, 'Vereinskennwort'), satz(k, 'code'),
      leise('Wer es kennt und seine Mailadresse bestätigt, kann alle Karten sehen und in jedem Team mitmachen. Zu Beginn jeder Saison am besten ändern; wer schon ein Konto hat, merkt davon nichts.'), formular([f], 'Kennwort ändern', setze, [flach('Alle Teams', () => teamsBlatt())], 'rand')], { art: 'team', hoch: true });
  }
  function mitgliederBlatt(still) { waehle(null); const l = Object.keys(V.m).sort(nachName); blatt('Mitglieder', [leise(l.length === 1 ? 'Bisher nur Du.' : `${l.length} Personen haben ein Konto.`), leute(l, personBlatt), flach('Alle Teams', () => teamsBlatt())], { art: 'team', hoch: true, still, neu: () => mitgliederBlatt(true) }); }
  function personBlatt(u) {
    const n = nameVon(u), ohne = TEAMS.filter(([b]) => V.l[b] === u).map(([, x]) => x), seit = new Date((V.m[u] || {}).seit || Date.now()).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), frage = (kopf, text, art, ja, tun) => blatt(kopf, [satz(text), taste(art, ja, async (e) => { const b = e.target; b.disabled = true; try { await tun(); } catch (x) { b.disabled = false; melde(grund(x), null, 9000); } }), flach('Abbrechen', () => personBlatt(u))], { art: 'team', hoch: true });
    const chefen = (an) => async () => { if (an) await K.schreib('verwaltung/' + u, true); else await K.loesche('verwaltung/' + u); await hole(true); personBlatt(u); melde(an ? `${n} ist jetzt auch Verwalter.` : `${n} ist kein Verwalter mehr.`); };
    blatt(n, [leise(`Dabei seit ${seit}${rolleVon(u) ? ' als ' + rolleVon(u) : ''}. ${rollen(u) ? 'Aufgaben: ' + rollen(u) + '.' : 'Noch in keinem Team.'}`), leise('Teams und Leitungen änderst Du beim jeweiligen Bezirk.'), u === ichId() ? leise('Das bist Du. Dich ablösen kann nur ein anderer Verwalter.') : [
      V.v[u] ? taste('rand', 'Nicht mehr Verwalter', () => frage(`${n} ablösen?`, `${n} kann dann keine Leitungen mehr vergeben und das Vereinskennwort nicht mehr sehen.`, 'rand', 'Ja, ablösen', chefen(false))) : taste('rand', 'Zum Verwalter machen', () => frage(`${n} zum Verwalter machen?`, `Verwalter vergeben und entziehen Leitungen, sperren Bezirke, entfernen Konten und sehen das Vereinskennwort. Als Vertretung reicht eine Person.`, 'blau', 'Ja, zum Verwalter machen', chefen(true))),
      taste('rot', 'Aus dem Verein entfernen …', () => frage(`${n} entfernen?`, `${n} kann dann nichts mehr lesen oder ändern. Häkchen, Kommentare, gemeldete Einsätze und Einträge im Verlauf bleiben, aber ohne Namen.${ohne.length ? ` ${und(ohne)} ${ohne.length > 1 ? 'haben' : 'hat'} dann keine Leitung mehr.` : ''}`, 'rot', 'Ja, entfernen', async () => {
        const t = { ['mitglieder/' + u]: null, ['namen/' + n.toLowerCase()]: null, ['zugang/' + u]: null, ['eintritt/' + u]: null, ['gesperrt/' + u]: true }; if (V.v[u]) t['verwaltung/' + u] = null; for (const [b] of TEAMS) { if ((V.r[b] || {})[u]) t[`rechte/${b}/${u}`] = null; if (V.l[b] === u) t['leitung/' + b] = null; } await K.aendere(t); await hole(true);
        blatt(`${n} ist entfernt`, [satz('Die Mailadresse liegt noch beim Anmeldedienst. Löschen kann sie nur, wer das Firebase-Projekt besitzt: in der Firebase-Konsole unter Authentication, bei der Zeile mit dieser Kennung:'), satz(u, 'code kennung'), leise('Das Vereinskennwort kennt die Person weiterhin. Am besten jetzt ändern.'), taste('blau', 'Vereinskennwort ändern', () => kennwortBlatt()), flach('Mitglieder', () => mitgliederBlatt())], { art: 'team', hoch: true });
      }))], flach('Zurück', () => mitgliederBlatt())], { art: 'team', hoch: true });
  }

  // ---------------------------------------------------------------- Datenschutz (Entwurf, vom Vorstand freizugeben)
  const link = (h, t) => el('a', { href: h, target: '_blank', rel: 'noopener noreferrer' }, t), WER = (window.DIENST || {}).verantwortlich;
  const datenschutz = () => [
    el('h3', {}, 'Was gespeichert wird'), el('ul', { className: 'punkte' }, ['Dein Vorname, seit wann Du dabei bist und ob Du fährst oder läufst. Das sehen alle, die ein Konto haben.', 'Deine Mailadresse und Dein Passwort. Beides liegt nur beim Anmeldedienst von Google (Firebase Authentication), auf dem Weg dorthin und in der Ablage verschlüsselt, das Passwort nur als Prüfwert. In der Datenbank der Karte steht die Adresse nicht. Die anderen im Verein sehen sie nicht; einsehen kann sie nur, wer das Firebase-Projekt für den Verein betreut.', 'Deine Teams und ob Du eines leitest. Sperrt ein Verwalter einen Bezirk, sehen alle mit Konto Vorname, Tag und Grund.', 'Dein Feedback zur App mit Vorname, Uhrzeit, Bezirk und Gerätetyp, auf Wunsch mit dem Kartenausschnitt. Lesen können es nur die Verwalter.', 'Häkchen, Abschnitte, Problemstellen und Kommentare, bei Häkchen und Kommentaren mit Uhrzeit und Vorname. Die Karte zeigt sie allen, die ein Konto haben, in jedem Bezirk.', 'Der Verlauf: wer wann welche Häuser als erledigt markiert oder wieder geöffnet und was an Problemstellen und Abschnitten geändert hat. Daraus lässt sich ablesen, wann Du wo verteilt hast. Sehen können das alle, die ein Konto haben.', 'Gemeldete Einsätze: Tag, Kisten, Zahl der Helfer, Dauer, Notiz und wer sie gemeldet hat. Sehen können das alle, die ein Konto haben.'].map((t) => el('li', {}, t))),
    satz('Dein Standort bleibt immer auf Deinem Handy. Keine Zählung, keine Werbung.'),
    el('h3', {}, 'Wofür'), satz('Damit die Teams gemeinsam verteilen können, nur Berechtigte etwas ändern und sich Versehen wieder zurücknehmen lassen. Rechtsgrundlage ist die Organisation der Vereinsarbeit (Art. 6 Abs. 1 Buchst. b und f DSGVO).'),
    el('h3', {}, 'Wo'), el('p', {}, 'Bei Google Firebase im Auftrag des Vereins. Die Datenbank der Karte liegt in Belgien, der Anmeldedienst arbeitet in den USA. Bei jedem Abgleich erhält Google die Internetadresse des Handys (', link('https://firebase.google.com/support/privacy?hl=de', 'Datenschutz bei Firebase'), ').'),
    el('h3', {}, 'Wie lange'), satz('Vorname, Mailadresse und Teams, bis Du Dein Konto löschst: Team, Konto, Konto löschen. Leitest Du einen Bezirk, nimmt Dir vorher ein Verwalter die Leitung ab. Feedback, bis ein Verwalter es löscht.'),
    satz('Beginnt eine neue Saison, verschwinden die Häkchen, der Verlauf und die einzelnen Einsätze der alten. Zwei Wochen lang lässt sich der Wechsel noch zurücknehmen. Danach werden sie gelöscht, sobald ein Verwalter und das Team die Karte wieder öffnen. Übrig bleiben je Bezirk die Summen sowie Tag, Kisten, Helfer und Dauer der Einsätze, ohne Namen und Notizen.'),
    satz('Die Namen an Kommentaren löscht die Leitung nach der Aktion. Entfernt der Verwalter ein Konto, bleibt dessen Kennung als Sperre stehen.'),
    el('h3', {}, 'Deine Rechte'), satz(`Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch und Mitnahme Deiner Daten; außerdem Beschwerde beim Landesbeauftragten für den Datenschutz Baden-Württemberg. ${WER ? 'Verantwortlich: ' + WER : 'Verantwortlich ist unser Verein, Ansprechpartner der Verwalter dieser Karte.'}`)];
  function datenschutzBlatt(zurueck) { blatt('Datenschutz', [datenschutz(), taste('rand', 'Zurück', zurueck)], { art: 'konto', hoch: true }); }

  return {
    drin, darf, leitet, imTeam, verwalter, gesperrt, grundVon, sperrText, leiter, leitungText, nameVon, fort, id: ichId, mitglied: (u) => !!V.m[u], saison: () => V.j, teams: () => ({ leitung: V.l, rechte: V.r }), dazu: (b) => gib(b, ichId(), 'bearbeiten'), werIst, werSind, anfragen, reiter, teamsBlatt, teamBlatt, mitmachBlatt, mitlesen, datenschutzBlatt, hole, tor, begruesse, kurz: () => (drin() ? K.kurz(ichId()) : ''), abgelaufen: () => !!ich() && !ich().r,
    kurzstand: (b) => { const f = fort(b); return gesperrt(b) ? 'Gesperrt' : kette(leitet(b) ? 'Du leitest' : darf(b) ? 'Dabei' : leiter(b) || f && f.ganz ? '' : 'Noch ohne Leitung', f ? (f.ganz ? 'alles erledigt' : `${GS.prozent(f.e, f.g)} % erledigt`) : ''); },
    // Beim Öffnen der Karte: Rechte auffrischen
    start: () => hole(true),
    // Einladung mit dem Vereinskennwort (#v=…)
    einladung: (k) => { if (drin()) { reiter(); melde('Du bist schon angemeldet.'); } else anlegenBlatt({ kennwort: k }); },
    meldeFortschritt: (t, e, g) => { if (!neuZuMelden(t, e)) return; const x = gemeldet = [t, e]; K.schreib('fortschritt/' + BEZIRK, { t, e, g }).catch((f) => { if (f.message !== 'verboten' && gemeldet === x) gemeldet = [0, 0]; }); },
    // Kam der Fortschritt zu einem Stand nie an (Karte gleich nach dem Abhaken weggelegt) oder passt er nicht mehr dazu (Saisonwechsel zurückgenommen), holt das nächste Handy im Team es nach
    fortschrittFehlt: (t, e) => { const f = V.f[BEZIRK] || {}; return !!geholt && neuZuMelden(t, e) && (t > (f.t || 0) || t === f.t && e !== f.e); },
    // Für die Gesamtkarte: Was hat sich in welchem Bezirk wann geändert?
    fortschritte: async () => { const f = (await K.lies('fortschritt')) || {}; if (!drin()) return {}; if (JSON.stringify(f) !== JSON.stringify(V.f)) { V = { ...V, f }; sichern(); if (H.offen() === 'team') H.frischen(); } return f; },
  };
};
