// Saison und Mengen: Wie viele Kisten hat ein Team verteilt, mit wie vielen Leuten und wie lange? Dazu die Übersicht über alle Bezirke, frühere Saisons und der Wechsel zur nächsten.
// Oben der Rechenteil, auch für Node (Tests); unten die Oberfläche, Anschlüsse H aus app.js. In der Datenbank (firebase/regeln.js):
//   einsatz/<saison>/<bezirk>/<Kennung>   {t, d, k, p, h, von, g?, n?}   ein Einsatz: d = Tag, k = Kisten, p = Helfer, h = Dauer in Stunden, von = gemeldet von, g = geändert von, n = Notiz
//   jahre/<saison>/<bezirk>               {r, h, e, g, t}                Summen früherer Saisons: Rollen, Arbeitsstunden, erledigte und alle Wohneinheiten; t = ihre Einsätze ohne Namen (tage)
//   saison/jetzt                          {n, ab, je, t, von, war?}      die laufende, geholt von verein.js: n = Name, ab = Beginn, je = Rollen je Kiste, war = die vorige, solange sich der Wechsel zurücknehmen lässt
(function (g) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports, GS = NODE ? require('./logik.js') : g.GS, zwei = (n) => String(n).padStart(2, '0');
  const ROLLEN = 1.8, FRIST = 14 * 86400000, VIEL = 200;                  // ROLLEN: je Wohneinheit, Erfahrung aus den letzten Jahren; FRIST: so lange lässt sich ein Saisonwechsel zurücknehmen (ms); VIEL: ab so vielen Kisten fragt das Formular nach

  // --- Saisons heißen in der Datenbank 2026_27, zum Lesen 2026/27. Sie laufen über den Winter, nach dem Kalender zählt ab Juli die nächste.
  const lesbar = (n) => n.replace('_', '/'), danach = (n, um = 1) => { const j = +n.slice(0, 4) + um; return `${j}_${zwei((j + 1) % 100)}`; }, nachKalender = (ms) => { const d = new Date(ms); return danach(`${d.getFullYear()}_00`, d.getMonth() < 6 ? -1 : 0); };
  // Die allererste: Alles, was die Karte bis dahin kennt, gehört dazu
  const erste = (ms) => { const n = nachKalender(ms); return { n, ab: Date.UTC(+n.slice(0, 4), 6, 1), je: 20 }; };
  // Was für die Häkchen gilt: [Beginn in Sekunden wie im Stand, ältere noch aufheben?]
  const fuerStand = (s) => (s ? [Math.max(0, Math.ceil((s.ab - GS.START) / 1000)), !!s.war && Date.now() < s.ab + FRIST] : [0, false]);

  // --- Tage wie in der Datenbank: 2026-12-28, nach der Uhr des Handys
  const tagVon = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`; }, gestern = (ms) => { const d = new Date(ms); d.setDate(d.getDate() - 1); return tagVon(d); };
  const tagText = (t, ohneWochentag) => new Date(t + 'T12:00').toLocaleDateString('de-DE', { ...(ohneWochentag ? {} : { weekday: 'long' }), day: 'numeric', month: 'long' });

  // --- Zahlen. lies: „1.250“, „2,5“ oder „2.5“ -> Zahl, sonst null
  const schreibe = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  function lies(t) { const s = String(t).replace(/\s/g, ''); if (!/^\d[\d.,]*$/.test(s)) return null; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s); return Number.isFinite(n) ? n : null; }
  const summe = (l) => l.reduce((s, e) => ({ k: s.k + e.k, h: s.h + e.p * e.h, n: s.n + 1 }), { k: 0, h: 0, n: 0 }), passend = (w, je) => Math.max(1, Math.round(w * ROLLEN / je));      // passend: Kisten zu so vielen Wohneinheiten
  // Einsätze zum Ablegen am Ende der Saison, ohne Namen und Notizen: „2026-12-28,50,3,2.5|…“ = Tag, Kisten, Helfer, Stunden. Für Vergleiche über die Jahre
  const tage = (l) => l.slice(0, 700).map((e) => [e.d, e.k, e.p, e.h].join()).sort().join('|');
  // Was ist an diesem Tag abgehakt worden? -> {w, von, bis} mit Zeiten wie im Stand oder null. wer: nur, was diese Person abgehakt hat (Kurzkennung)
  function abgehakt(D, stand, tag, wer) {
    const a = new Date(tag + 'T00:00'), b = new Date(a); b.setDate(b.getDate() + 1); const ab = (a - GS.START) / 1000, bis = (b - GS.START) / 1000, r = { w: 0, von: Infinity, bis: 0 };
    for (const e of GS.einheiten(D)) { const v = stand.h[e.k]; if (!v || !v[0] || v[1] < ab || v[1] >= bis || wer && v[2] !== wer) continue; r.w += e.w; r.von = Math.min(r.von, v[1]); r.bis = Math.max(r.bis, v[1]); } return r.bis ? r : null;
  }
  // Frühere Saisons eines Bezirks, neueste zuerst, mit den Lücken dazwischen: [[Saison, {r, h} | null]]; dazu der Durchschnitt der Rollen
  function fruehere(jahre, b, jetzt) {
    const da = Object.keys(jahre).filter((n) => n < jetzt && jahre[n] && jahre[n][b] && jahre[n][b].r).sort(), l = []; if (da.length) for (let n = danach(jetzt, -1); n >= da[0]; n = danach(n, -1)) l.push([n, da.includes(n) ? jahre[n][b] : null]);
    return { l, schnitt: da.length ? Math.round(da.reduce((s, n) => s + jahre[n][b].r, 0) / da.length) : 0 };
  }

  const RECHNEN = { FRIST, lesbar, danach, nachKalender, erste, fuerStand, tagVon, gestern, tagText, schreibe, lies, summe, passend, tage, abgehakt, fruehere };
  if (NODE) { module.exports = RECHNEN; return; }

  // ================================================================ Oberfläche
  // H: Bausteine aus app.js, dazu verein() (verein.js), abgehakt(Tag, nur eigene) im offenen Bezirk, einheiten(Bezirk) = alle Wohneinheiten, frei() = Karte ist gerade frei für eine Erinnerung, alle() öffnet die Gesamtkarte
  g.SAISON = Object.assign((H) => {
    const K = g.KONTO, { TEAMS, name: bezirk } = g.BEZIRKE, { BEZIRK, el, taste, satz, leise, blatt, zu, melde, waehle, merke } = H, verein = H.verein, ORT = 'gelbe-saecke/saison', flach = (text, tun) => taste('rand flach', text, tun);
    const lauf = () => (verein() && verein().drin() ? verein().saison() : null), ich = () => verein().id(), kisten = (n) => `${GS.zahl(n)} Kiste${n === 1 ? '' : 'n'}`, stunden = (n) => `${schreibe(n)} Stunde${n === 1 ? '' : 'n'}`, seite = (titel, inhalt, still, neu) => blatt(titel, inhalt, { art: 'team', hoch: true, still, neu });
    const nameVon = (u) => (verein().mitglied(u) ? verein().nameVon(u) : 'einem früheren Mitglied');
    const netzfehler = 'Das braucht gerade Internet. Bitte gleich noch einmal versuchen.', grund = (e) => (e.message === 'verboten' ? 'Das hat die Datenbank abgelehnt. Bitte die Karte neu laden und noch einmal versuchen.' : netzfehler);

    // ---------------------------------------------------------------- Auf dem Handy: n = Saison, e = ihre Einsätze {Bezirk: {Kennung: Eintrag}}, aus = noch nicht übertragen [[Saison, Bezirk, Kennung, Eintrag oder null = löschen]],
    // j = frühere Jahre, er = schon erinnert {Bezirk: Tag}
    const LEER = () => ({ n: '', e: {}, aus: [], j: {}, er: {} }); let C = LEER(), arbeit = null, holt = null, geputzt = false; try { C = { ...C, ...JSON.parse(merke(ORT)) }; } catch (e) { /* kommt beim nächsten Holen */ }
    const sichern = () => merke(ORT, JSON.stringify(C)), stimmt = (e) => !!e && /^\d{4}-\d\d-\d\d$/.test(e.d) && [e.k, e.p, e.h].every((n) => typeof n === 'number' && n > 0);
    // Einsätze eines Bezirks, neueste zuerst; offen: wartet noch auf Netz
    function liste(b) {
      const S = lauf(); if (!S) return []; const m = new Map(C.n === S.n ? Object.entries(C.e[b] || {}) : []); for (const [n, x, id, w] of C.aus) if (n === S.n && x === b) { if (w) m.set(id, { ...w, offen: true }); else m.delete(id); }
      return [...m].filter(([, e]) => stimmt(e)).map(([id, e]) => ({ ...e, id })).sort((x, y) => (x.d !== y.d ? (x.d < y.d ? 1 : -1) : x.id < y.id ? 1 : -1));
    }
    const mengen = (b) => summe(liste(b)), darfMelden = (b) => !!lauf() && (verein().darf(b) || verein().verwalter()), darfAendern = (b, e) => darfMelden(b) && (e.von === ich() || verein().leitet(b) || verein().verwalter());
    // Übertragen, der Reihe nach. Ohne Netz bleibt alles liegen und geht beim nächsten Mal hinaus. -> true, wenn nichts mehr wartet
    const sende = () => (arbeit = arbeit || (async () => {
      while (C.aus.length && lauf()) {
        const x = C.aus[0], [n, b, id, w] = x, pfad = `einsatz/${n}/${b}/${id}`, fertig = () => { C.aus = C.aus.filter((y) => y !== x); };
        try { if (w) await K.schreib(pfad, { ...w, t: K.JETZT }); else await K.loesche(pfad); } catch (e) {
          if (e.message !== 'verboten') return false; fertig(); sichern(); H.frischen(); melde(`${bezirk(b)}, ${tagText((w || { d: tagVon(Date.now()) }).d, true)}: Die Datenbank hat ${w ? `„${kisten(w.k)}“` : 'das Löschen'} abgelehnt. Bitte beim Verwalter nachfragen.`, null, 15000); continue;
        }
        fertig(); if (C.n === n) { const l = { ...C.e[b] }; if (w) l[id] = { ...w, t: Date.now() }; else delete l[id]; C.e = { ...C.e, [b]: l }; } sichern(); H.frischen();
      } return true;
    })().catch(() => false).finally(() => { arbeit = null; }));
    const tu = (b, id, w) => { C.aus = [...C.aus, [lauf().n, b, id, w]]; sichern(); return sende(); };
    // Einsätze aller Bezirke holen, mit jahre auch die Summen früherer Saisons
    function hole(jahre) {
      const S = lauf(); if (!S) return Promise.resolve(); if (holt && !jahre) return holt;
      const p = (async () => {
        await sende(); const [e, j] = await Promise.all([K.lies('einsatz/' + S.n), jahre ? K.lies('jahre') : null]); if (!lauf()) return; const vorher = JSON.stringify([C.n, C.e, C.j]); C = { ...C, n: S.n, e: e || {}, ...(jahre ? { j: j || {} } : {}) };
        if (JSON.stringify([C.n, C.e, C.j]) !== vorher) { sichern(); H.frischen(); } if (!geputzt) { geputzt = true; putze().catch(() => {}); }
      })().catch(() => {}).finally(() => { if (holt === p) holt = null; }); holt = p; return p;
    }
    window.addEventListener('online', sende); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && C.aus.length) sende(); });
    // Zwei Wochen nach einem Saisonwechsel räumt die Karte eines Verwalters auf: die einzelnen Einsätze und den Verlauf der vorigen Saison, samt den Namen darin. Alte Häkchen löscht die Karte des Teams, sobald sie jemand öffnet (GS.gekuerzt).
    async function putze() {
      const S = lauf(); if (!S || !S.war || !verein().verwalter() || Date.now() < S.ab + FRIST) return; const bis = fuerStand(S)[0].toString(36).padStart(7, '0'), { war, ...rest } = S;
      for (const [b] of TEAMS) try { for (let l = [1]; l.length;) { l = Object.keys((await K.lies(`verlauf/${b}?orderBy="$key"&endAt="${bis}"&limitToFirst=300`)) || {}); if (l.length) await K.aendere(Object.fromEntries(l.map((id) => [`verlauf/${b}/${id}`, null]))); } } catch (e) { if (e.message !== 'verboten') throw e; }
      await K.aendere({ ['einsatz/' + war.n]: null, 'saison/jetzt': { ...rest, t: K.JETZT, von: ich() } });
    }

    // ---------------------------------------------------------------- Bausteine
    const zahlen = (...l) => el('div', { className: 'zahlen' }, l.map(([n, t]) => el('div', {}, el('b', {}, n), el('small', {}, t)))), vergleich = (...i) => el('div', { className: 'vergleich' }, i);
    const wahl = (titel, l, an, tun) => el('div', { className: 'voll' }, el('div', { className: 'wahl', role: 'radiogroup', 'aria-label': titel }, l.map(([k, t]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === an), className: k === an ? 'an' : '', onclick: () => tun(k) }, t))));
    const punkt = (art, zeichen, ...t) => el('li', { className: art }, el('i', { 'aria-hidden': 'true' }, zeichen), el('span', {}, t)), folgen = (...l) => el('ul', { className: 'folgen' }, l);
    // Zahl mit − und +, lässt sich auch eintippen. zeile(Zahl oder null) steht klein darunter, geht(Zahl oder null) meldet jede Änderung
    function regler(titel, wert, { min = 1, max, schritt = 1, einheit }, zeile, geht) {
      const klein = el('small', {}, zeile(wert)), feld = el('input', { type: 'text', inputMode: schritt < 1 ? 'decimal' : 'numeric', autocomplete: 'off', maxLength: 6, value: wert ? schreibe(wert) : '', placeholder: '0', 'aria-label': titel + (einheit ? ' in Stunden' : ''), onfocus: () => feld.select(), oninput: () => nimm(lies(feld.value), true), onblur: () => nimm(wert) });
      const nimm = (v, tippt) => { wert = v > 0 ? Math.min(max, Math.max(min, schritt < 1 ? Math.round(v * 100) / 100 : Math.round(v))) : null; geht(wert); klein.textContent = zeile(wert); if (!tippt) feld.value = wert ? schreibe(wert) : ''; feld.classList.toggle('leer', !wert); };
      const knopf = (um, zeichen, wort) => el('button', { type: 'button', 'aria-label': `${titel}: ${wort}`, onclick: () => nimm(wert ? wert + um * schritt : um > 0 ? Math.max(min, schritt) : null) }, zeichen); feld.classList.toggle('leer', !wert);
      return { feld, klein, e: el('div', { className: 'zaehl' }, el('div', {}, el('b', {}, titel), klein), el('div', { className: 'regler' + (einheit ? ' breit' : '') }, knopf(-1, '−', 'weniger'), el('label', {}, feld, einheit ? el('span', {}, einheit) : null), knopf(1, '+', 'mehr'))) };
    }

    // ---------------------------------------------------------------- Einsatz melden: Tag, Kisten, Helfer, Dauer. Alle drei Zahlen sind Pflicht, sonst lässt sich die Zeit nicht auswerten.
    let F = null;                                                         // was gerade im Formular steht
    // opt: e = Eintrag, der geändert wird; d = Tag; ganz = der Bezirk ist gerade als erledigt gemeldet worden
    function formular(b, opt = {}) {
      if (!darfMelden(b)) { verein().teamBlatt(b); return; } const e = opt.e, heute = tagVon(Date.now()); F = { b, id: e ? e.id : '', alt: e || null, d: e ? e.d : opt.d || heute, k: e ? e.k : null, p: e ? e.p : null, h: e ? e.h : null, n: e && e.n || '', ganz: !!opt.ganz }; F.anderer = ![heute, gestern(Date.now())].includes(F.d); zeichne();
    }
    function zeichne(still) {
      const S = lauf(), heute = tagVon(Date.now()), vortag = gestern(Date.now()), { b } = F; waehle(null);
      const fehler = el('p', { className: 'fehler', role: 'alert', hidden: true }), zeige = (text) => { fehler.textContent = text; fehler.hidden = !text; if (text) fehler.scrollIntoView({ block: 'nearest' }); }, stand = () => { F.sicher = false; fehler.hidden = true; }, box = el('div', { className: 'vergleich' }), zusammen = () => (F.p && F.h ? '= ' + schreibe(F.p * F.h) + ' Arbeitsstunden' : 'so lange wart Ihr unterwegs');
      const fuelle = () => { const v = vergleichen(); box.replaceChildren(...v); box.hidden = !v.length; }, tag = F.anderer ? el('input', { type: 'date', className: 'kasten', value: F.d || '', max: heute, min: tagVon(S.ab), 'aria-label': 'Tag', onchange: () => { F.d = tag.value; stand(); fuelle(); } }) : null;
      const k = regler('Kisten', F.k, { max: 2000 }, (n) => (n ? `= ${GS.zahl(n * S.je)} Rollen` : `mit je ${S.je} Rollen`), (n) => { F.k = n; stand(); }), h = regler('Dauer', F.h, { min: .25, max: 24, schritt: .5, einheit: 'Std.' }, zusammen, (n) => { F.h = n; stand(); }), p = regler('Helfer', F.p, { max: 99 }, () => 'alle zusammen, auch wer fährt', (n) => { F.p = n; stand(); h.klein.textContent = zusammen(); });
      const notiz = el('textarea', { maxLength: 200, value: F.n, placeholder: 'zum Beispiel: im Hofgut fehlen noch zwei Häuser', 'aria-label': 'Notiz', rows: 2, oninput: () => { F.n = notiz.value; } }); fuelle();
      const los = () => {
        const fehlt = [[F.k, 'Kisten', k.feld], [F.p, 'Helfer', p.feld], [F.h, 'Dauer', h.feld]].filter((q) => !q[0]); if (!F.d || F.d > heute || F.d < tagVon(S.ab)) { zeige('Bitte einen Tag aus dieser Saison wählen, höchstens heute.'); return; } if (fehlt.length) { zeige(`Bitte noch eintragen: ${fehlt.map((q) => q[1]).join(', ')}.`); fehlt[0][2].focus(); return; }
        if (F.k > VIEL && !F.sicher) { F.sicher = true; zeige(`Wirklich ${kisten(F.k)}, also ${GS.zahl(F.k * S.je)} Rollen? Dann noch einmal antippen.`); return; } schicke();
      };
      seite(F.alt ? 'Einsatz ändern' : 'Einsatz melden', [F.ganz ? satz(`✓ ${bezirk(b)} ist als erledigt gemeldet.`, 'fertig') : null, leise(F.ganz ? `Jetzt fehlen nur noch die Mengen.${mengen(b).k ? ` Gemeldet sind bisher ${kisten(mengen(b).k)}.` : ''} Wart Ihr an mehreren Tagen unterwegs, bitte jeden Tag einzeln melden.` : `${bezirk(b)} · Was habt Ihr verteilt?`),
        wahl('Tag', [['h', 'Heute'], ['g', 'Gestern'], ['a', 'Anderer Tag']], F.anderer ? 'a' : F.d === heute ? 'h' : 'g', (x) => { F.anderer = x === 'a'; F.d = x === 'h' ? heute : x === 'g' ? vortag : ''; zeichne(true); }), tag ? [el('div', { className: 'feldname' }, 'An welchem Tag?'), tag] : null, el('div', { className: 'zaehler' }, k.e, p.e, h.e), box, F.n || F.notiz ? notiz : null, fehler,
        taste('blau', F.alt ? 'Speichern' : 'Einsatz melden', los), F.n || F.notiz ? null : flach('Notiz dazuschreiben', () => { F.notiz = true; zeichne(true); }), flach(F.ganz ? 'Später' : 'Abbrechen', () => verein().teamBlatt(b))], still);
    }
    // Was die Häkchen dazu sagen und ob für den Tag schon jemand gemeldet hat: So fallen Tippfehler und doppelte Meldungen auf
    function vergleichen() {
      if (!F.d) return []; const { je } = lauf(), a = F.b === BEZIRK ? H.abgehakt(F.d) : null, schon = liste(F.b).filter((e) => e.d === F.d && e.id !== F.id), uhr = (z) => GS.zeit(z).split(', ')[1].replace(' Uhr', '').replace(/^0/, ''), i = [], wann = F.d === tagVon(Date.now()) ? 'Heute' : F.d === gestern(Date.now()) ? 'Gestern' : 'An diesem Tag';
      if (a) i.push(el('p', {}, el('b', {}, 'Zum Vergleich: '), `${wann} sind ${GS.zahl(a.w)} Wohneinheiten abgehakt, ${uhr(a.von) === uhr(a.bis) ? `um ${uhr(a.bis)}` : `von ${uhr(a.von)} bis ${uhr(a.bis)}`} Uhr. Dazu passen rund ${kisten(passend(a.w, je))}.`));
      if (schon.length) i.push(el('p', {}, el('b', {}, 'Schon gemeldet: '), schon.map((e) => `${kisten(e.k)} von ${nameVon(e.von)}`).join(', ') + '. Bitte nicht doppelt.')); return i;
    }
    function schicke() {
      const { b, alt, d, k, p, h } = F, n = GS.sauber(F.n, 200).trim(), id = F.id || Date.now().toString(36) + GS.zufall(), { id: _, t, offen, g: vorher, n: notiz, ...rest } = alt || { von: ich() }, neu = { ...rest, d, k, p, h, ...(n ? { n } : {}), ...(alt ? { g: ich() } : {}) };
      const war = alt ? { ...rest, ...(notiz ? { n: notiz } : {}), ...(vorher ? { g: ich() } : {}) } : null, fertig = tu(b, id, neu); F = null; verein().teamBlatt(b);
      melde(alt ? `Geändert: ${kisten(k)}, ${p} Helfer, ${stunden(h)}.` : `Gemeldet: ${kisten(k)}. Denkt noch an den Vereinsflieger, ${stunden(h)} je Person.`, ['Rückgängig', () => { tu(b, id, war); H.frischen(); melde(alt ? 'Wieder wie vorher.' : 'Die Meldung ist zurückgenommen.'); }], 15000);
      fertig.then((ok) => { if (!ok && C.aus.some((x) => x[2] === id)) melde('Gerade kein Netz. Deine Meldung liegt auf dem Handy und geht von selbst hinaus.', null, 9000); });
    }
    function einsatzBlatt(b, id, still) {
      const S = lauf(), e = liste(b).find((x) => x.id === id); if (!e) { verein().teamBlatt(b, still); return; } waehle(null); const { id: _, offen, t, ...kern } = e, weg = () => { tu(b, id, null); verein().teamBlatt(b); melde(`Gelöscht: ${kisten(e.k)} vom ${tagText(e.d, true)}.`, ['Rückgängig', () => { tu(b, id, { ...kern, ...(kern.g ? { g: ich() } : {}) }); H.frischen(); }], 15000); };
      seite(tagText(e.d), [leise(bezirk(b)), zahlen([GS.zahl(e.k), e.k === 1 ? 'Kiste' : 'Kisten'], [String(e.p), 'Helfer'], [schreibe(e.h), e.h === 1 ? 'Stunde' : 'Stunden']), leise(`Das sind ${GS.zahl(e.k * S.je)} Rollen und ${schreibe(e.p * e.h)} Arbeitsstunden.`), e.n ? satz(`„${e.n}“`) : null,
        leise(`Gemeldet von ${nameVon(e.von)}${e.g && e.g !== e.von ? `, geändert von ${nameVon(e.g)}` : ''}.${offen ? ' Wartet noch auf Netz.' : ''}`), darfAendern(b, e) ? [taste('rand', 'Ändern', () => formular(b, { e })), taste('rand', 'Löschen', weg)] : leise('Ändern kann das, wer es gemeldet hat, die Leitung oder ein Verwalter.'), flach('Zurück', () => verein().teamBlatt(b))], still, () => einsatzBlatt(b, id, true));
    }

    // ---------------------------------------------------------------- Auf der Seite eines Teams: melden, Summen, die letzten Einsätze
    const meldeTaste = (b, klasse = 'blau', text = 'Einsatz melden') => (darfMelden(b) ? taste(klasse, text, () => formular(b)) : null); let alleVon = '';
    function team(b) {
      const S = lauf(); if (!S) return []; const l = liste(b), s = summe(l), kurz = alleVon === b ? l : l.slice(0, 3); if (!l.length && !verein().imTeam(b) && !verein().verwalter()) return [];
      return [el('h3', {}, 'Einsätze'), l.length ? zahlen([GS.zahl(s.k), s.k === 1 ? 'Kiste' : 'Kisten'], [GS.zahl(s.k * S.je), 'Rollen'], [schreibe(s.h), 'Arbeitsstunden']) : leise('Noch keiner gemeldet. Nach jedem Verteilen reicht eine Meldung fürs ganze Team.'),
        l.length ? el('ul', { className: 'liste' }, kurz.map((e) => el('li', {}, el('button', { type: 'button', onclick: () => einsatzBlatt(b, e.id) }, el('span', { className: 'links' }, el('b', {}, tagText(e.d)), el('small', {}, `${e.p} Helfer · ${schreibe(e.h)} Std. · ${e.offen ? 'wartet auf Netz' : 'gemeldet von ' + nameVon(e.von)}`)), el('span', { className: 'menge' }, kisten(e.k)))))) : null,
        l.length > kurz.length ? flach(`Alle ${l.length} Einsätze`, () => { alleVon = b; H.frischen(); }) : null, flach('Frühere Saisons', () => fruehereBlatt(b))];
    }

    // ---------------------------------------------------------------- Saison im Überblick
    const ARTEN = ['fertig', 'vergeben', 'frei', 'gesperrt'], art = (b) => (verein().gesperrt(b) ? 'gesperrt' : (verein().fort(b) || {}).ganz ? 'fertig' : verein().leiter(b) ? 'vergeben' : 'frei'), marke = (a, text) => el('span', { className: 'marke m-' + a }, text || a);
    const marken = (klasse = 'marken') => el('div', { className: klasse }, ARTEN.map((a) => [a, TEAMS.filter(([b]) => art(b) === a).length]).filter(([a, n]) => n || a !== 'gesperrt').map(([a, n]) => marke(a, `${n} ${a}`)));
    // Wohneinheiten zusammen, ohne gesperrte Bezirke (wie in der Gesamtkarte), und alle Mengen
    function gesamt() { const s = { e: 0, g: 0, k: 0, h: 0 }; for (const [b] of TEAMS) { const m = mengen(b), f = verein().fort(b); s.k += m.k; s.h += m.h; if (verein().gesperrt(b)) continue; s.e += f ? f.e : 0; s.g += f ? f.g : H.einheiten(b); } return s; }
    function karte() {
      const S = lauf(); if (!S) return null; const s = gesamt();
      return el('button', { type: 'button', className: 'deins weiss', onclick: () => saisonBlatt() }, el('b', {}, `Saison ${lesbar(S.n)}`, el('span', { className: 'auf', 'aria-hidden': 'true' }, '›')), el('div', { className: 'lauf' }, el('i', { style: `width:${s.g ? GS.prozent(s.e, s.g) : 0}%` })), el('small', {}, `${GS.zahl(s.e)} von ${GS.zahl(s.g)} Wohneinheiten${s.k ? ` · ${kisten(s.k)}` : ''}`), marken());
    }
    const spalten = (...l) => el('thead', {}, el('tr', {}, l.map((t) => el('th', { scope: 'col' }, t))));
    function saisonBlatt(still) {
      const S = lauf(); if (!S) { verein().teamsBlatt(still); return; } waehle(null); if (!still) hole(); const s = gesamt(), kurz = (n) => n.replace('Bezirk ', ''), strich = (n, t) => el('td', {}, n ? t || GS.zahl(n) : '–');
      const zeile = ([b, n]) => { const a = art(b), f = verein().fort(b), m = mengen(b); return el('tr', {}, el('th', { scope: 'row' }, el('button', { type: 'button', onclick: () => verein().teamBlatt(b) }, kurz(n))), el('td', { className: 'lage' }, a === 'fertig' ? el('span', { className: 'gut' }, '✓ fertig') : a === 'gesperrt' ? marke(a) : [a === 'frei' ? marke(a) : null, a !== 'frei' || f && f.e ? ` ${f ? GS.prozent(f.e, f.g) : 0} %` : null]), strich(m.k), strich(m.h, schreibe(m.h)), strich(m.h && m.k, GS.zahl(Math.round(m.k * S.je / m.h)))); };
      seite(`Saison ${lesbar(S.n)}`, [marken('marken oben'), zahlen([`${s.g ? GS.prozent(s.e, s.g) : 0} %`, 'erledigt'], [GS.zahl(s.k), s.k === 1 ? 'Kiste' : 'Kisten'], [schreibe(s.h), 'Arbeitsstunden']), leise(s.k ? `${GS.zahl(s.k * S.je)} Rollen verteilt${s.h ? `, im Schnitt ${GS.zahl(Math.round(s.k * S.je / s.h))} je Arbeitsstunde` : ''}.` : 'Noch keine Kisten gemeldet.'),
        el('table', { className: 'tafel' }, spalten('Bezirk', 'erledigt', 'Kisten', 'Stunden', 'Rollen je Std.'), el('tbody', {}, TEAMS.map(zeile))), flach('So läuft eine Saison', () => ablaufBlatt()), verein().verwalter() ? verwaltung(S) : null, flach('Alle Teams', () => verein().teamsBlatt())], still, () => saisonBlatt(true));
    }
    const verwaltung = (S) => [el('h3', {}, 'Verwaltung'), el('div', { className: 'zaehler' }, el('div', { className: 'zaehl' }, el('div', {}, el('b', {}, 'Rollen je Kiste'), el('small', {}, 'gilt für die ganze Saison')), el('button', { type: 'button', className: 'klein', onclick: jeBlatt }, `${S.je} · Ändern`))), taste('rand', 'Zahlen früherer Jahre eintragen', () => jahreBlatt()),
      S.war && Date.now() < S.ab + FRIST ? taste('rand', `Zurück zur Saison ${lesbar(S.war.n)} …`, rueckBlatt) : taste('rand', 'Neue Saison beginnen …', wechselBlatt)];
    // Kurz erklärt, für alle: wer macht wann was?
    function ablaufBlatt(zurueck = () => saisonBlatt()) {
      const schritt = (kopf, t) => el('li', {}, el('span', {}, el('b', {}, kopf), ' ', t));
      seite('So läuft eine Saison', [el('ol', { className: 'schritte' }, schritt('Bezirk nehmen.', 'Unter „Team“ beim Bezirk auf „Mitmachen“ tippen. Ist er noch frei, kannst Du gleich die Leitung übernehmen.'), schritt('Verteilen.', 'Erledigte Straßen auf der Karte abhaken oder mit dem Marker nachfahren. So sehen alle, was noch offen ist.'), schritt('Einsatz melden.', 'Nach dem Verteilen Kisten, Helfer und Dauer eintragen. Eine Meldung fürs ganze Team reicht.'), schritt('Stunden eintragen.', 'Jeder trägt seine Stunden wie bisher auch im Vereinsflieger ein.'), schritt('Fertig.', 'Sind alle Häuser abgehakt, steht der Bezirk auf „fertig“. Teams mit der Papierkarte melden ihn auf einmal.')), leise('Zum Schluss legt ein Verwalter die Mengen ab und beginnt die nächste Saison. Dann ist jede Karte wieder leer.'), flach('Zurück', zurueck)]);
    }

    // ---------------------------------------------------------------- Frühere Saisons eines Bezirks
    function fruehereBlatt(b, still) {
      const S = lauf(); if (!S) { verein().teamBlatt(b, still); return; } waehle(null); if (!still) hole(true); const m = mengen(b), { l, schnitt } = fruehere(C.j, b, S.n), w = (verein().fort(b) || {}).g || H.einheiten(b), reihe = (n, klein, r, h) => el('tr', {}, el('th', { scope: 'row' }, lesbar(n), klein ? el('small', {}, klein) : null), r === null ? el('td', { colSpan: 2, className: 'leer' }, 'keine Zahlen') : [el('td', {}, r ? GS.zahl(r) : '–'), el('td', {}, h ? schreibe(h) : '–')]);
      seite('Frühere Saisons', [leise(`${bezirk(b)}${w ? ` · ca. ${GS.zahl(w)} Wohneinheiten` : ''}`), el('table', { className: 'tafel jahre' }, spalten('Saison', 'Rollen', 'Stunden'), el('tbody', {}, reihe(S.n, 'läuft', m.k * S.je, m.h), l.map(([n, q]) => reihe(n, '', q ? q.r : null, q && q.h)))),
        schnitt ? vergleich(el('p', {}, el('b', {}, 'Im Schnitt: '), `${GS.zahl(schnitt)} Rollen je Saison, das sind rund ${kisten(Math.round(schnitt / S.je))}.`)) : null, leise(`Jede Saison kommt am Ende von selbst dazu. ${verein().verwalter() ? 'Fehlende Jahre kannst Du nachtragen.' : 'Fehlende Jahre trägt ein Verwalter nach.'}`), verein().verwalter() ? taste('rand', 'Zahlen früherer Jahre eintragen', () => jahreBlatt()) : null, flach('Zurück', () => verein().teamBlatt(b))], still, () => fruehereBlatt(b, true));
    }
    // Verwalter tragen nach, was die Homepage noch weiß: je Saison Rollen und Stunden aller Bezirke
    async function jahreBlatt(n) {
      const S = lauf(), l = Array.from({ length: 8 }, (_, i) => danach(S.n, -1 - i)); n = n || l[0]; seite('Frühere Jahre', [satz('Einen Moment …')]); await hole(true); const da = (b) => (C.j[n] || {})[b] || {}, felder = new Map();
      const feld = (b, f, titel) => { const e = el('input', { type: 'text', inputMode: f === 'h' ? 'decimal' : 'numeric', autocomplete: 'off', maxLength: 8, value: da(b)[f] ? schreibe(da(b)[f]) : '', placeholder: '–', 'aria-label': `${bezirk(b)}: ${titel}`, onfocus: () => e.select() }); felder.set(`${b}/${f}`, e); return el('td', {}, e); };
      const fehler = el('p', { className: 'fehler', role: 'alert', hidden: true }), sichere = async () => {      // -> true: gespeichert, null: nichts zu tun, false: geht so nicht
        const t = {}; fehler.hidden = true; for (const [p, e] of felder) { const roh = e.value.trim(), v = roh ? lies(roh) : null, [b, f] = p.split('/'), war = da(b)[f] || null; if (roh && (v === null || v > (f === 'h' ? 100000 : 1000000))) { fehler.textContent = `${e.getAttribute('aria-label')} passt so nicht.`; fehler.hidden = false; e.focus(); return false; } const neu = v ? (f === 'h' ? v : Math.round(v)) : null; if (neu !== war) t[`jahre/${n}/${p}`] = neu; }
        if (!Object.keys(t).length) return null; try { await K.aendere(t); await hole(true); melde(`Die Zahlen für ${lesbar(n)} sind gespeichert.`); return true; } catch (x) { fehler.textContent = grund(x); fehler.hidden = false; return false; }
      };
      const los = async (ev) => { const k = ev.target; k.disabled = true; if (await sichere() === null) melde('Es hat sich nichts geändert.'); k.disabled = false; }, andere = async (ev) => { const w = ev.target, x = w.value; w.blur(); if (await sichere() === false) w.value = n; else jahreBlatt(x); };      // andere Saison: vorher sichern, was hier schon eingetippt ist
      if (H.offen() !== 'team') return; seite('Frühere Jahre', [leise('Was auf der Homepage steht, reicht für den Anfang. Felder dürfen leer bleiben.'), el('select', { className: 'leute breit', 'aria-label': 'Saison', onchange: andere }, l.map((x) => el('option', { value: x, selected: x === n }, `Saison ${lesbar(x)}`))),
        el('table', { className: 'tafel eingabe' }, spalten('Bezirk', 'Rollen', 'Stunden'), el('tbody', {}, TEAMS.map(([b, t]) => el('tr', {}, el('th', { scope: 'row' }, t.replace('Bezirk ', '')), feld(b, 'r', 'Rollen'), feld(b, 'h', 'Stunden'))))), fehler, taste('blau', 'Speichern', los), flach('Zur Saison', () => saisonBlatt())]);
    }

    // ---------------------------------------------------------------- Verwaltung: Rollen je Kiste, neue Saison, Wechsel zurücknehmen
    // Seite mit Rückfrage; tun() darf scheitern, dann steht der Grund da
    function frage(titel, inhalt, klasse, ja, tun, nein = () => saisonBlatt()) {
      const fehler = el('p', { className: 'fehler', role: 'alert', hidden: true }); waehle(null);
      seite(titel, [inhalt, fehler, taste(klasse, ja, async (e) => { const k = e.target; k.disabled = true; fehler.hidden = true; try { await tun(); } catch (x) { fehler.textContent = grund(x); fehler.hidden = false; k.disabled = false; } }), flach('Abbrechen', nein)]);
    }
    const setzeSaison = (mehr) => { const S = lauf(); return K.schreib('saison/jetzt', { ...S, ...mehr, t: K.JETZT, von: ich() }).then(() => verein().hole(true)); };
    function jeBlatt() { let je = lauf().je; const r = regler('Rollen je Kiste', je, { max: 200 }, () => 'gilt für die ganze Saison', (n) => { je = n; }); frage('Rollen je Kiste', [leise('Damit rechnet die Karte Kisten in Rollen um, auch bei schon gemeldeten Einsätzen.'), el('div', { className: 'zaehler' }, r.e)], 'blau', 'Speichern', async () => { if (!je) { r.feld.focus(); throw new Error('leer'); } await setzeSaison({ je }); saisonBlatt(); melde(`Eine Kiste hat jetzt ${je} Rollen.`); }); }
    function wechselBlatt() {
      const S = lauf(), n = danach(S.n), frueh = nachKalender(Date.now()) < n; let frei = false, je = S.je; const art = el('div', {}), zeig = () => art.replaceChildren(wahl('Teams', [[false, 'Bleiben'], [true, 'Alle Bezirke frei']], frei, (x) => { frei = x; zeig(); }), el('p', { className: 'unter' }, frei ? 'Alle Teams sind dann leer. Leitungen und Helfer tragen sich neu ein.' : 'Leitungen und Helfer bleiben in ihren Bezirken.')); zeig();
      frage('Neue Saison beginnen?', [satz(`Aus ${lesbar(S.n)} wird ${lesbar(n)}, für alle Bezirke auf einmal.`), frueh ? satz(`Nach dem Kalender läuft noch ${lesbar(S.n)}. Bitte erst wechseln, wenn alles verteilt und gemeldet ist.`, 'hinweis') : null,
        folgen(punkt('ab', '✓', el('b', {}, 'Wird abgelegt: '), 'Kisten, Stunden und Fortschritt jedes Bezirks'), punkt('weg', '✕', el('b', {}, 'Beginnt leer: '), 'Häkchen und Verlauf, samt den Namen darin'), punkt('bleibt', '=', el('b', {}, 'Bleibt: '), 'Problemstellen, Kommentare, Abschnitte, Konten und Sperren')), el('div', { className: 'feldname' }, 'Teams'), art,
        el('div', { className: 'zaehler' }, regler('Rollen je Kiste', je, { max: 200 }, () => 'in der neuen Saison', (x) => { je = x; }).e), leise('Zwei Wochen lang lässt sich der Wechsel zurücknehmen.')], 'blau', `Saison ${lesbar(n)} beginnen`, () => wechsle(frei, je || S.je));
    }
    async function wechsle(frei, je) {
      await verein().hole(true); await hole(); if (!(await sende())) throw new Error('netz'); const S = lauf(), n = danach(S.n), { leitung, rechte } = verein().teams(), t = { 'saison/jetzt': { n, ab: K.JETZT, je, t: K.JETZT, von: ich(), war: { n: S.n, ab: S.ab, je: S.je, ...(frei ? { leitung, rechte } : {}) } } };
      for (const [b] of TEAMS) {
        const m = mengen(b), f = verein().fort(b), q = { ...(m.n ? { r: m.k * S.je, h: m.h, t: tage(liste(b)) } : {}), ...(f && f.e ? { e: f.e, g: f.g } : {}) }; if (Object.keys(q).length) t[`jahre/${S.n}/${b}`] = q;
        if (frei) { if (leitung[b]) t['leitung/' + b] = null; for (const u of Object.keys(rechte[b] || {})) t[`rechte/${b}/${u}`] = null; }
      }
      await K.aendere(t); await verein().hole(true); await hole(); zu(); H.alle(); melde(`Saison ${lesbar(n)} hat begonnen. Alle Karten sind wieder leer.`, ['Rückgängig', rueckBlatt], 20000);
    }
    function rueckBlatt() {
      const S = lauf(), n = TEAMS.reduce((x, [b]) => x + liste(b).length, 0); if (!S || !S.war) { saisonBlatt(); return; }
      frage(`Zurück zur Saison ${lesbar(S.war.n)}?`, [satz(`Alle Häkchen und Einsätze von ${lesbar(S.war.n)} sind dann wieder da${S.war.leitung || S.war.rechte ? ', die Teams von damals auch' : ''}. Was seit dem Wechsel abgehakt wurde, zählt mit.`), n ? satz(`In der neuen Saison ${n === 1 ? 'ist schon 1 Einsatz gemeldet. Er geht' : `sind schon ${n} Einsätze gemeldet. Sie gehen`} dabei verloren.`, 'hinweis') : null], 'blau', `Ja, zurück zu ${lesbar(S.war.n)}`, async () => {
        await verein().hole(true); const { n: neu, war } = lauf() || {}; if (!war) { saisonBlatt(); return; } const da = verein().mitglied, t = { 'saison/jetzt': { n: war.n, ab: war.ab, je: war.je, t: K.JETZT, von: ich() }, ['jahre/' + war.n]: null, ['einsatz/' + neu]: null };
        for (const b in war.leitung || {}) if (da(war.leitung[b])) t['leitung/' + b] = war.leitung[b]; for (const b in war.rechte || {}) for (const u in war.rechte[b]) if (da(u)) t[`rechte/${b}/${u}`] = war.rechte[b][u];
        await K.aendere(t); await verein().hole(true); await hole(); saisonBlatt(); melde(`Es läuft wieder die Saison ${lesbar(war.n)}.`);
      });
    }

    // ---------------------------------------------------------------- Erinnerung auf der Karte: selbst etwas abgehakt, aber für den Tag hat noch niemand Kisten gemeldet. Einmal am Tag, und erst, wenn seit einer Viertelstunde Ruhe ist.
    let fragt = false;
    async function erinnere() {
      if (fragt || !lauf() || !verein().darf(BEZIRK) || !H.frei()) return; const tage = [tagVon(Date.now()), gestern(Date.now())], faellig = () => tage.find((d) => { const a = H.abgehakt(d, true); return a && a.w >= 20 && GS.jetzt() - a.bis > 900 && (C.er[BEZIRK] || '') < d && !liste(BEZIRK).some((e) => e.d === d); });
      if (!faellig()) return; fragt = true; try { await hole(); } finally { fragt = false; } const d = faellig(); if (!d || !H.frei()) return; C.er = { ...C.er, [BEZIRK]: d }; sichern();
      const a = H.abgehakt(d); melde(`${d === tage[0] ? 'Heute' : 'Gestern'} sind ${GS.zahl(a.w)} Wohneinheiten abgehakt. Wie viele Kisten waren es?`, ['Melden', () => formular(BEZIRK, { d })], 25000);
    }

    return { wahl, folgen, punkt, marke, hole, team, karte, mengen, meldeTaste, formular, saisonBlatt, ablauf: ablaufBlatt, erinnere, offen: () => C.aus.length > 0, raeume: () => { C = LEER(); merke(ORT, null); } };
  }, RECHNEN);
})(typeof window !== 'undefined' ? window : globalThis);
