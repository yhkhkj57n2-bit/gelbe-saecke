// Verlauf: wer hat wann was erledigt, wieder geöffnet oder an Problemstellen und Abschnitten geändert?
// Der Stand (logik.js) kennt je Haus nur die letzte Angabe. Hier kommt jede Änderung als eigener Eintrag dazu, der sich nicht mehr ändert.
// Oben der Rechenteil, auch für Node (Tests); unten die Oberfläche und der Abgleich mit der Datenbank, Anschlüsse H aus app.js.
//
// Eintrag {id, z, von, d}: z = Zeit wie im Stand, von = Kurzkennung (leer: aus der Zeit vor den Konten), d = Text (JSON) mit
//   a   1 erledigt | 0 wieder offen | 'p' Problemstelle | 'e' Abschnitte
//   h   Häuser je Straße [["Straße", "1-8,12"]]; bei 0 samt dem, was vorher galt: "Zeit*wer:1-8", damit sich alles wiederherstellen lässt
//   g   1 = alle Häkchen auf einmal, 2 = ganzer Bezirk gemeldet (Papierkarte)          r   Einträge, die damit zurückgenommen werden
//   s, w, v, k   Problemstelle: Schlüssel, was (siehe WAS), vorherige Werte {n, u, w}, Kommentar
//   i   Abschnitte [[Schlüssel, vorherige Häuser | 0, Zeit]]
(function (g) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports, GS = NODE ? require('./logik.js') : g.GS, { gleich } = GS;
  const KURZ = 120, PAUSE = 600;                                          // Sekunden: so schnell zurückgenommen zählt nicht; so lange Pause, dann beginnt in der Liste eine neue Zeile
  const WAS = { neu: 'neue Problemstelle', umriss: 'neu eingekreist', name: 'umbenannt', grund: 'zurück zur Grundkarte', weg: 'entfernt', da: 'wieder eingeblendet', wort: 'neuer Kommentar', wortweg: 'Kommentar gelöscht' };

  // --- Was hat sich zwischen vor und stand geändert? -> Einträge [{z, d}]. Alle Häuser einer Änderung bekommen dieselbe Zeit, daran gehören Eintrag und Stand zusammen.
  function buchen(vor, stand, D, { g: ganz, r = [] } = {}) {
    GS.einheiten(D); const aus = [], dazu = (o, z) => aus.push({ z, d: JSON.stringify({ ...o, ...(ganz ? { g: ganz === 2 ? 2 : 1 } : {}), ...(r.length ? { r } : {}) }) });
    const text = (l, werte) => GS.nachStrassen(l).map(([s, n]) => { const m = new Map(); for (const x of n) { const v = werte && werte[s + '|' + x], k = v ? v[1].toString(36) + (v[2] ? '*' + v[2] : '') + ':' : ''; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [s, [...m].map(([k, x]) => k + GS.nummernText(D.str.get(s), x)).join(' ')]; });
    const neu = Object.keys(stand.h).filter((k) => D.nach.has(k) && (vor.h[k] ? vor.h[k][0] : 0) !== stand.h[k][0]), z = neu.reduce((m, k) => Math.max(m, stand.h[k][1]), 0); for (const k of neu) stand.h[k][1] = z;
    for (const a of [0, 1]) { const l = neu.filter((k) => stand.h[k][0] === a); if (l.length) dazu({ a, h: text(l, a ? null : vor.h) }, z); }
    for (const s in stand.p) {
      const x = vor.p[s] || {}, y = stand.p[s], w = [], v = {}, war = (f) => (x[f] ? x[f][0] : f === 'w' ? 0 : null), anders = ['n', 'u', 'w'].filter((f) => y[f] && !gleich(war(f), y[f][0])), o = { a: 'p', s, w };
      if (s[0] === 'n' && !war('u') && y.u && y.u[0]) w.push('neu');
      else {
        if (anders.includes('u')) { w.push(y.u[0] ? 'umriss' : 'grund'); v.u = war('u') ? war('u').map(GS.linieText) : 0; } if (anders.includes('n')) { if (y.n[0] !== null) w.push('name'); else if (!w.includes('grund')) w.push('grund'); v.n = war('n') === null ? 0 : war('n'); }
        if (anders.includes('w')) { w.push(y.w[0] ? 'weg' : 'da'); v.w = war('w'); }
      }
      for (const i in y.k || {}) { const alt = (x.k || {})[i]; if (!alt && !y.k[i][2]) { w.push('wort'); o.k = i; } else if (alt && !alt[2] && y.k[i][2]) w.push('wortweg'); }
      if (!w.length) continue; const t = Math.max(GS.jetzt(), ...anders.map((f) => y[f][1])); for (const f of anders) y[f][1] = t; if (Object.keys(v).length) o.v = v; dazu(o, t);
    }
    const ab = Object.keys(stand.a).filter((i) => !gleich(vor.a[i] ? vor.a[i][0] : null, stand.a[i][0]));
    if (ab.length) { const war = (i) => (vor.a[i] && vor.a[i][0] ? vor.a[i][0].filter((k) => D.nach.has(k)) : null), alle = new Set(ab.flatMap((i) => [...(war(i) || []), ...(stand.a[i][0] || [])]).filter((k) => D.nach.has(k))); dazu({ a: 'e', i: ab.map((i) => [i, war(i) ? text(war(i)) : 0, stand.a[i][1]]), h: text([...alle]) }, GS.jetzt()); }
    return aus;
  }

  // --- Eintrag prüfen und aufschlüsseln; null, wenn er nicht zu dieser Karte passt. Kommt von anderen, also streng. e = Häuser (laufende Nummern), vor = was vorher galt {Haus: [Zeit, wer]}
  const KENNUNG = /^[0-9a-z]{6,20}$/, WER = /^[0-9A-Za-z_-]{6}$/;
  function lies(q, D) {
    try {
      const j = JSON.parse(q.d), liste = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []), x = { id: q.id, z: q.z, von: WER.test(q.von) ? q.von : '', a: j.a, g: j.g === 2 ? 2 : !!j.g, r: liste(j.r, 300).filter((i) => KENNUNG.test(i)), e: [], vor: new Map() }; GS.einheiten(D);
      if (!Number.isInteger(x.z) || x.z < 0 || x.z > 4e9 || ![0, 1, 'p', 'e'].includes(x.a)) return null; x.z = Math.min(x.z, GS.jetzt() + 90000);
      const haeuser = (h, f) => { for (const [s, t] of liste(h, 500)) { const alle = D.str.get(s); if (alle) for (const w of String(t).split(' ')) { const m = /^(?:([0-9a-z]{1,7})(?:\*([0-9A-Za-z_-]{6}))?:)?([\d,=-]+)$/.exec(w); if (!m) throw new Error('Häuser'); for (const n of GS.textNummern(alle, m[3])) f(D.nach.get(s + '|' + n), m); } } };
      const da = new Set(); haeuser(j.h, (i, m) => { da.add(i); if (m[1]) x.vor.set(i, [parseInt(m[1], 36), m[2] || '']); }); x.e = [...da].sort((a, b) => a - b);
      if (x.a === 'p') {
        if (!/^(\d{1,3}|n[0-9a-z]{1,12})$/.test(j.s)) return null; x.s = j.s; x.w = liste(j.w, 20).filter((w) => Object.hasOwn(WAS, w)); x.k = /^[0-9a-z]{1,16}$/.test(j.k) ? j.k : ''; if (!x.w.length) return null; const v = j.v || {}; x.v = {};
        if (v.w !== undefined) x.v.w = v.w ? 1 : 0; if (v.n !== undefined) x.v.n = v.n === 0 ? null : GS.sauber(String(v.n), 60); if (v.u !== undefined) x.v.u = v.u === 0 ? null : liste(v.u, 6).map((l) => GS.textLinie(String(l)));
      } else if (x.a === 'e') x.i = liste(j.i, 300).filter(([i, , t]) => /^a[0-9a-z]{4,14}$/.test(i) && Number.isInteger(t)).map(([i, l, t]) => { const k = []; if (l) haeuser(l, (n) => k.push(D.e[n].k)); return [i, l ? k : null, t]; });
      else if (!x.e.length) return null;
      return x;
    } catch (e) { return null; }
  }

  // --- Die Reihe aller Einträge, älteste zuerst. Häkchen, zu denen es keinen Eintrag gibt (von früher, aus einem Link, aus dem bisherigen Team), kommen aus dem Stand dazu (alt).
  // Was dieselbe Person gleich wieder zurückgenommen hat, fällt weg. letzter: je Haus der Eintrag, der dort zuletzt etwas geändert hat
  function reihe(eintraege, stand, D) {
    const E = GS.einheiten(D), l = eintraege.map((q) => lies(q, D)).filter(Boolean), nachId = new Map(l.map((x) => [x.id, x])), still = new Set(), kern = (m) => m.flatMap((x) => (x.a === 'p' ? [x.s] : x.a === 'e' ? x.i.map((i) => i[0]) : x.e)).sort().join();
    const ruck = new Map(); for (const x of l) if (x.r.length) { const k = x.von + x.z + x.r.join(); ruck.set(k, [...(ruck.get(k) || []), x]); }
    for (const m of [...ruck.values()].sort((a, b) => b[0].z - a[0].z)) { const w = m[0].r.map((i) => nachId.get(i)); if (!m.some((x) => still.has(x)) && w.every((y) => y && !still.has(y) && y.von === m[0].von && m[0].z - y.z <= KURZ && m[0].z >= y.z) && kern(w) === kern(m)) for (const x of [...w, ...m]) still.add(x); }
    const belegt = new Set(), ohne = new Map(); for (const x of l) if (x.a === 0 || x.a === 1) for (const i of x.e) belegt.add(`${i} ${x.z} ${x.a}`);
    for (const e of E) { const v = stand.h[e.k]; if (!v || belegt.has(`${e.i} ${v[1]} ${v[0]}`)) continue; const k = `s${v[0]}${v[1].toString(36)}${v[2] ? '*' + v[2] : ''}`; if (!ohne.has(k)) ohne.set(k, { id: k, z: v[1], von: v[2] || '', a: v[0], r: [], e: [], vor: new Map(), alt: true }); ohne.get(k).e.push(e.i); }
    const alle = [...l.filter((x) => !still.has(x)), ...ohne.values()].sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)), letzter = new Map(); for (const x of alle) if (x.a === 0 || x.a === 1) for (const i of x.e) letzter.set(i, x);
    return { alle, letzter };
  }

  // --- Für die Liste: Wer eine Straße in mehreren Schritten erledigt, bekommt dafür eine Zeile. Neueste zuerst.
  const tag = (z) => new Date(GS.START + z * 1000).toDateString(), vereint = (teile) => ({ ...teile[teile.length - 1], id: teile.map((x) => x.id).join(), ab: teile[0].z, teile, e: [...new Set(teile.flatMap((x) => x.e))].sort((a, b) => a - b), vor: new Map(teile.flatMap((x) => [...x.vor])) });
  function gruppen(l, D) {
    const aus = []; let offen = []; const str = (x) => x.e.map((i) => D.e[i].s);
    for (const x of l) {
      const haus = x.a === 0 || x.a === 1, e = new Set(x.e), s = new Set(str(x)), passt = (q) => q[0].a === x.a && q[0].von === x.von && !!q[0].alt === !!x.alt && x.z - q[q.length - 1].z <= PAUSE && tag(q[0].z) === tag(x.z) && !q.some((y) => y.e.some((i) => e.has(i))) && q.some((y) => str(y).some((n) => s.has(n)));
      offen = offen.filter((q) => x.z - q[q.length - 1].z <= PAUSE); const q = haus && !x.g && !x.r.length && offen.find(passt); if (q) q.push(x); else aus.push([x]);
      if (haus) offen = offen.filter((y) => y === q || !y.some((w) => w.e.some((i) => e.has(i)))); if (haus && !q && !x.g && !x.r.length) offen.push(aus[aus.length - 1]);      // danach ging hier etwas anderes weiter: diese Zeile ist fertig
    }
    return aus.map(vereint).sort((a, b) => b.z - a.z || (a.id < b.id ? 1 : -1));
  }

  // --- Zurücknehmen: nur, was seitdem niemand geändert hat. -> {n: wie viele Häuser, vor, nach} für GS.zuruecknehmen oder null, wenn nichts mehr übrig ist. ich: Kurzkennung für Häkchen, deren Name fehlt
  function zurueck(x, { letzter }, stand, D, ich) {
    const teile = new Set(x.teile || [x]), vor = GS.leer(), nach = GS.leer(), wer = ich ? [ich] : []; let n = 0;
    if (x.a === 0 || x.a === 1) for (const i of x.e) { const k = D.e[i].k, v = x.vor.get(i); if (!teile.has(letzter.get(i)) || GS.da(stand, D.e[i]) !== !!x.a) continue; n++; nach.h[k] = [x.a, 0]; vor.h[k] = x.a ? [0, 0, ...wer] : [1, 0, ...(v && v[1] ? [v[1]] : wer)]; }
    else if (x.a === 'p') { const q = stand.p[x.s] || {}, u = { k: {} }, v = { k: {} }; for (const f in x.v) if (q[f] && q[f][1] === x.z) { n++; v[f] = q[f]; u[f] = [x.v[f], 0]; } if (x.w.some((w) => w === 'da')) n = 0; vor.p[x.s] = u; nach.p[x.s] = v; }
    else for (const [i, l, t] of x.i) { if (!stand.a[i] || stand.a[i][1] !== t) return null; n++; vor.a[i] = [l, 0]; nach.a[i] = stand.a[i]; }
    return n ? { n, vor, nach } : null;
  }

  // --- Worte. ort: „Marienstraße 3 bis 28“, „Magazinplatz, Rundholzweg“; ganze Straßen ohne Nummern
  const nummern = (D, s, l) => GS.spanne(D, s, l.filter((i) => D.e[i].s === s).map((i) => D.e[i].n).sort((a, b) => a - b)), strassen = (D, l) => { const m = new Map(); for (const i of l) m.set(D.e[i].s, (m.get(D.e[i].s) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map((q) => q[0]); };
  const namen = (D, l) => { const s = strassen(D, l); return s.length < 4 ? s.join(', ') : `${s.slice(0, 2).join(', ')} und ${s.length - 2} weitere`; };
  function ort(D, l) {
    const s = strassen(D, l); return s.length > 2 ? namen(D, l) : s.map((x) => { const n = l.filter((i) => D.e[i].s === x).length; if (n === D.str.get(x).length) return x; const t = nummern(D, x, l).replace(/^Nr\. /, ''); return t.length > 28 ? `${x}, ${n} Häuser` : `${x} ${t}`; }).join(', ');
  }
  const menge = (D, l) => { const w = l.reduce((s, i) => s + D.e[i].w, 0); return w ? `${GS.zahl(w)} Wohneinheit${w === 1 ? '' : 'en'}` : l.length === 1 ? '1 Haus' : `${l.length} Häuser`; };
  // name(s): Name einer Problemstelle
  function titel(D, x, name) {
    if (x.a === 'p') return `${name(x.s)}: ${x.w.map((w) => WAS[w]).join(', ')}`; if (x.a === 'e') return `${ort(D, x.e)}: Abschnitt geändert`;
    if (x.g === 2) return x.a ? `Ganzer Bezirk ${x.r.length ? 'wieder ' : ''}als erledigt gemeldet` : 'Ganzer Bezirk: Meldung zurückgenommen';
    return x.g ? `Alle Häkchen ${x.a ? 'wiederhergestellt' : 'gelöscht'}` : ort(D, x.e) + (x.a ? (x.r.length ? ' wiederhergestellt' : '') : ' wieder offen');
  }

  if (NODE) { module.exports = { KURZ, PAUSE, WAS, buchen, lies, reihe, gruppen, zurueck, strassen, nummern, namen, ort, menge, titel, tag }; return; }

  // ================================================================ Oberfläche und Abgleich
  // H: Bausteine und Anschlüsse aus app.js. art() 'eigen': Der Verlauf bleibt auf diesem Handy, sonst liegt er in der Datenbank unter verlauf/<bezirk>.
  g.VERLAUF = function (H) {
    const K = g.KONTO, { D, BEZIRK, el, taste, satz, leise, blatt, waehle, merke } = H, HOECHSTENS = 1500, PFAD = 'verlauf/' + BEZIRK, SPAETER = 600000;
    const ablage = () => `gelbe-saecke/${BEZIRK}/2${H.art() === 'eigen' ? '' : '/verein'}/verlauf`, hausliste = (x) => x.e.map((i) => D.e[i]);

    // ---------------------------------------------------------------- Ablage auf dem Handy: e = Einträge {id: {z, von, d, t}}, neu = noch nicht in der Datenbank, bis = Eingangszeit des neuesten von dort
    let V, liste = null, faellig = true, arbeit = null, gesperrt = 0, regelnFehlen = false;
    function lade() {
      V = { e: new Map(), neu: new Set(), bis: 0 }; liste = null; faellig = true; gesperrt = 0; regelnFehlen = false;
      try { const j = JSON.parse(merke(ablage())); for (const [id, z, von, d, t] of j.e) V.e.set(id, { id, z, von, d, t }); V.neu = new Set(j.neu.filter((id) => V.e.has(id))); V.bis = j.bis || 0; } catch (e) { /* noch keiner da */ }
    }
    function sichern() {
      if (V.e.size > HOECHSTENS) for (const q of [...V.e.values()].sort((a, b) => a.z - b.z).slice(0, V.e.size - HOECHSTENS)) if (!V.neu.has(q.id)) V.e.delete(q.id);
      liste = null; merke(ablage(), JSON.stringify({ v: 1, e: [...V.e.values()].map((q) => [q.id, q.z, q.von, q.d, q.t || 0]), neu: [...V.neu], bis: V.bis }));
    }
    const alles = () => (liste = liste || reihe([...V.e.values()].filter((q) => q.z >= GS.beginn()), H.stand(), D));      // nur diese Saison
    // Nach jeder Änderung am Stand, aufgerufen von tat() in app.js. -> Kennungen der neuen Einträge
    function buche(vor, opt) {
      const mit = H.art() === 'bearbeiten', l = buchen(vor, H.stand(), D, opt).map((q) => ({ id: q.z.toString(36).padStart(7, '0') + GS.zufall(), von: mit ? H.verein().kurz() : '', ...q }));
      for (const q of l) { V.e.set(q.id, q); if (mit) V.neu.add(q.id); } if (l.length) sichern(); return l.map((q) => q.id);
    }

    // ---------------------------------------------------------------- Datenbank: eigene Einträge hin, neue von dort. Ein Fehler hier hält den Abgleich des Standes nie auf.
    const schicke = async (ids) => { const t = {}; for (const id of ids) { const q = V.e.get(id); t[`${PFAD}/${id}`] = { t: K.JETZT, z: q.z, von: q.von, d: q.d }; } const W = V; await K.aendere(t); for (const id of ids) W.neu.delete(id); if (W === V) sichern(); };
    async function sende() {
      while (H.art() === 'bearbeiten' && V.neu.size && Date.now() >= gesperrt) {
        const l = [...V.neu].slice(0, 50); try { await schicke(l); continue; } catch (e) { if (e.message !== 'verboten') throw e; }
        // Abgelehnt: Stehen in Firebase noch die Regeln ohne Verlauf? Dann heben wir alles auf. Sonst einzeln, damit nicht einer alle aufhält.
        try { await K.lies(PFAD + '?orderBy="$key"&limitToFirst=1'); regelnFehlen = false; } catch (e) { if (e.message === 'verboten') { regelnFehlen = true; gesperrt = Date.now() + SPAETER; } throw e; }
        let gut = 0; const schlecht = []; for (const id of l) try { await schicke([id]); gut++; } catch (e) { if (e.message !== 'verboten') throw e; schlecht.push(id); if (!gut && schlecht.length > 2) break; }
        if (!gut) { gesperrt = Date.now() + 60000; return; } for (const id of schlecht) V.neu.delete(id); sichern();
      }
    }
    async function hole() {
      await sende(); const W = V, zeiten = (o) => Object.values(o || {}).map((q) => q.t).filter((t) => typeof t === 'number'), vorher = [...W.e.keys()].sort().join(), gesandt = new Set([...W.e.values()].filter((q) => !q.t && !W.neu.has(q.id)).map((q) => q.id));      // gesandt: eigene, die schon dort sind, aber noch ohne Eingangszeit
      // Neues seit dem letzten Mal; dazu der älteste, der noch da ist: Was davor liegt, ist gelöscht worden (von der Leitung nach der Aktion oder nach einem Saisonwechsel)
      const [l, erster] = await Promise.all([K.lies(`${PFAD}?orderBy="t"&${W.bis ? 'startAt=' + W.bis : 'limitToLast=' + HOECHSTENS}`), K.lies(`${PFAD}?orderBy="t"&limitToFirst=1`)]); regelnFehlen = false; if (W !== V) return;
      const ab = Math.min(Infinity, ...zeiten(erster)); for (const [id, q] of V.e) if (q.t ? q.t < ab : gesandt.has(id)) V.e.delete(id);      // was erst währenddessen hinausging, kommt beim nächsten Mal mit
      for (const id in l || {}) { const q = l[id]; if (!KENNUNG.test(id) || !q || typeof q.d !== 'string' || typeof q.t !== 'number') continue; V.e.set(id, { id, z: q.z, von: String(q.von), d: q.d, t: q.t }); V.neu.delete(id); V.bis = Math.max(V.bis, q.t); }
      if (!zeiten(erster).length) V.bis = 0; sichern(); if ([...V.e.keys()].sort().join() !== vorher) H.frischen();
    }
    // sofort: auch wenn sich am Stand nichts getan hat (Reiter geöffnet)
    function gleiche(sofort) {
      if (H.art() === 'eigen') return Promise.resolve(); if (sofort) { faellig = true; gesperrt = 0; } if (arbeit) return arbeit; if (Date.now() < gesperrt || !(faellig || V.neu.size)) return Promise.resolve(); faellig = false;
      arbeit = hole().catch((e) => { faellig = true; if (e.message === 'verboten') { regelnFehlen = true; gesperrt = Date.now() + SPAETER; } }).finally(() => { arbeit = null; }); return arbeit;
    }
    // Nach der Aktion: ganz leeren. Ohne die neuen Regeln gibt es in der Datenbank noch keinen.
    async function leeren() { if (H.art() === 'bearbeiten') await K.loesche(PFAD).catch((e) => { if (e.message !== 'verboten' || !regelnFehlen) throw e; }); V.e.clear(); V.neu.clear(); V.bis = 0; sichern(); }

    // ---------------------------------------------------------------- Worte und Zeilen
    const nameVon = (kurz) => (!kurz ? '' : H.verein().werIst(kurz) || 'früheres Mitglied'), und = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1]), uhr = (z) => GS.zeit(z).slice(8).replace(' Uhr', ''), stelle = (s) => (H.problem(s) || { name: 'Problemstelle' }).name;
    // von(x): „von Lena, heute 10:31 Uhr“, ohne Namen „heute 10:31 Uhr“ oder „am 24.12., 10:31 Uhr“
    const von = (x, wann = GS.wann(x.z)) => (nameVon(x.von) ? `von ${nameVon(x.von)}, ${wann}` : (/^\d/.test(wann) ? 'am ' : '') + wann), zeitraum = (x) => (x.teile && uhr(x.ab) !== uhr(x.z) ? GS.wann(x.ab).replace(' Uhr', '') + ` bis ${uhr(x.z)} Uhr` : GS.wann(x.z));
    const haus = (x) => x.a === 0 || x.a === 1, entfernt = (x) => x.a === 0 || x.a === 'p' && x.w.some((w) => w === 'weg' || w === 'wortweg');
    const ZEICHEN = { 1: ['gut', 'erledigt', '✓'], 0: ['auf', 'wieder offen', ''], p: ['rote', 'Problemstelle', '!'], e: ['blaue', 'Abschnitt', '≡'] };
    const zeile = (x, kopf, klein, tun) => { const [k, t, z] = ZEICHEN[x.a]; return el('li', {}, el('button', { type: 'button', onclick: tun }, el('i', { className: 'z ' + k, role: 'img', 'aria-label': t }, z), el('span', {}, el('b', {}, kopf), el('small', {}, klein)))); };
    // Vorher erledigt von …: aus dem Eintrag selbst, sonst aus der Reihe davor
    function vorher(x) {
      let l = [...x.vor.values()]; if (!l.length && x.a === 0) { const s = new Set(x.e), r = alles().alle, i = r.findIndex((y) => y.id === (x.teile || [x])[0].id), y = r.slice(0, Math.max(0, i)).reverse().find((q) => haus(q) && q.e.some((e) => s.has(e))); if (y && y.a === 1) l = [[y.z, y.von]]; }
      if (!l.length) return ''; l.sort((a, b) => b[0] - a[0]); const n = und([...new Set(l.map((q) => nameVon(q[1])).filter(Boolean))]), mehrmals = new Set(l.map((q) => q[0])).size > 1; return `Vorher erledigt ${n ? `von ${n}, ` : ''}${mehrmals ? 'zuletzt ' : ''}${GS.wann(l[0][0])}`;
    }

    // ---------------------------------------------------------------- Reiter „Verlauf“
    let filter = 'alles', person = '', seiten = 1;
    function reiter(still) {
      if (!still) { seiten = 1; gleiche(true); } waehle(null); const { alle } = alles(), eigen = H.art() === 'eigen', leute = [...new Set(alle.map((x) => x.von).filter(Boolean))].map((k) => [k, nameVon(k)]).sort((a, b) => a[1].localeCompare(b[1], 'de')); if (person && !leute.some((q) => q[0] === person)) person = '';
      const passt = (x) => (filter === 'alles' || (filter === 'weg' ? entfernt(x) : x.a === 1)) && (!person || x.von === person), gr = gruppen(alle, D).filter(passt), zeigen = gr.slice(0, seiten * 60), i = [];
      if (alle.length) i.push(el('div', { className: 'filter' }, el('div', { className: 'wahl', role: 'radiogroup', 'aria-label': 'Was anzeigen?' }, [['alles', 'Alles'], ['fertig', 'Erledigt'], ['weg', 'Entfernt']].map(([k, t]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(filter === k), className: filter === k ? 'an' : '', onclick: () => { filter = k; reiter(true); } }, t))),
        leute.length > 1 ? el('select', { className: 'leute', 'aria-label': 'Von wem?', onchange: (e) => { person = e.target.value; e.target.blur(); reiter(true); } }, el('option', { value: '' }, 'Alle'), leute.map(([k, n]) => el('option', { value: k, selected: k === person }, n))) : null));
      // Je Tag: was an diesem Tag dazugekommen und am Abend noch erledigt war
      const tage = new Map(); for (const x of zeigen) { const k = tag(x.z); if (!tage.has(k)) tage.set(k, []); tage.get(k).push(x); }
      const dazu = (k) => { const neu = new Set(), zuletzt = new Map(); for (const x of alle) if (haus(x) && tag(x.z) === k) for (const e of x.e) { if (x.a && !x.r.length) neu.add(e); zuletzt.set(e, x.a); } return [...neu].filter((e) => zuletzt.get(e)); };
      for (const [k, l] of tage) { const d = filter === 'weg' || person ? [] : dazu(k), h = GS.wann(l[0].z).split(' ')[0]; i.push(el('h3', { className: 'tag' }, /^(heute|gestern)$/.test(h) ? h[0].toUpperCase() + h.slice(1) : new Date(GS.START + l[0].z * 1000).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), d.length ? el('small', {}, menge(D, d) + ' dazu') : null),
        el('ul', { className: 'liste' }, l.map((x) => zeile(x, titel(D, x, stelle), [[nameVon(x.von), uhr(x.ab) === uhr(x.z) ? uhr(x.z) : `${uhr(x.ab)} bis ${uhr(x.z)}`].filter(Boolean).join(', '), haus(x) ? menge(D, x.e) : ''].filter(Boolean).join(' · '), () => eintrag(x.id))))); }
      if (!gr.length) i.push(satz(alle.length ? 'Dazu gibt es keinen Eintrag.' : 'Noch nichts erledigt oder geändert.')); if (gr.length > zeigen.length) i.push(taste('rand flach', 'Ältere anzeigen', () => { seiten++; reiter(true); })); if (gr.length) i.push(leise('Eintrag antippen zeigt ihn auf der Karte.'));
      if (regelnFehlen) i.push(leise('Der gemeinsame Verlauf ist noch nicht eingeschaltet. Bis dahin steht hier der letzte Stand je Haus und was Du selbst geändert hast.' + (H.verein().verwalter() ? ' In der Firebase-Konsole fehlen noch die neuen Regeln.' : '')));
      if (eigen) i.push(leise('Hier steht, was auf diesem Handy eingetragen wurde.')); else if (alle.some((x) => !x.von)) i.push(leise('Ohne Namen: von früher, ohne Konto eingetragen oder der Name ist gelöscht.'));
      blatt(H.hierIn('Verlauf'), i, { hoch: true, art: 'verlauf', still, neu: () => reiter(true) });
    }

    // ---------------------------------------------------------------- Ein Eintrag: Häuser auf der Karte, was war vorher, Wiederherstellen
    function eintrag(id, zurueckZu, still) {
      const ids = new Set(id.split(',')), teile = alles().alle.filter((x) => ids.has(x.id)); if (!teile.length) { (zurueckZu || reiter)(true); return; }
      const x = vereint(teile), i = [], meins = H.art() === 'bearbeiten' && x.von === H.verein().kurz(), darf = H.darf() && (!x.g || H.chef() || x.g === 2 && meins), weg = zurueck(x, alles(), H.stand(), D, H.art() === 'bearbeiten' ? H.verein().kurz() : ''), nochmal = (w) => eintrag(w, () => eintrag(id, zurueckZu, true));
      if (haus(x)) {
        const s = strassen(D, x.e), leer = x.g && !x.a; if (!leer) i.push(leise([x.g ? '' : s.length > 1 ? s.slice(0, 8).map((n) => n + ' ' + nummern(D, n, x.e)).join('; ') + (s.length > 8 ? ` und ${s.length - 8} weitere Straßen` : '') : nummern(D, s[0], x.e), menge(D, x.e)].filter(Boolean).join(' · ')));
        i.push(x.a ? satz(`✓ ${x.r.length ? 'Wiederhergestellt' : 'Erledigt'} ${von(x, zeitraum(x))}`, 'fertig') : el('p', {}, el('b', { className: 'wieder' }, x.g === 2 ? 'Zurückgenommen' : x.g ? 'Alles wieder offen' : 'Wieder offen'), `, ${von(x, zeitraum(x))}`)); const v = leer && x.g === 2 ? `${menge(D, x.e)} sind dadurch wieder offen.` : leer ? `Davor waren ${menge(D, x.e)} erledigt.${weg ? ' Was seitdem neu abgehakt wurde, bleibt.' : ''}` : x.a ? '' : vorher(x); if (v) i.push(leise(v));
        if (!weg || weg.n < x.e.length && !leer) {                                  // danach ging es weiter: zeigen, womit
          const s2 = new Set(x.e), danach = new Map(); for (const [e, y] of alles().letzter) if (s2.has(e) && !teile.includes(y)) danach.set(y, [...(danach.get(y) || []), e]); const l = [...danach].sort((a, b) => b[0].z - a[0].z);
          i.push(leise(weg ? `Bei ${menge(D, l.flatMap((q) => q[1]))} hat sich danach noch etwas geändert. Das bleibt, wie es ist.` : l.length ? 'Danach hat sich hier wieder etwas geändert:' : 'In der Karte steht es gerade anders.')); if (!weg && l.length) i.push(el('ul', { className: 'liste' }, l.slice(0, 4).map(([y, e]) => zeile(y, titel(D, { ...y, e }, stelle), [nameVon(y.von), GS.wann(y.z)].filter(Boolean).join(', '), () => nochmal(y.id)))));
        }
        if (weg && darf) i.push(x.a ? taste('rand', x.g === 2 ? 'Meldung zurücknehmen' : 'Doch noch offen', () => nimmZurueck(x, weg)) : taste('gruen', 'Wiederherstellen', () => nimmZurueck(x, weg))); else if (weg && x.g && H.darf()) i.push(leise(x.g === 2 ? 'Zurücknehmen kann das nur, wer es gemeldet hat, oder die Leitung.' : 'Wiederherstellen kann das nur die Leitung.'));
        if (teile.length > 1) i.push(el('h3', {}, `In ${teile.length} Schritten`), el('ul', { className: 'liste' }, [...teile].reverse().map((y) => zeile(y, ort(D, y.e), `${uhr(y.z)} · ${menge(D, y.e)}`, () => nochmal(y.id)))));
      } else {
        i.push(satz(`${x.a === 'e' ? 'Abschnitt geändert' : x.w.map((w, n) => (n ? WAS[w] : WAS[w][0].toUpperCase() + WAS[w].slice(1))).join(', ')}${nameVon(x.von) ? ', von ' + nameVon(x.von) : ''}, ${GS.wann(x.z)}`)); const p = x.a === 'p' && H.problem(x.s), k = p && x.k && p.kommentare.find((q) => q.id === x.k); if (k) i.push(satz(`„${k.text}“`));
        if (x.a === 'e') i.push(leise(s2text(x))); if (weg && darf) i.push(taste('gruen', x.a === 'e' ? 'Vorherige Einteilung wiederherstellen' : 'Wiederherstellen', () => nimmZurueck(x, weg))); if (p) i.push(taste('rand', 'Problemstelle ansehen', () => H.problemBlatt(x.s)));
      }
      i.push(taste('rand flach', zurueckZu ? '‹ Zurück' : '‹ Zurück zum Verlauf', () => (zurueckZu || reiter)(true))); if (x.a === 'p') H.markiere(x.s); else waehle(x.e.length ? hausliste(x) : null);
      blatt(x.a === 'p' ? stelle(x.s) : x.g ? titel(D, x) : namen(D, x.e), i, { art: 'eintrag', still, neu: () => eintrag(id, zurueckZu, true) });
      if (!still) { if (x.a === 'p') H.zeigeProblem(x.s); else H.zeigeHaeuser(x.e); }
    }
    const s2text = (x) => strassen(D, x.e).slice(0, 6).map((n) => n + ' ' + nummern(D, n, x.e)).join('; ');
    function nimmZurueck(x, weg) {
      const ids = (x.teile || [x]).map((y) => y.id), z = H.tat(() => GS.zuruecknehmen(weg.vor, weg.nach, H.stand()), { r: ids, g: x.g }); H.zu(); H.melde(haus(x) ? (x.g && x.a ? `Zurückgenommen: ${GS.zahl(weg.n)} Häuser sind wieder offen` : x.g ? `Wiederhergestellt: ${GS.zahl(weg.n)} Häuser sind wieder erledigt` : `${ort(D, x.e)} ${x.a ? 'ist wieder offen' : 'wiederhergestellt'}`) : 'Wiederhergestellt', ['Rückgängig', z], 10000);
    }

    // ---------------------------------------------------------------- Beim Antippen einer Straße oder eines Hauses: was ist hier schon passiert?
    // l = Häuser, zurueckZu: zeichnet das Blatt wieder, aus dem man kommt. null, wenn nichts zu sagen ist, was nicht schon oben im Blatt steht
    function hier(l, kopf, zurueckZu) {
      const s = new Set(l.map((e) => e.i)), gr = gruppen(alles().alle.filter((x) => haus(x) && x.e.some((i) => s.has(i))), D); if (!gr.length || gr.length === 1 && gr[0].a === 1) return null;
      const eine = new Set(l.map((e) => e.s)).size === 1, text = (x) => { const e = x.e.filter((i) => s.has(i)), was = x.a ? (x.r.length ? 'wiederhergestellt' : 'erledigt') : 'wieder offen'; if (x.g) return titel(D, x); return e.length === s.size ? was[0].toUpperCase() + was.slice(1) : `${eine ? nummern(D, D.e[e[0]].s, e) : ort(D, e)} ${was}`; };
      const ul = el('ul', { className: 'liste' }), fuelle = (n) => ul.replaceChildren(...gr.slice(0, n).map((x) => zeile(x, text(x), [nameVon(x.von), zeitraum(x)].filter(Boolean).join(', '), () => eintrag(x.id, zurueckZu)))); fuelle(3);
      const mehr = gr.length > 3 ? taste('rand flach', `Alle ${gr.length} Einträge`, () => { fuelle(gr.length); mehr.remove(); }) : null; return [el('h3', {}, kopf), ul, mehr];
    }
    // „Wieder offen, von Lena, heute 10:31 Uhr“, wenn hier zuletzt etwas geöffnet wurde und gerade nichts erledigt ist
    function wiederOffen(l) { const x = l.map((e) => alles().letzter.get(e.i)).filter(Boolean).sort((a, b) => b.z - a.z)[0]; return x && x.a === 0 ? el('p', {}, el('b', { className: 'wieder' }, 'Wieder offen'), `, ${von(x)}`) : null; }
    // „, von Lena, heute 10:31 Uhr“ zu einer entfernten Problemstelle
    function entferntVon(s) { const x = [...alles().alle].reverse().find((y) => y.a === 'p' && y.s === s && (y.w.includes('weg') || y.w.includes('da'))); return x && x.w.includes('weg') ? `, ${von(x)}` : ''; }

    // ---------------------------------------------------------------- Mit der Maus: kurz stehen bleiben zeigt dasselbe als Schild. Finger lösen das nicht aus.
    function schweben(map) {
      const d = document.getElementById('schwebe'), feld = map.getCanvasContainer(); let warte = 0; const weg = () => { clearTimeout(warte); d.hidden = true; };
      const zeige = (x, y) => {
        if (H.imModus()) { weg(); return; } const o = map.unproject([x, y]), t = H.treffer(o, 10), n = H.nebenan(o, t ? t.d : Infinity, 10);
        if (n) { if (!n.length) { weg(); return; } d.replaceChildren(el('b', {}, n[0]), n[1]); }      // in einem anderen Bezirk (stadt.js)
        else {
          const q = t && alles().letzter.get(t.e); if (!q) { weg(); return; } const e = D.e[t.e], v = q.a ? '' : vorher({ ...q, e: [t.e], teile: [q], vor: new Map(q.vor.has(t.e) ? [[t.e, q.vor.get(t.e)]] : []) });
          d.replaceChildren(el('b', {}, t.strasse ? ort(D, q.e.filter((i) => D.e[i].s === e.s)) : `${e.s} ${e.n}`), `${q.a ? (q.r.length ? 'Wiederhergestellt' : 'Erledigt') : 'Wieder offen'}${q.a ? ' ' : ', '}${von(q)}`, ...(v ? [el('br'), el('span', {}, v)] : []));
        }
        d.hidden = false;
        const b = d.offsetWidth, h = d.offsetHeight; d.style.left = Math.max(8, Math.min(innerWidth - b - 8, x + 16)) + 'px'; d.style.top = (y + 20 + h > innerHeight - 76 ? y - h - 12 : y + 20) + 'px';
      };
      feld.addEventListener('pointermove', (e) => { clearTimeout(warte); if (e.pointerType !== 'mouse' || e.buttons) { weg(); return; } const { clientX: x, clientY: y } = e; warte = setTimeout(() => zeige(x, y), d.hidden ? 200 : 50); });
      feld.addEventListener('pointerleave', weg); feld.addEventListener('pointerdown', weg); map.on('movestart', weg);
    }

    window.addEventListener('storage', (e) => { if (e.key === ablage() && e.newValue) { const f = faellig; lade(); faellig = f; H.frischen(); } }); lade();
    return { lade, buche, sende, gleiche, leeren, reiter, hier, wiederOffen, entferntVon, schweben, veraltet: () => { liste = null; }, faellig: () => { faellig = true; }, da: () => V.e.size > 0 };
  };
})(typeof window !== 'undefined' ? window : globalThis);
