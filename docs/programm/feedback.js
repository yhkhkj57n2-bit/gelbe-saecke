// Feedback zur App: Formular für alle, Liste für die Verwalter.
// Mit Konto geht es in die Datenbank (feedback/<Kennung>, lesen können es nur Verwalter); ohne Netz wartet es auf dem Handy. Ohne Konto und wenn es eilt: als Mail an die Adresse aus dienst.js.
// H: Bausteine und Anschlüsse aus app.js: GS, BEZIRK, FASSUNG, el, taste, satz, leise, blatt, zu, melde, waehle, merke, verschicke, offen, frischen, zeichen, oeffne, verein() oder null,
// ausschnitt() -> [Länge, Breite, Zoom], standortAn() = ist der eigene Standort eingeschaltet?, zeige([Länge, Breite, Zoom]) rückt die Stelle neben oder über das offene Blatt
window.FEEDBACK = function (H) {
  'use strict';
  const K = window.KONTO, { GS, BEZIRK, el, taste, satz, leise, blatt, zu, melde, waehle, merke } = H, { name: bezirk, KARTEN } = window.BEZIRKE, MAIL = (window.DIENST || {}).feedback || '', ABLAGE = 'gelbe-saecke/feedback', GEMELDET = ABLAGE + '/gemeldet', LANG = 1500;
  const ARTEN = { fehler: ['Fehler', 'Was ist passiert? Was hast Du kurz davor angetippt?'], karte: ['Karte', 'Was stimmt auf der Karte nicht? Zum Beispiel eine fehlende Straße oder eine falsche Hausnummer.'], idee: ['Idee', 'Was würde Euch beim Verteilen helfen?'] };
  const verein = H.verein, drin = () => !!verein() && verein().drin(), chef = () => drin() && verein().verwalter(), sekunde = (t) => Math.round((t - GS.START) / 1000);

  // Entwurf und was noch nicht angekommen ist. von: Kurzkennung, damit auf einem geliehenen Handy nichts unter fremdem Namen hinausgeht
  let J = { art: 'fehler', text: '', aus: [] }; try { const j = JSON.parse(merke(ABLAGE)); if (j && Array.isArray(j.aus)) J = { ...J, ...j }; } catch (e) { /* kein Entwurf */ } if (!ARTEN[J.art]) J.art = 'fehler';
  const sichern = () => merke(ABLAGE, J.text || J.aus.length ? JSON.stringify(J) : null);

  // Womit ist jemand unterwegs? Nur, was zum Nachstellen eines Fehlers hilft
  function geraet() {      // Safari nennt beim iPhone nur noch die eigene Fassung verlässlich, nicht mehr die von iOS
    const u = navigator.userAgent, v = (r) => ((r.exec(u) || [])[1] || '').replace(/_/g, '.'), iPad = /Macintosh/.test(u) && navigator.maxTouchPoints > 1, ios = /Version\//.test(u) ? '' : ', iOS ' + v(/OS (\d+)/), art = /iPhone/.test(u) ? 'iPhone' + ios : /iPad/.test(u) || iPad ? 'iPad' : /Android/.test(u) ? 'Android ' + v(/Android (\d+)/) : /Windows/.test(u) ? 'Windows' : /Macintosh/.test(u) ? 'Mac' : 'anderes Gerät';
    const b = /SamsungBrowser/.test(u) ? 'Samsung Internet ' + v(/SamsungBrowser\/(\d+)/) : /Firefox|FxiOS/.test(u) ? 'Firefox ' + v(/(?:Firefox|FxiOS)\/(\d+)/) : /EdgA?\//.test(u) ? 'Edge ' + v(/EdgA?\/(\d+)/) : /CriOS|Chrome/.test(u) ? 'Chrome ' + v(/(?:CriOS|Chrome)\/(\d+)/) : /Safari/.test(u) ? 'Safari ' + v(/Version\/(\d+\.\d+)/) : 'App';
    return `${art}, ${b}, ${innerWidth} × ${innerHeight}${navigator.standalone || matchMedia('(display-mode: standalone)').matches ? ', vom Home-Bildschirm' : ''}`.replace(/\s+,/g, ',');
  }
  const alsText = (q, wer) => `${ARTEN[q.art][0]}, ${bezirk(q.bezirk)}${wer ? `, von ${wer}` : ''}\n${q.text}\n\n${[q.karte && 'Kartenstelle: ' + q.karte.split(',').slice(0, 2).reverse().join(', '), q.geraet].filter(Boolean).join('\n')}`;
  // Als Mail: ein echter Link, den jedes Handy versteht; sonst über „Teilen“
  const mailTaste = (q, text, klasse) => (MAIL ? el('a', { className: 'knopf ' + klasse, href: `mailto:${MAIL}?subject=${encodeURIComponent(`Gelbe Säcke, Feedback: ${ARTEN[q.art][0]}`)}&body=${encodeURIComponent(alsText(q))}` }, text) : taste(klasse, text, () => H.verschicke(alsText(q), 'Feedback kopiert. Jetzt in eine Nachricht einfügen.')));

  // ---------------------------------------------------------------- Formular
  let mitKarte = null;
  const schalter = (name, wahl, an, tun) => el('div', { className: 'wahl', role: 'radiogroup', 'aria-label': name }, wahl.map(([k, t]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(an === k), className: an === k ? 'an' : '', onclick: () => tun(k) }, t)));
  function formular(still) {
    waehle(null); if (!still) mitKarte = !H.standortAn(); const neu = (f) => { J.text = feld.value; f(); sichern(); formular(true); }, feld = el('textarea', { maxLength: LANG, value: J.text, placeholder: ARTEN[J.art][1], 'aria-label': 'Dein Feedback', style: 'min-height:132px', oninput: () => { J.text = feld.value; sichern(); } });
    const eintrag = () => ({ id: Date.now().toString(36) + GS.zufall(), von: drin() ? verein().kurz() : '', art: J.art, text: GS.sauber(feld.value, LANG).trim(), bezirk: BEZIRK, karte: mitKarte ? H.ausschnitt().map((x, i) => x.toFixed(i < 2 ? 5 : 1)).join(',') : '', geraet: `${geraet()}, Fassung ${H.FASSUNG}` });
    const los = () => { const q = eintrag(); if (q.text.length < 3) { melde('Bitte kurz beschreiben, worum es geht.'); feld.focus(); return; } if (!drin()) { blatt('Feedback geben', [satz('Ohne Konto geht es als Nachricht hinaus. Darin steht alles schon drin, Du musst sie nur noch abschicken.'), mailTaste(q, MAIL ? 'Mail öffnen' : 'Nachricht verschicken', 'blau'), taste('rand', 'Zurück', () => formular())], { art: 'feedback', hoch: true }); return; } J.aus.push(q); J.text = ''; sichern(); danke(q); };
    blatt('Feedback geben', [leise('Was hakt, was fehlt, was wäre praktisch? Alles hilft.'), el('div', { className: 'voll' }, schalter('Worum geht es?', Object.entries(ARTEN).map(([k, [t]]) => [k, t]), J.art, (k) => neu(() => { J.art = k; }))), feld,
      el('div', { className: 'mitschicken' }, el('span', {}, el('b', {}, 'Kartenausschnitt mitschicken'), el('small', {}, H.standortAn() ? 'Dein Standort ist an. Der Ausschnitt kann verraten, wo Du bist.' : 'Damit man die Stelle gleich findet.')), schalter('Kartenausschnitt mitschicken', [[true, 'Ja'], [false, 'Nein']], mitKarte, (k) => neu(() => { mitKarte = k; }))),
      taste('blau', drin() ? 'Abschicken' : 'Weiter', los), leise(`Mit dabei: ${drin() ? 'Dein Vorname, ' : ''}${bezirk(BEZIRK)}, ${geraet()}. ${drin() ? 'Lesen kann es nur der Verwalter.' : ''}`)], { art: 'feedback', hoch: true, still });
  }
  async function danke(q) {
    const ende = (text, mail) => { if (H.offen() !== 'danke') return; blatt('Danke!', [satz(text), mailTaste(q, mail, 'rand'), taste('blau', 'Fertig', () => zu())], { art: 'danke' }); };
    blatt('Danke!', [satz('Wird abgeschickt …')], { art: 'danke' }); const wie = await sende();
    if (!J.aus.some((x) => x.id === q.id)) ende('Dein Feedback ist beim Verwalter angekommen.', 'Eilt es? Auch als Mail schicken'); else if (wie === 'zu') ende('Das Feedback-Fach ist noch nicht eingeschaltet. Bitte schick es als Mail, dann kommt es sofort an.', 'Als Mail schicken'); else ende('Gerade kein Netz. Dein Feedback liegt auf dem Handy und geht von selbst hinaus, sobald die Karte wieder Verbindung hat.', 'Lieber als Mail schicken');
  }
  let arbeit = null;
  const sende = () => (arbeit = arbeit || (async () => {
    for (const q of [...J.aus]) { if (!drin()) return 'netz'; if (q.von !== verein().kurz()) continue; await K.schreib('feedback/' + q.id, { t: K.JETZT, von: q.von, art: q.art, text: q.text, bezirk: q.bezirk, geraet: q.geraet, ...(q.karte ? { karte: q.karte } : {}) }); J.aus = J.aus.filter((x) => x.id !== q.id); sichern(); }
    return 'gut';
  })().catch((e) => (e.message === 'verboten' ? 'zu' : 'netz')).finally(() => { arbeit = null; }));
  const nachreichen = () => { if (J.aus.length && document.visibilityState === 'visible') sende(); }; window.addEventListener('online', nachreichen); document.addEventListener('visibilitychange', nachreichen);

  // ---------------------------------------------------------------- Liste der Verwalter. Liegt nur im Speicher der offenen Karte, nicht auf dem Handy.
  // WEITER: Eintrag, der nach dem Wechsel in seinen Bezirk gleich wieder offen sein soll (gilt einmal)
  const WEITER = ABLAGE + '/weiter'; let F = new Map(), bis = 0, da = false, fehlt = false, stumm = false;
  const gut = (id, q) => q && typeof q.t === 'number' && ARTEN[q.art] && typeof q.text === 'string' && /^[0-9a-z]{6,20}$/.test(id) ? { id, t: q.t, von: String(q.von || ''), art: q.art, text: GS.sauber(q.text, LANG), bezirk: KARTEN.includes(q.bezirk) ? q.bezirk : BEZIRK, karte: /^\d+\.\d+,\d+\.\d+,\d+\.\d+$/.test(q.karte) ? q.karte : '', geraet: GS.sauber(String(q.geraet || ''), 200), ok: q.ok === true } : null;
  const liste = () => [...F.values()].sort((a, b) => b.t - a.t), offene = () => liste().filter((q) => !q.ok), zahl = () => (chef() ? offene().length : 0), wer = (q) => verein().werIst(q.von) || 'früheres Mitglied';
  // alles: ganz neu holen, sonst nur, was seit dem letzten Mal dazukam (jede Minute, zusammen mit den Freigaben)
  async function hole(alles) {
    if (!chef()) { F.clear(); da = false; return; } const ganz = alles || !da; let l;
    try { l = (await K.lies('feedback' + (ganz ? '' : `?orderBy="t"&startAt=${bis + 1}`))) || {}; fehlt = stumm = false; } catch (e) { if (e.message === 'verboten') fehlt = true; else stumm = true; if (!da && H.offen() === 'fach') H.frischen(); return; }
    const vorher = JSON.stringify(liste()), erstes = !da; if (ganz) F = new Map(); for (const id in l) { const q = gut(id, l[id]); if (q) F.set(id, q); } da = true; bis = Math.max(bis, ...liste().map((q) => q.t)); if (!erstes && JSON.stringify(liste()) === vorher) return;
    H.zeichen(); if (/^(team|fach)$/.test(H.offen())) H.frischen(); const neu = offene().filter((q) => q.t > (+merke(GEMELDET) || 0)); if (!neu.length) return; merke(GEMELDET, String(bis)); if (H.offen() !== 'fach') melde(neu.length > 1 ? `${neu.length} neue Rückmeldungen.` : `Neues Feedback von ${wer(neu[0])}.`, ['Ansehen', () => fach()], 15000);
  }
  function fach(still) {
    waehle(null); const o = offene(), f = liste().filter((q) => q.ok), zeile = (q) => el('li', {}, el('button', { type: 'button', onclick: () => eine(q.id) }, el('span', {}, el('b', {}, q.text.length > 70 ? q.text.slice(0, 68).trimEnd() + ' …' : q.text), el('small', {}, `${ARTEN[q.art][0]} · ${wer(q)} · ${bezirk(q.bezirk)} · ${GS.wann(sekunde(q.t))}`))));
    blatt('Feedback', [fehlt ? satz('Das Feedback-Fach ist noch nicht eingeschaltet: In der Firebase-Konsole fehlen die neuen Regeln.') : !da ? satz(stumm ? 'Gerade kein Netz. Das Feedback lässt sich nur mit Verbindung lesen.' : 'Wird geholt …') : !o.length ? satz(f.length ? 'Alles erledigt.' : 'Noch kein Feedback.') : null, o.length ? el('ul', { className: 'liste' }, o.map(zeile)) : null, o.length ? taste('rand', 'Alle offenen als Text teilen', () => H.verschicke(o.map((q) => `${GS.wann(sekunde(q.t))}: ${alsText(q, wer(q))}`).join('\n\n----------\n\n'), 'Feedback kopiert.')) : null,
      f.length ? [el('h3', {}, 'Erledigt'), el('ul', { className: 'liste' }, f.map(zeile))] : null, taste('rand flach', 'Alle Teams', () => verein().reiter())], { art: 'fach', hoch: true, still, neu: () => fach(true) }); if (!still) hole(true);
  }
  // Quer, auf Tablet und PC steht das Blatt als Spalte neben der Karte (wie in stil.css), da darf es die volle Höhe haben
  const neben = () => matchMedia('(min-width:760px),(orientation:landscape) and (max-height:520px)').matches;
  function eine(id, still) {
    const q = F.get(id); if (!q) { fach(still); return; } const tu = (f) => async (e) => { const b = e.target; b.disabled = true; try { await f(); } catch (x) { b.disabled = false; melde(x.message === 'verboten' ? 'Das hat die Datenbank abgelehnt.' : 'Das braucht gerade Internet. Bitte gleich noch einmal versuchen.'); return; } H.zeichen(); fach(); };
    // Hier im Bezirk rückt die Karte gleich an die Stelle; liegt sie in einem anderen, öffnet die Taste ihn und dort wieder diesen Eintrag
    const hier = q.bezirk === BEZIRK; blatt(ARTEN[q.art][0], [el('p', { style: 'white-space:pre-wrap' }, q.text), leise(`Von ${wer(q)}, ${GS.wann(sekunde(q.t))}. ${bezirk(q.bezirk)}. ${q.geraet}`), hier ? null : taste('rand', q.karte ? ['Auf der Karte zeigen', el('small', {}, `öffnet ${bezirk(q.bezirk)}`)] : bezirk(q.bezirk) + ' öffnen', () => { try { sessionStorage.setItem(WEITER, id); } catch (e) { /* dann öffnet sich nur der Bezirk */ } H.oeffne(q.bezirk); }),
      q.ok ? taste('rand', 'Doch noch offen', tu(async () => { await K.loesche(`feedback/${id}/ok`); q.ok = false; })) : taste('gruen', '✓ Erledigt', tu(async () => { await K.schreib(`feedback/${id}/ok`, true); q.ok = true; })), q.ok ? taste('rand', 'Löschen', tu(async () => { await K.loesche('feedback/' + id); F.delete(id); })) : null, taste('rand flach', '‹ Alles Feedback', () => fach())], { art: 'fach', hoch: neben(), still, neu: () => eine(id, true) }); if (hier && q.karte && !still) H.zeige(q.karte.split(',').map(Number));
  }
  // Nach dem Bezirkswechsel: derselbe Eintrag noch einmal
  async function weiter() {
    let id = null; try { id = sessionStorage.getItem(WEITER); sessionStorage.removeItem(WEITER); } catch (e) { /* nichts vorgemerkt */ } if (!id || !chef()) return;
    blatt('Feedback', [satz('Wird geholt …')], { art: 'fach', hoch: neben() }); await hole(true); if (H.offen() === 'fach') { if (F.has(id)) eine(id); else fach(true); }
  }
  return { da: () => !!(verein() || MAIL), formular, hole, fach, zahl, nachreichen, weiter };
};
