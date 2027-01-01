// Verein: Konto anlegen und anmelden, Teams, Freigaben, Verwaltung. Oberfläche und Rechte zu konto.js.
// Was hier ausgeblendet ist, lehnt auch die Datenbank ab (firebase/regeln.js); die Karte zeigt nur, was ohnehin geht.
// H: Bausteine und Anschlüsse aus app.js
window.VEREIN = function (H) {
  'use strict';
  const K = window.KONTO, { TEAMS, KARTEN, name: bezirk } = window.BEZIRKE, { GS, BEZIRK, SEITE, el, taste, satz, leise, blatt, zu, melde, waehle, merke, verschicke } = H, ORT = 'gelbe-saecke/verein', TAKT = 60000;
  const ZEIGE = [...TEAMS].sort((a, b) => KARTEN.includes(b[0]) - KARTEN.includes(a[0]));      // Bezirke mit Karte zuerst
  const paar = (...l) => el('div', { className: 'paar' }, l), flach = (text, tun) => taste('rand flach', text, tun);

  // ---------------------------------------------------------------- Wer ist im Verein, wer darf was? Auf dem Handy abgelegt, damit es auch ohne Netz stimmt
  // m = Mitglieder {Person: {name, seit}}, v = Verwalter {Person: true}, r = Rechte {Bezirk: {Person: leitung | bearbeiten | lesen | anfrage}}, f = Fortschritt {Bezirk: {t, e, g}},
  // s = gesperrte Bezirke {Bezirk: {t, von, grund}}
  const LEER = () => ({ m: {}, v: {}, r: {}, f: {}, s: {} }); let V = LEER(), holt = null, wecker = null, geholt = 0, unbekannt = false, gemeldet = 0; const gesucht = new Set();
  try { V = { ...V, ...JSON.parse(merke(ORT)) }; } catch (e) { /* kommt beim nächsten Holen */ }
  const ich = K.ich, drin = () => !!(ich() && ich().stufe === 'drin'), ichId = () => (ich() || {}).uid, verwalter = () => drin() && !!V.v[ichId()];
  const recht = (b, uid = ichId()) => (V.r[b] || {})[uid] || '', gesperrt = (b) => V.s[b] || null, imTeam = (b) => drin() && /^(leitung|bearbeiten)$/.test(recht(b)), darf = (b) => imTeam(b) && !gesperrt(b), leitet = (b) => darf(b) && recht(b) === 'leitung', gibtFrei = (b) => leitet(b) || verwalter();
  const nameVon = (uid) => (V.m[uid] || {}).name || 'Unbekannt', nachName = (a, b) => nameVon(a).localeCompare(nameVon(b), 'de'), mit = (b, r) => Object.keys(V.r[b] || {}).filter((u) => V.r[b][u] === r && V.m[u]).sort(nachName), und = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1]);
  // Name zur Kurzkennung an Häkchen und Kommentaren; '' für ehemalige Mitglieder
  function werIst(kurz) { const u = kurz && Object.keys(V.m).find((x) => K.kurz(x) === kurz); if (kurz && !u && !gesucht.has(kurz)) { unbekannt = true; gesucht.add(kurz); } return u ? nameVon(u) : ''; }
  const werSind = (l) => und(l.map(werIst).filter(Boolean));
  // Anfragen, um die ich mich kümmern soll: als Teamleiter die eigenen, als Verwalter die in Teams ohne Leitung
  const offeneAnfragen = () => TEAMS.map(([b]) => b).filter((b) => !gesperrt(b) && (leitet(b) || (verwalter() && !mit(b, 'leitung').length))).flatMap((b) => mit(b, 'anfrage').map((u) => [b, u])), anfragen = () => (drin() ? offeneAnfragen().length + H.feedback.zahl() : 0);
  const sichern = () => merke(ORT, drin() ? JSON.stringify(V) : null);

  // Gesperrte Bezirke. Stehen in Firebase noch Regeln ohne sperre, ist keiner gesperrt (alteRegeln); das fragt dann erst das nächste Öffnen der Karte wieder nach
  let alteRegeln = false; const holeSperren = async (alles) => { if (alteRegeln && !alles) return {}; try { const s = await K.lies('sperre'); alteRegeln = false; return s || {}; } catch (e) { if (e.message !== 'verboten') throw e; alteRegeln = true; return {}; } };
  // alles: Mitglieder, Verwalter, Rechte, Fortschritt und Sperren; sonst nur die Sperren und die Rechte in diesem Bezirk (kleine Anfragen, jede Minute)
  async function holeNeu(alles) {
    const vorher = JSON.stringify(V), recht0 = recht(BEZIRK), zu0 = !!gesperrt(BEZIRK), anfragen0 = new Set(offeneAnfragen().map(String)), erstes = !V.m[ichId()]; let N;
    if (alles || unbekannt) { const [s, m, v, r, f] = await Promise.all([holeSperren(true), ...['mitglieder', 'verwaltung', 'rechte', 'fortschritt'].map(K.lies)]); N = { m: m || {}, v: v || {}, r: r || {}, f: f || {}, s }; unbekannt = false; if (!Object.keys(N.v).length) { await K.gruenden(); N.v = (await K.lies('verwaltung')) || {}; } } else { const [s, r] = await Promise.all([holeSperren(), K.lies('rechte/' + BEZIRK)]); N = { ...V, r: { ...V.r, [BEZIRK]: r || {} }, s }; }
    if (!drin()) return; V = N; geholt = Date.now(); H.feedback.nachreichen(); H.feedback.hole(alles); if (!alles) for (const u of Object.keys(V.r[BEZIRK] || {})) if (!V.m[u]) werIst(K.kurz(u)); if (V.m[ichId()] && V.m[ichId()].name !== ich().name) K.nenne(V.m[ichId()].name);
    if (JSON.stringify(V) === vorher) return; sichern(); H.wechsel(); const r = recht(BEZIRK), neue = offeneAnfragen().filter((a) => !anfragen0.has(String(a)));
    if (!erstes && !!gesperrt(BEZIRK) !== zu0) melde(zu0 ? `${bezirk(BEZIRK)} ist wieder frei.${darf(BEZIRK) ? ' Du kannst weitermachen.' : ''}` : sperrText(BEZIRK), zu0 ? null : ['Mehr', () => teamBlatt(BEZIRK)], 10000);
    else if (!erstes && !gesperrt(BEZIRK) && r !== recht0 && r !== 'anfrage') melde(darf(BEZIRK) ? `Du darfst in ${bezirk(BEZIRK)} jetzt ${r === 'leitung' ? 'als Teamleiter ' : ''}bearbeiten.` : `Du kannst in ${bezirk(BEZIRK)} jetzt nur noch lesen.`, null, 10000);
    else if (neue.length) melde(`${nameVon(neue[0][1])} möchte in ${bezirk(neue[0][0])} mitmachen.`, ['Ansehen', () => teamBlatt(neue[0][0])], 12000);
  }
  // Nicht mehr Mitglied: vom Verwalter entfernt oder auf einem anderen Handy gelöscht. Der Grund steht dann auf dem Anmeldebildschirm (torwort)
  async function ausgeschlossen() { const uid = ichId(); if (!drin() || await K.lies('mitglieder/' + uid)) return; const weg = await K.lies('gesperrt/' + uid).catch(() => null); K.abmelden(); if (H.offen() === 'team') zu(); H.torwort(weg ? 'Der Verwalter hat Dein Konto entfernt.' : 'Dieses Konto gibt es nicht mehr.'); }
  function hole(alles) {
    if (!drin()) return Promise.resolve(); if (holt) return holt; clearTimeout(wecker);
    holt = holeNeu(alles).catch((e) => (e.message === 'verboten' ? ausgeschlossen() : e.message === 'abgemeldet' ? H.wechsel() : null)).catch(() => {}).finally(() => { holt = null; plane(); }); return holt;
  }
  // Wer auf seine Freigabe wartet, fragt öfter nach
  function plane() { clearTimeout(wecker); if (drin() && ich().r && document.visibilityState === 'visible') wecker = setTimeout(() => hole(), recht(BEZIRK) === 'anfrage' && !gesperrt(BEZIRK) ? 15000 : TAKT); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (drin()) hole(Date.now() - geholt > 3600000); else if (ich() && ich().stufe === 'mail') pruefeMail(true); } else clearTimeout(wecker); });
  let warDrin = drin(); K.beiWechsel(() => { const war = warDrin; warDrin = drin(); if (!warDrin) { V = LEER(); geholt = 0; clearTimeout(wecker); sichern(); if (war && H.offen() === 'team') zu(); } H.wechsel(); });

  // ---------------------------------------------------------------- Formulare
  const FEHLER = {
    netz: 'Das braucht gerade Internet. Bitte gleich noch einmal versuchen.', abgemeldet: 'Bitte noch einmal anmelden.', verboten: 'Das hat die Datenbank abgelehnt. Bitte die Karte neu laden und noch einmal versuchen.', warten: 'Bitte einen Moment warten und dann noch einmal versuchen.', gesperrt: 'Dieses Konto hat der Verwalter entfernt.',
    kennwort: 'Das Vereinskennwort stimmt nicht. Es steht in der Vereinsgruppe.', name: 'Diesen Vornamen hat schon jemand. Bitte ergänzen, zum Beispiel „Jonas K“.', EMAIL_EXISTS: 'Zu dieser Mailadresse gibt es schon ein Konto. Bitte unten auf „Schon ein Konto?“ tippen.', INVALID_EMAIL: 'Die Mailadresse stimmt so nicht.', WEAK_PASSWORD: 'Das Passwort ist zu kurz.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Dieses Passwort ist zu einfach.',
    INVALID_LOGIN_CREDENTIALS: 'Mailadresse oder Passwort stimmt nicht.', EMAIL_NOT_FOUND: 'Mailadresse oder Passwort stimmt nicht.', INVALID_PASSWORD: 'Mailadresse oder Passwort stimmt nicht.', USER_DISABLED: 'Dieses Konto ist gesperrt.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Zu viele Versuche. Bitte ein paar Minuten warten.', QUOTA_EXCEEDED: 'Heute sind schon zu viele Mails verschickt worden. Bitte morgen noch einmal versuchen.',
  };
  const grund = (e) => FEHLER[e.message] || e.text || `Das hat nicht geklappt (${e.message}).`, falsch = (text, feld) => { throw Object.assign(new Error('Eingabe'), { text, feld }); };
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
      i ? [taste('blau', i.r ? 'Weiter' : 'Anmelden', weiter), flach('Mit einem anderen Konto', () => { K.abmelden(); tor(); })] : [taste('blau', 'Konto anlegen', () => anlegenBlatt()), taste('rand', 'Anmelden', () => anmeldenBlatt()), satz('Beim ersten Mal ein Konto anlegen. Das Vereinskennwort dafür steht in der Vereinsgruppe. Danach bleibst Du auf diesem Handy angemeldet, auch ohne Netz.', 'leise absatz'), H.eigenes() ? leise('Was Du auf diesem Handy schon abgehakt hast, geht nicht verloren. Sobald Du in Deinem Team freigegeben bist, kannst Du es dorthin mitnehmen.') : null],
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
  // Fortschritt eines Bezirks {e, g} in Wohneinheiten; der offene Bezirk zählt selbst, die anderen melden ihn
  function fort(b) { if (b === BEZIRK && H.geladen()) { const f = H.fortschritt(); return { e: f.wf, g: f.w, ganz: f.ganz }; } const f = V.f[b]; return f && f.g ? { e: f.e, g: f.g, ganz: f.e >= f.g } : null; }
  const leitungText = (b) => { const l = mit(b, 'leitung').map(nameVon); return l.length ? 'Leitung: ' + und(l) : 'Noch keine Leitung'; }, balken = (f) => el('div', { className: 'lauf' }, el('i', { style: `width:${f ? GS.prozent(f.e, f.g) : 0}%` })), zahl = (n) => (n ? el('span', { className: 'zahl', 'aria-label': n === 1 ? '1 Anfrage' : n + ' Anfragen' }, String(n)) : null);

  // ---------------------------------------------------------------- Gesperrte Bezirke: bleiben überall stehen und lesbar, ändern kann dort niemand etwas. Häkchen, Freigaben und Anfragen ruhen bis zur Freigabe
  const grundVon = (b) => (gesperrt(b) || {}).grund || '', sperrText = (b) => `${bezirk(b)} ist gesperrt${grundVon(b) ? ': ' + grundVon(b) : ''}.`, schloss = () => { const s = el('span', { className: 'schloss' }); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.3a4 4 0 0 1 8 0v3.2"/></svg>'; return s; };
  function sperrKasten(b) { const { t, von } = gesperrt(b); return el('div', { className: 'sperre' }, schloss(), el('p', {}, el('b', {}, 'Gesperrt'), grundVon(b) ? ' · ' + grundVon(b) : '', el('small', {}, `Seit ${new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}${V.m[von] ? ', von ' + nameVon(von) : ''}`))); }
  const setzeSperre = (b, s) => { const l = { ...V.s }; if (s) l[b] = s; else delete l[b]; V = { ...V, s: l }; sichern(); H.wechsel(); };
  function sperrBlatt(b) {
    const g = feld('Grund', 'grund', 'Den sehen alle im Verein. Darf leer bleiben.', { maxLength: 60, placeholder: 'zum Beispiel: erst ab März', enterKeyHint: 'done' }, 'sentences'), wer = [...mit(b, 'leitung'), ...mit(b, 'bearbeiten')].map((u) => (u === ichId() ? 'Du' : nameVon(u)));
    blatt(`${bezirk(b)} sperren?`, [satz('Der Bezirk bleibt in allen Listen und auf der Karte stehen. Mitmachen, leiten und abhaken geht dort nicht mehr, bis ein Verwalter ihn wieder freigibt.'), satz(`${wer.length ? `Im Team: ${und(wer)}. Alle können dann nur noch lesen.` : 'Im Team ist dort noch niemand.'} Häkchen und Freigaben bleiben gespeichert.`),
      formular([g], 'Ja, sperren', async () => {
        const grund = g.e.value.trim(); try { await K.schreib('sperre/' + b, { t: K.JETZT, von: ichId(), ...(grund ? { grund } : {}) }); } catch (e) { if (e.message === 'verboten' && alteRegeln) falsch('In Firebase stehen noch die alten Regeln. Bitte dort zuerst die neuen einfügen und dann die Karte neu laden.'); throw e; }
        setzeSperre(b, { t: Date.now(), von: ichId(), ...(grund ? { grund } : {}) }); teamBlatt(b); melde(`${bezirk(b)} ist gesperrt.`);
      }, [flach('Abbrechen', () => teamBlatt(b))])], { art: 'team', hoch: true });
  }
  async function freigeben(b) { try { await K.loesche('sperre/' + b); } catch (e) { melde(grund(e), null, 9000); return; } setzeSperre(b, null); teamBlatt(b); melde(`${bezirk(b)} ist wieder frei.`); }
  // Team-Seite eines gesperrten Bezirks
  function gesperrtBlatt(b, still) {
    const wer = [...mit(b, 'leitung'), ...mit(b, 'bearbeiten')], da = KARTEN.includes(b), r = recht(b), wann = `geht hier erst wieder, wenn ${verwalter() ? 'Du den Bezirk freigibst' : 'der Verwalter den Bezirk freigibt'}.`;
    blatt(bezirk(b), [sperrKasten(b), b === BEZIRK ? el('p', { id: 'teamlage' }) : null, b === BEZIRK && H.wartet() ? satz('Auf diesem Handy warten noch Änderungen von Dir, die nicht mehr übertragen wurden. Nach der Freigabe kommen sie von selbst dazu. Bitte so lange nicht abmelden.') : null, leise(`Die Karte ${verwalter() ? 'können alle' : 'kannst Du'} weiter ansehen. Mitmachen, leiten und abhaken ${wann}`), verwalter() ? taste('blau', 'Wieder freigeben', () => freigeben(b)) : null, da && b !== BEZIRK ? taste('rand', 'Karte öffnen', () => H.oeffne(b)) : null, da ? H.dinoTaste(b) : null,
      wer.length ? [el('h3', {}, 'Im Team'), leise('Nach der Freigabe geht es mit diesem Team weiter.'), el('ul', { className: 'liste' }, wer.map((u) => el('li', { className: 'person' }, el('span', { className: 'mensch' }, el('b', {}, nameVon(u) + (u === ichId() ? ' (Du)' : ''))), el('span', { className: 'klein still' }, recht(b, u) === 'leitung' ? 'Teamleiter' : 'Bearbeiten'))))] : null,
      r === 'anfrage' ? leise('Deine Anfrage bleibt gespeichert.') : null, r && r !== 'leitung' ? flach(r === 'anfrage' ? 'Anfrage zurückziehen' : 'Team verlassen', () => gib(b, ichId(), null)) : null, flach('Alle Teams', () => teamsBlatt())], { art: 'team', hoch: true, still, neu: () => teamBlatt(b, true) }); H.zeichen();
  }
  function teamsBlatt(still) {
    waehle(null); const meine = TEAMS.filter(([b]) => imTeam(b)), wartet = TEAMS.filter(([b]) => recht(b) === 'anfrage' && !gesperrt(b)).map(([, n]) => n), karte = ([b, n]) => { const f = fort(b); if (gesperrt(b)) return el('button', { type: 'button', className: 'deins ruht', onclick: () => teamBlatt(b) }, el('b', {}, n), el('small', {}, schloss(), 'Gesperrt' + (grundVon(b) ? ' · ' + grundVon(b) : '')), el('small', {}, 'Deine Freigabe bleibt gespeichert.')); return el('button', { type: 'button', className: 'deins', onclick: () => teamBlatt(b) }, el('b', {}, n, zahl(leitet(b) ? mit(b, 'anfrage').length : 0)), el('small', {}, leitet(b) ? 'Du leitest dieses Team' : leitungText(b) + ' · Du darfst bearbeiten'), balken(f), el('small', {}, f ? `${GS.zahl(f.e)} von ${GS.zahl(f.g)} Wohneinheiten` : 'Noch nichts erledigt')); };
    const reihe = ([b, n]) => {
      const f = fort(b), da = KARTEN.includes(b), r = recht(b), offen = gibtFrei(b) ? mit(b, 'anfrage').length : 0, auf = () => { if (gibtFrei(b) || imTeam(b) && gesperrt(b) || b === BEZIRK) teamBlatt(b); else H.oeffne(b); };
      if (gesperrt(b)) return el('li', { className: 'team grau' }, el('button', { type: 'button', onclick: auf }, el('span', {}, el('b', {}, n), el('small', {}, grundVon(b) || 'Nur zum Ansehen'))), el('span', { className: 'klein still' }, schloss(), 'Gesperrt'));
      const klein = el('small', {}, leitungText(b)); if (!da) klein.append(' · Karte folgt'); else if (f) klein.append(' · ', f.ganz ? el('span', { className: 'gut' }, '✓ fertig') : `${GS.prozent(f.e, f.g)} %`);
      const rechts = darf(b) ? el('span', { className: 'klein still' }, r === 'leitung' ? 'Du leitest' : 'Dabei') : r === 'anfrage' ? el('span', { className: 'klein still' }, 'Angefragt') : da && !(f && f.ganz) ? el('button', { type: 'button', className: 'klein', 'aria-label': `In ${n} mitmachen`, onclick: () => mitmachen(b) }, 'Mitmachen') : null;
      return el('li', { className: 'team' + (da ? '' : ' grau') }, el('button', { type: 'button', onclick: auf, disabled: !da && !gibtFrei(b) }, el('span', {}, el('b', {}, n, zahl(offen)), klein)), rechts);
    };
    blatt('Teams', [el('p', { className: 'leise angemeldet' }, `Angemeldet als ${ich().name} · `, el('button', { type: 'button', className: 'imText', onclick: () => kontoBlatt() }, 'Konto')), el('p', { id: 'teamlage' }),
      meine.length ? [el('h3', {}, meine.length > 1 ? 'Deine Teams' : 'Dein Team'), meine.map(karte)] : satz(wartet.length ? `Deine Anfrage für ${und(wartet)} ist verschickt. Nach der Freigabe steht Dein Team hier.` : verwalter() ? 'Du bist noch in keinem Team. Tippe unten auf Deinen Bezirk, dort kannst Du die Leitung übernehmen.' : 'Du bist noch in keinem Team. Such Dir unten Deinen Bezirk aus und tippe auf „Mitmachen“.'),
      verwalter() ? [el('h3', {}, 'Verwaltung'), paar(taste('rand', 'Mitglieder', () => mitgliederBlatt()), taste('rand', 'Einladen', () => kennwortBlatt())), taste('rand', ['Feedback', zahl(H.feedback.zahl())], () => H.feedback.fach())] : null,
      el('h3', {}, 'Alle Teams'), leise(verwalter() ? 'Antippen zeigt das Team. Dort ernennst Du die Leitung oder sperrst den Bezirk.' : 'Antippen öffnet die Karte zum Mitlesen.'), el('ul', { className: 'liste' }, ZEIGE.map(reihe))], { art: 'team', hoch: true, still, neu: () => teamsBlatt(true) }); H.zeichen();
  }
  // Recht vergeben und gleich zeigen; ohne Netz oder abgelehnt bleibt alles, wie es war
  async function gib(b, uid, r, still) {
    const war = recht(b, uid); try { if (r) await K.schreib(`rechte/${b}/${uid}`, r); else await K.loesche(`rechte/${b}/${uid}`); } catch (e) { melde(grund(e), null, 9000); if (e.message === 'verboten') hole(true).then(() => { if (gesperrt(b)) melde(sperrText(b), null, 9000); }); return false; }
    const t = { ...V.r[b] }; if (r) t[uid] = r; else delete t[uid]; V = { ...V, r: { ...V.r, [b]: t } }; sichern(); H.wechsel(); if (!still) melde(uid === ichId() ? (!r && war === 'anfrage' ? 'Anfrage zurückgezogen.' : r === 'anfrage' ? `Anfrage verschickt. ${mit(b, 'leitung').length ? und(mit(b, 'leitung').map(nameVon)) : 'Der Verwalter'} gibt Dich frei.` : r ? `Du bist in ${bezirk(b)} dabei.` : `Du bist in ${bezirk(b)} nicht mehr dabei.`) : { leitung: `${nameVon(uid)} leitet jetzt ${bezirk(b)}.`, bearbeiten: `${nameVon(uid)} darf jetzt bearbeiten.`, lesen: `${nameVon(uid)} kann jetzt nur lesen.` }[r]); plane(); return true;
  }
  const mitmachen = (b) => gib(b, ichId(), verwalter() ? 'bearbeiten' : 'anfrage');      // der Verwalter gibt sich selbst frei
  // Hinweis samt Taste für alle, die in diesem Bezirk nur lesen
  function mitlesen(b) {
    if (gesperrt(b)) return [sperrKasten(b)];
    const r = recht(b); if (r === 'anfrage') return [leise('Deine Anfrage ist verschickt. Sobald sie freigegeben ist, kannst Du abhaken.')];
    return [leise(verwalter() ? 'Du liest in diesem Bezirk mit. Als Verwalter kannst Du jederzeit mitmachen.' : r === 'lesen' ? 'Du liest in diesem Bezirk mit. Der Teamleiter hat Dir „Nur lesen“ gegeben.' : 'Du liest in diesem Bezirk mit. Zum Abhaken braucht es die Freigabe des Teamleiters.'), taste('blau', r === 'lesen' && !verwalter() ? 'Noch einmal anfragen' : 'Mitmachen', () => mitmachen(b))];
  }
  function teamBlatt(b, still) {
    if (!drin()) { reiter(); return; } waehle(null); if (gesperrt(b)) { gesperrtBlatt(b, still); return; } const f = fort(b), n = bezirk(b), chef = gibtFrei(b), wer = [...mit(b, 'leitung'), ...[...mit(b, 'bearbeiten'), ...mit(b, 'lesen')].sort(nachName)], bitten = chef ? mit(b, 'anfrage') : [], hier = b === BEZIRK, da = KARTEN.includes(b), i = [];
    i.push(leise([leitet(b) ? 'Du leitest dieses Team.' : leitungText(b) + '.', f ? (f.ganz ? 'Alles erledigt.' : f.e ? `${GS.prozent(f.e, f.g)} % erledigt, noch ${GS.zahl(f.g - f.e)} Wohneinheiten offen.` : 'Noch nichts erledigt.') : da ? '' : 'Die Handy-Karte für diesen Bezirk folgt.'].join(' '))); if (hier) i.push(el('p', { id: 'teamlage' }));
    if (da && !hier) i.push(taste('rand', 'Karte öffnen', () => H.oeffne(b))); if (da) i.push(H.dinoTaste(b));
    if (da && (darf(b) || verwalter()) && !(f && f.ganz)) i.push(taste('rand', ['✓ Ganzen Bezirk als erledigt melden …', el('small', {}, 'für Teams mit der Papierkarte')], () => H.ganzerBezirk(b)));
    if (da && leitet(b)) i.push(taste('rand', '✕ Alle Häkchen zurücksetzen …', () => H.alleHaken(b)));
    if (bitten.length) i.push(el('h3', {}, bitten.length > 1 ? 'Anfragen' : 'Anfrage', zahl(bitten.length)), bitten.map((u) => el('div', { className: 'bitte' }, el('p', {}, el('b', {}, nameVon(u)), ' möchte mitmachen.'), paar(taste('gruen', 'Darf bearbeiten', () => gib(b, u, 'bearbeiten')), taste('rand', 'Nur lesen', () => gib(b, u, 'lesen'))))));
    if (verwalter() && !mit(b, 'leitung').length) i.push(taste('blau', 'Ich leite dieses Team', () => gib(b, ichId(), 'leitung')));
    if (wer.length) i.push(el('h3', {}, 'Im Team'), el('ul', { className: 'liste' }, wer.map((u) => { const r = recht(b, u), fest = !(verwalter() || (leitet(b) && r !== 'leitung')); return el('li', { className: 'person' }, el('span', { className: 'mensch' }, el('b', {}, nameVon(u) + (u === ichId() ? ' (Du)' : ''))), fest ? el('span', { className: 'klein still' }, { leitung: 'Teamleiter', bearbeiten: 'Bearbeiten', lesen: 'Lesen' }[r]) : schalter(b, u)); })));
    if (chef) i.push(taste('rand', 'Jemanden dazunehmen …', () => dazuBlatt(b)), el('p', { className: 'leise absatz' }, 'Lesen dürfen alle im Verein. Abhaken, einkreisen und kommentieren nur, wer hier „Bearbeiten“ hat.'));
    if (!darf(b) && da && !(verwalter() && !mit(b, 'leitung').length)) i.push(...mitlesen(b));
    const mehr = hier && leitet(b) ? [H.eigeneAbschnitte().length ? taste('rand', 'Alle Abschnitte wie am Anfang', H.abschnitteZurueck) : null, H.namenDa() ? taste('rand', 'Namen und Verlauf löschen …', H.namenLoeschen) : null].filter(Boolean) : []; if (mehr.length) i.push(el('h3', {}, 'Mehr'), mehr);
    if (verwalter()) i.push(el('h3', {}, 'Verwaltung'), taste('rand', [schloss(), 'Bezirk sperren …'], () => sperrBlatt(b)));
    if (recht(b) && !leitet(b)) i.push(flach(recht(b) === 'anfrage' ? 'Anfrage zurückziehen' : 'Team verlassen', () => gib(b, ichId(), null))); i.push(flach('Alle Teams', () => teamsBlatt())); blatt(n, i, { art: 'team', hoch: true, still, neu: () => teamBlatt(b, true) }); H.zeichen();
  }
  function schalter(b, u) { const r = recht(b, u), l = [['lesen', 'Lesen'], ['bearbeiten', 'Bearbeiten']]; if (verwalter()) l.push(['leitung', 'Leitung']); return el('div', { className: 'wahl', role: 'radiogroup', 'aria-label': `Was darf ${nameVon(u)}?` }, l.map(([k, t]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(r === k), className: r === k ? 'an' : '', onclick: (e) => { if (r === k) return; e.target.closest('.wahl').classList.add('wartet'); gib(b, u, k).then((ok) => { if (!ok) H.frischen(); }); } }, t))); }
  function dazuBlatt(b) {
    const l = Object.keys(V.m).filter((u) => !/^(leitung|bearbeiten)$/.test(recht(b, u))).sort(nachName); blatt('Wer kommt dazu?', [leise(l.length ? `Antippen gibt „Bearbeiten“ in ${bezirk(b)} frei.` : 'Alle Mitglieder sind schon in diesem Team.'), el('ul', { className: 'liste' }, l.map((u) => el('li', {}, el('button', { type: 'button', onclick: async () => { if (await gib(b, u, 'bearbeiten')) teamBlatt(b, true); } }, el('span', {}, el('b', {}, nameVon(u) + (u === ichId() ? ' (Du)' : '')), el('small', {}, rollen(u) || 'noch in keinem Team')))))), flach('Zurück', () => teamBlatt(b))], { art: 'team', hoch: true });
  }

  // ---------------------------------------------------------------- Eigenes Konto
  function kontoBlatt() {
    const mail = el('b', {}, '…'); K.meineMail().then((m) => { mail.textContent = m; }).catch(() => { mail.textContent = 'gerade nicht abrufbar'; });
    blatt('Konto', [satz(`Angemeldet als ${ich().name}.`), el('p', { className: 'leise' }, 'Mailadresse: ', mail, '. Die anderen im Verein sehen sie nicht.'), taste('rand', 'Vorname ändern', nameBlatt),
      taste('rand', 'Passwort ändern', async (e) => { const b = e.target; b.disabled = true; try { await K.vergessen(await K.meineMail()); melde('Mail ist unterwegs. Darin kannst Du ein neues Passwort setzen.', null, 9000); } catch (x) { melde(grund(x)); } b.disabled = false; }),
      taste('rand', 'Abmelden', abmeldenBlatt), taste('rand', 'Datenschutz', () => datenschutzBlatt(kontoBlatt)), flach('Konto löschen …', loeschBlatt), flach('Zurück', () => teamsBlatt())], { art: 'team', hoch: true });
  }
  function nameBlatt() { const n = NAME(ich().name); blatt('Vorname ändern', [formular([n], 'Speichern', async () => { const name = liesName(n); if (name !== ich().name) { await K.umbenennen(name); await hole(true); } teamsBlatt(); melde(`Du heißt hier jetzt ${name}.`); }, [flach('Abbrechen', kontoBlatt)])], { art: 'konto', hoch: true }); }
  function abmeldenBlatt() { const los = () => { K.abmelden(); zu(); H.torwort('Du bist abgemeldet.'); }; if (!H.ungesichert()) { los(); return; } blatt('Noch nicht alles übertragen', [satz('Deine letzten Änderungen sind noch nicht im Team angekommen. Wenn Du Dich jetzt abmeldest, gehen sie verloren.'), taste('blau', 'Angemeldet bleiben', () => zu()), taste('rand', 'Trotzdem abmelden', los)], { art: 'team' }); }
  function loeschBlatt() {
    if (verwalter()) { blatt('Konto löschen', [satz('Du bist Verwalter. Bitte zuerst jemand anderen zum Verwalter machen (Mitglieder antippen). Er kann Dich dann ablösen, danach lässt sich Dein Konto löschen.'), flach('Zurück', kontoBlatt)], { art: 'team', hoch: true }); return; }
    const p = PASSWORT('', 'Zur Sicherheit noch einmal eingeben.', 'current-password'); blatt('Konto löschen?', [satz('Damit verschwinden Dein Vorname, Deine Mailadresse und Deine Freigaben. Deine Häkchen, Kommentare und Einträge im Verlauf bleiben, aber ohne Deinen Namen.'), formular([p], 'Konto endgültig löschen', async () => { if (!p.e.value) falsch('Bitte das Passwort eintragen.', p.e); await K.loeschen(p.e.value, TEAMS.map(([b]) => b).filter((b) => recht(b))).catch((e) => { if (/^INVALID/.test(e.message)) falsch('Das Passwort stimmt nicht.', p.e); throw e; }); zu(); H.torwort('Dein Konto ist gelöscht.'); }, [flach('Abbrechen', kontoBlatt)], 'rot')], { art: 'konto', hoch: true });
  }

  // ---------------------------------------------------------------- Verwaltung
  const rollen = (u) => [V.v[u] ? 'Verwalter' : null, ...TEAMS.filter(([b]) => /^(leitung|bearbeiten|lesen)$/.test(recht(b, u))).map(([b, n]) => ({ leitung: 'Leitung ', bearbeiten: '', lesen: 'liest ' }[recht(b, u)] + n))].filter(Boolean).join(', ');
  const EINLADUNG = (k) => `Gelbe Säcke Tübingen: unsere Karte fürs Handy.\n1. Link antippen und Konto anlegen (Vorname, Mailadresse, Passwort).\n2. In der Bestätigungsmail den Link antippen.\n3. Unter „Team“ Deinen Bezirk suchen und auf „Mitmachen“ tippen.\nVereinskennwort: ${k}\n${SEITE}#v=${encodeURIComponent(k)}`;
  // Vereinskennwort ansehen, ändern, Einladung verschicken; erstes: direkt nach der Gründung
  async function kennwortBlatt(erstes) {
    let k = null; blatt(erstes ? 'Du bist der Verwalter' : 'Einladen', [satz('Einen Moment …')], { art: 'team', hoch: true }); if (!erstes) { try { k = await K.lies('intern/kennwort'); } catch (e) { blatt('Einladen', [satz(grund(e)), flach('Zurück', () => teamsBlatt())], { art: 'team', hoch: true }); return; } }
    const f = feld('Vereinskennwort', 'neueskennwort', 'Mindestens 6 Buchstaben oder Ziffern. Groß und klein ist egal.', { maxLength: 40, value: k || K.neuesKennwort() }), setze = async () => { const neu = f.e.value.trim(); if (K.kennwortKern(neu).length < 6) falsch('Bitte mindestens 6 Buchstaben oder Ziffern.', f.e); if (neu !== k) await K.schreib('intern', { kennwort: neu, probe: await K.probe(neu) }); await kennwortBlatt(); melde(neu === k ? 'Das Kennwort bleibt, wie es ist.' : 'Vereinskennwort gespeichert. Jetzt die Einladung verschicken.', null, 9000); };
    if (!k) { blatt(erstes ? 'Du bist der Verwalter' : 'Einladen', [satz('Leg jetzt das Vereinskennwort fest. Nur wer es kennt, kann sich anmelden. Der Vorschlag lässt sich schwer erraten.'), formular([f], 'Speichern', setze)], { art: 'team', hoch: true }); return; }
    blatt('Einladen', [satz('Diese Nachricht gehört in die Vereinsgruppe. Wer den Link antippt, legt sein Konto an, das Kennwort ist dort schon eingetragen.'), taste('blau', 'Einladung verschicken', () => verschicke(EINLADUNG(k), 'Einladung kopiert. Jetzt in die Vereinsgruppe einfügen.')), el('h3', {}, 'Vereinskennwort'), satz(k, 'code'),
      leise('Wer es kennt und seine Mailadresse bestätigt, kann alle Karten mitlesen. Zu Beginn jeder Aktion am besten ändern; wer schon ein Konto hat, merkt davon nichts.'), formular([f], 'Kennwort ändern', setze, [flach('Alle Teams', () => teamsBlatt())], 'rand')], { art: 'team', hoch: true });
  }
  function mitgliederBlatt(still) { waehle(null); const l = Object.keys(V.m).sort(nachName); blatt('Mitglieder', [leise(l.length === 1 ? 'Bisher nur Du.' : `${l.length} Personen haben ein Konto.`), el('ul', { className: 'liste' }, l.map((u) => el('li', {}, el('button', { type: 'button', onclick: () => personBlatt(u) }, el('span', {}, el('b', {}, nameVon(u) + (u === ichId() ? ' (Du)' : '')), el('small', {}, rollen(u) || 'noch in keinem Team')))))), flach('Alle Teams', () => teamsBlatt())], { art: 'team', hoch: true, still, neu: () => mitgliederBlatt(true) }); }
  function personBlatt(u) {
    const n = nameVon(u), seit = new Date((V.m[u] || {}).seit || Date.now()).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), frage = (kopf, text, art, ja, tun) => blatt(kopf, [satz(text), taste(art, ja, async (e) => { const b = e.target; b.disabled = true; try { await tun(); } catch (x) { b.disabled = false; melde(grund(x), null, 9000); } }), flach('Abbrechen', () => personBlatt(u))], { art: 'team', hoch: true });
    const chefen = (an) => async () => { if (an) await K.schreib('verwaltung/' + u, true); else await K.loesche('verwaltung/' + u); await hole(true); personBlatt(u); melde(an ? `${n} ist jetzt auch Verwalter.` : `${n} ist kein Verwalter mehr.`); };
    blatt(n, [leise(`Dabei seit ${seit}. ${rollen(u) ? 'Aufgaben: ' + rollen(u) + '.' : 'Noch in keinem Team.'}`), leise('Teams und Freigaben änderst Du beim jeweiligen Bezirk.'), u === ichId() ? leise('Das bist Du. Dich ablösen kann nur ein anderer Verwalter.') : [
      V.v[u] ? taste('rand', 'Nicht mehr Verwalter', () => frage(`${n} ablösen?`, `${n} kann dann keine Teamleiter mehr ernennen und das Vereinskennwort nicht mehr sehen.`, 'rand', 'Ja, ablösen', chefen(false))) : taste('rand', 'Zum Verwalter machen', () => frage(`${n} zum Verwalter machen?`, `Verwalter ernennen Teamleiter, entfernen Konten und sehen das Vereinskennwort. Als Vertretung reicht eine Person.`, 'blau', 'Ja, zum Verwalter machen', chefen(true))),
      taste('rot', 'Aus dem Verein entfernen …', () => frage(`${n} entfernen?`, `${n} kann dann nichts mehr lesen oder ändern. Häkchen, Kommentare und Einträge im Verlauf bleiben, aber ohne Namen.`, 'rot', 'Ja, entfernen', async () => {
        const t = { ['mitglieder/' + u]: null, ['namen/' + n.toLowerCase()]: null, ['zugang/' + u]: null, ['eintritt/' + u]: null, ['gesperrt/' + u]: true }; if (V.v[u]) t['verwaltung/' + u] = null; for (const [b] of TEAMS) if (recht(b, u)) t[`rechte/${b}/${u}`] = null; await K.aendere(t); await hole(true);
        blatt(`${n} ist entfernt`, [satz('Die Mailadresse liegt noch beim Anmeldedienst. Löschen kann sie nur, wer das Firebase-Projekt besitzt: in der Firebase-Konsole unter Authentication, bei der Zeile mit dieser Kennung:'), satz(u, 'code kennung'), leise('Das Vereinskennwort kennt die Person weiterhin. Am besten jetzt ändern.'), taste('blau', 'Vereinskennwort ändern', () => kennwortBlatt()), flach('Mitglieder', () => mitgliederBlatt())], { art: 'team', hoch: true });
      }))], flach('Zurück', () => mitgliederBlatt())], { art: 'team', hoch: true });
  }

  // ---------------------------------------------------------------- Datenschutz (Entwurf, vom Vorstand freizugeben)
  const link = (h, t) => el('a', { href: h, target: '_blank', rel: 'noopener noreferrer' }, t), WER = (window.DIENST || {}).verantwortlich;
  const datenschutz = () => [
    el('h3', {}, 'Was gespeichert wird'), el('ul', { className: 'punkte' }, ['Dein Vorname und seit wann Du dabei bist. Das sehen alle, die ein Konto haben.', 'Deine Mailadresse und Dein Passwort. Beides liegt nur beim Anmeldedienst von Google (Firebase Authentication), auf dem Weg dorthin und in der Ablage verschlüsselt, das Passwort nur als Prüfwert. In der Datenbank der Karte steht die Adresse nicht. Die anderen im Verein sehen sie nicht; einsehen kann sie nur, wer das Firebase-Projekt für den Verein betreut.', 'Deine Teams und was Du dort darfst. Sperrt ein Verwalter einen Bezirk, sehen alle mit Konto Vorname, Tag und Grund.', 'Dein Feedback zur App mit Vorname, Uhrzeit, Bezirk und Gerätetyp, auf Wunsch mit dem Kartenausschnitt. Lesen können es nur die Verwalter.', 'Häkchen, Abschnitte, Problemstellen und Kommentare, bei Häkchen und Kommentaren mit Uhrzeit und Vorname. Die Gesamtkarte zeigt allen, die ein Konto haben, wie weit jeder Bezirk ist.', 'Der Verlauf: wer wann welche Häuser als erledigt markiert oder wieder geöffnet und was an Problemstellen und Abschnitten geändert hat. Daraus lässt sich ablesen, wann Du wo verteilt hast. Sehen können das alle, die ein Konto haben.'].map((t) => el('li', {}, t))),
    satz('Dein Standort bleibt immer auf Deinem Handy. Keine Zählung, keine Werbung.'),
    el('h3', {}, 'Wofür'), satz('Damit die Teams gemeinsam verteilen können, nur Berechtigte etwas ändern und sich Versehen wieder zurücknehmen lassen. Rechtsgrundlage ist die Organisation der Vereinsarbeit (Art. 6 Abs. 1 Buchst. b und f DSGVO).'),
    el('h3', {}, 'Wo'), el('p', {}, 'Bei Google Firebase im Auftrag des Vereins. Die Datenbank der Karte liegt in Belgien, der Anmeldedienst arbeitet in den USA. Bei jedem Abgleich erhält Google die Internetadresse des Handys (', link('https://firebase.google.com/support/privacy?hl=de', 'Datenschutz bei Firebase'), ').'),
    el('h3', {}, 'Wie lange'), satz('Vorname, Mailadresse und Freigaben, bis Du Dein Konto löschst: Team, Konto, Konto löschen. Feedback, bis ein Verwalter es löscht. Die Namen an Häkchen und Kommentaren und den Verlauf löscht der Teamleiter nach der Aktion. Entfernt der Verwalter ein Konto, bleibt dessen Kennung als Sperre stehen.'),
    el('h3', {}, 'Deine Rechte'), satz(`Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch und Mitnahme Deiner Daten; außerdem Beschwerde beim Landesbeauftragten für den Datenschutz Baden-Württemberg. ${WER ? 'Verantwortlich: ' + WER : 'Verantwortlich ist unser Verein, Ansprechpartner der Verwalter dieser Karte.'}`)];
  function datenschutzBlatt(zurueck) { blatt('Datenschutz', [datenschutz(), taste('rand', 'Zurück', zurueck)], { art: 'konto', hoch: true }); }

  return {
    drin, darf, leitet, imTeam, verwalter, gesperrt, grundVon, sperrText, dazu: (b) => gib(b, ichId(), 'bearbeiten', true), kurzstand: (b) => { if (gesperrt(b)) return 'Gesperrt'; const f = fort(b); return [leitet(b) ? 'Du leitest' : darf(b) ? 'Dabei' : '', f ? (f.ganz ? 'alles erledigt' : `${GS.prozent(f.e, f.g)} % erledigt`) : ''].filter(Boolean).join(' · '); }, werIst, werSind, anfragen, reiter, teamBlatt, mitlesen, datenschutzBlatt, hole, tor, begruesse, kurz: () => (drin() ? K.kurz(ichId()) : ''), abgelaufen: () => !!ich() && !ich().r,
    // Beim Öffnen der Karte: Rechte auffrischen
    start: () => hole(true),
    // Einladung mit dem Vereinskennwort (#v=…)
    einladung: (k) => { if (drin()) { reiter(); melde('Du bist schon angemeldet.'); } else anlegenBlatt({ kennwort: k }); },
    meldeFortschritt: (t, e, g) => { if (typeof t === 'number' && t > gemeldet) { gemeldet = t; K.schreib('fortschritt/' + BEZIRK, { t, e, g }).catch((x) => { if (x.message !== 'verboten' && gemeldet === t) gemeldet = 0; }); } },
    // Kam der Fortschritt zu einem Stand nie an (Karte gleich nach dem Abhaken weggelegt), holt das nächste Handy im Team es nach
    fortschrittFehlt: (t) => typeof t === 'number' && !!geholt && t > gemeldet && t > ((V.f[BEZIRK] || {}).t || 0),
    // Für die Gesamtkarte: Was hat sich in welchem Bezirk wann geändert?
    fortschritte: async () => { const f = (await K.lies('fortschritt')) || {}; if (!drin()) return {}; if (JSON.stringify(f) !== JSON.stringify(V.f)) { V = { ...V, f }; sichern(); if (H.offen() === 'team') H.frischen(); } return f; },
  };
};
