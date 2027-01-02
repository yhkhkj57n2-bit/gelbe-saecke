// Regeln der Firebase-Datenbank: wer darf was lesen und ändern. Geprüft wird das in der Datenbank selbst, nicht nur in der Karte. Test: node test/regeln.js
// node firebase/regeln.js Ausgabedatei     schreibt den fertigen Text für die Firebase-Konsole und nennt den einmaligen Gründercode (beides nicht ins Repository legen)
//
// intern/kennwort, intern/probe    Vereinskennwort (sieht nur der Verwalter) und sein Prüfwert
// verwaltung/<Person>              true = Verwalter
// gesperrt/<Person>                true = vom Verwalter entfernt
// eintritt/<Person>                {t, k} letzter Versuch mit dem Vereinskennwort, nur der Prüfwert; höchstens einer alle 10 Sekunden
// zugang/<Person>                  true = das Vereinskennwort war richtig
// namen/<vorname klein>            gehört dieser Person; dadurch gibt es jeden Namen nur einmal
// mitglieder/<Person>              {name, seit, kann?}. Mehr nicht: Die Mailadresse kennt nur der Anmeldedienst, hier wird sie abgewiesen, auch als Name (kein @, kein Punkt, keine Ziffern). kann: fahrer, laeufer oder beides
//                                  Wer einen Bezirk leitet, kann sein Konto nicht löschen: Die Leitung gibt nur der Verwalter weiter.
// saison/jetzt                     {n, ab, je, t, von, war?} laufende Saison: n = Name (2026_27), ab = Beginn (was davor abgehakt wurde, zählt nicht mehr), je = Rollen je Kiste,
//                                  war = die vorherige samt Teams, solange sich der Wechsel zurücknehmen lässt
// leitung/<bezirk>                 die Person, die den Bezirk leitet, genau eine. Ist er frei, nimmt sich die Leitung, wer will; abnehmen und weitergeben kann sie nur der Verwalter
// rechte/<bezirk>/<Person>         bearbeiten = im Team. Das gibt und nimmt sich jeder selbst. Ohne Eintrag: lesen. (leitung, lesen und anfrage stammen von früher; leitung geht nur noch, bis die erste Saison angelegt ist)
// einsatz/<saison>/<bezirk>/<Kennung>   {t, d, k, p, h, von, g?, n?} ein gemeldeter Einsatz: d = Tag, k = Kisten, p = Helfer, h = Dauer in Stunden, g = geändert von, n = Notiz. Nur in der laufenden Saison
// jahre/<saison>/<bezirk>          {r, h, e, g, t} Summen früherer Saisons: Rollen, Arbeitsstunden, erledigte und alle Wohneinheiten; t = die einzelnen Einsätze „Tag,Kisten,Helfer,Stunden|…“. Alles ohne Namen
// sperre/<bezirk>                  {t, von, grund?} vom Verwalter gesperrter Bezirk: Lesen geht weiter, abhaken kann dort niemand, auch der Verwalter nicht. Aus dem Team herausgehen geht immer.
// stand/<bezirk>                   {t, von, d} Häkchen, Problemstellen, Kommentare, Abschnitte als ein Text
// verlauf/<bezirk>/<Kennung>       {t, z, von, d} ein Eintrag je Änderung: wer hat wann was erledigt, wieder geöffnet, geändert (verlauf.js). Kommt nur dazu, ändert sich nie;
//                                  von = erste sechs Zeichen der Person. Leeren kann ihn die Leitung, und nur als Ganzes; was aus einer früheren Saison stammt, löscht der Verwalter.
// fortschritt/<bezirk>             {t, e, g} erledigte und alle Wohneinheiten, für die Liste der Teams
// feedback/<Kennung>               {t, von, art, text, bezirk, geraet, karte, ok} Rückmeldung zur App. Schreiben darf jedes Mitglied, lesen, als erledigt markieren (ok) und löschen nur der Verwalter.
const { TEAMS } = require('../docs/programm/bezirke.js');
const wo = (p, wer = 'auth.uid') => `root.child('${p}').child(${wer})`, DA = 'auth != null', ICH = `${DA} && auth.uid === $uid`, MITGLIED = `${DA} && ${wo('mitglieder')}.exists()`, VERWALTER = `${DA} && ${wo('verwaltung')}.exists()`, FREI = `!${wo('gesperrt')}.exists()`;
const VERSUCH = `${wo('eintritt')}.child('k').val()`, RECHT = "root.child('rechte').child($team).child(auth.uid).val()", BEZIRK = '$team.matches(/^[0-9a-z_]{1,20}$/)', NICHTS = { '.validate': false };
const NAME = '/^[^0-9@._%+]{2,20}$/', OFFEN = "!root.child('sperre').child($team).exists()", LEITET = `(root.child('leitung').child($team).val() === auth.uid || ${RECHT} === 'leitung')`, SCHREIBT = `${MITGLIED} && newData.exists() && ${OFFEN} && (${LEITET} || ${RECHT} === 'bearbeiten')`;
// Saison: danach = wie es nach dem Schreiben aussieht, denn beim Wechsel ändern sich Saison und Einsätze in einem Zug. tief: so viele Ebenen unter der Wurzel
const SAISON = '/^20[0-9][0-9]_[0-9][0-9]$/', danach = (tief) => 'newData' + '.parent()'.repeat(tief) + ".child('saison/jetzt/n').val()", LEITET_NICHTS = TEAMS.map(([b]) => `root.child('leitung/${b}').val() !== auth.uid`).join(' && '), START = Date.UTC(2026, 0, 1);      // START: ab da zählen die Zeiten an den Häkchen, in Sekunden (logik.js)
const zahl = (von, bis, ganz) => `newData.isNumber() && newData.val() >= ${von} && newData.val() <= ${bis}${ganz ? ' && newData.val() % 1 === 0' : ''}`;

const regeln = (gruender) => {
  const erster = `!root.child('verwaltung').exists() && ${VERSUCH} === '${gruender}'`;
  return { rules: {
    '.read': false, '.write': false,
    intern: {
      '.read': VERWALTER, '.write': VERWALTER,
      kennwort: { '.validate': 'newData.isString() && newData.val().length >= 6 && newData.val().length <= 40' }, probe: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9a-f]{64}$/)' }, $anderes: NICHTS,
    },
    verwaltung: { '.read': MITGLIED, $uid: { '.write': `${MITGLIED} && (${wo('verwaltung')}.exists() && $uid !== auth.uid || $uid === auth.uid && ${erster})`, '.validate': `newData.val() === true && ${wo('mitglieder', '$uid')}.exists()` } },
    gesperrt: { '.read': VERWALTER, $uid: { '.read': ICH, '.write': `${VERWALTER} && $uid !== auth.uid`, '.validate': 'newData.val() === true' } },
    eintritt: { $uid: {
      '.write': `${ICH} && ${FREI} && (!data.exists() || data.child('t').val() < now - 10000) || ${VERWALTER} && !newData.exists()`, '.validate': "newData.hasChildren(['t', 'k'])",
      t: { '.validate': 'newData.val() === now' }, k: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9a-f]{64}$/)' }, $anderes: NICHTS,
    } },
    zugang: { $uid: {
      '.read': ICH, '.write': `${ICH} && (!newData.exists() || ${FREI} && (root.child('intern/probe').exists() && ${VERSUCH} === root.child('intern/probe').val() || ${erster})) || ${VERWALTER} && !newData.exists()`, '.validate': 'newData.val() === true',
    } },
    // Ein belegter Name wird erst durch die Mitgliedschaft fest; wer seine Mail nie bestätigt, hält ihn anderen nicht vor
    namen: { $name: {
      '.write': `${DA} && (!data.exists() || data.val() === auth.uid || newData.exists() && !root.child('mitglieder').child(data.val()).exists()) && (!newData.exists() || newData.val() === auth.uid && ${FREI} && ${wo('zugang')}.exists()) || ${VERWALTER} && !newData.exists()`, '.validate': `$name === $name.toLowerCase() && $name.matches(${NAME})`,
    } },
    mitglieder: { '.read': MITGLIED, $uid: {
      '.read': ICH, '.write': `${ICH} && (!newData.exists() && ${LEITET_NICHTS} || newData.exists() && auth.token.email_verified === true && ${FREI} && (data.exists() || ${wo('zugang')}.exists())) || ${VERWALTER} && $uid !== auth.uid && !newData.exists()`, '.validate': "newData.hasChildren(['name', 'seit'])",
      name: { '.validate': `newData.isString() && newData.val().matches(${NAME}) && newData.parent().parent().parent().child('namen').child(newData.val().toLowerCase()).val() === $uid` },
      seit: { '.validate': 'newData.val() === now || newData.val() === data.val()' }, kann: { '.validate': 'newData.isString() && newData.val().matches(/^(fahrer|laeufer|beides)$/)' }, $anderes: NICHTS,
    } },
    saison: {
      '.read': MITGLIED, '.write': `${VERWALTER} && newData.exists()`,
      jetzt: {
        '.validate': "newData.hasChildren(['n', 'ab', 'je', 't', 'von'])", n: { '.validate': `newData.isString() && newData.val().matches(${SAISON})` }, ab: { '.validate': 'newData.isNumber() && newData.val() <= now' }, je: { '.validate': zahl(1, 200, true) }, t: { '.validate': 'newData.val() === now' }, von: { '.validate': 'newData.val() === auth.uid' },
        war: { '.validate': "newData.hasChildren(['n', 'ab', 'je'])" }, $anderes: NICHTS,
      }, $anderes: NICHTS,
    },
    // Die erste Leitung braucht keine Genehmigung: Ist der Bezirk frei (oder die Person nicht mehr im Verein), trägt man sich selbst ein. Danach ändert nur noch der Verwalter etwas daran.
    leitung: { '.read': MITGLIED, $team: {
      '.write': `${MITGLIED} && (${wo('verwaltung')}.exists() || ${OFFEN} && (!data.exists() || !root.child('mitglieder').child(data.val()).exists()) && newData.val() === auth.uid && root.child('saison').exists())`, '.validate': `${BEZIRK} && newData.isString() && root.child('mitglieder').child(newData.val()).exists()`,
    } },
    sperre: { '.read': MITGLIED, $team: {
      '.write': VERWALTER, '.validate': `${BEZIRK} && newData.hasChildren(['t', 'von'])`,
      t: { '.validate': 'newData.val() === now' }, von: { '.validate': 'newData.val() === auth.uid' }, grund: { '.validate': 'newData.isString() && newData.val().length >= 1 && newData.val().length <= 60' }, $anderes: NICHTS,
    } },
    // Mitmachen und wieder gehen kann jeder selbst. Die Leitung kann jemanden dazunehmen und herausnehmen, der Verwalter auch.
    rechte: { '.read': MITGLIED, $team: { $uid: {
      '.write': `${MITGLIED} && (${wo('verwaltung')}.exists() || data.val() !== 'leitung' && (${OFFEN} || !newData.exists()) && (${LEITET} || $uid === auth.uid))`,
      '.validate': `${BEZIRK} && newData.isString() && (newData.val().matches(/^(bearbeiten|lesen|anfrage)$/) || newData.val() === 'leitung' && ${wo('verwaltung')}.exists() && !root.child('saison').exists()) && ${wo('mitglieder', '$uid')}.exists()`,
    } } },
    // Jeder im Team meldet, ändern und löschen kann den Eintrag, wer ihn gemeldet hat, die Leitung oder der Verwalter. Der Verwalter meldet auch für andere Teams (Papierkarte).
    einsatz: { '.read': MITGLIED, $saison: {
      '.write': `${VERWALTER} && !newData.exists() && ${danach(2)} !== $saison`,
      $team: { $eintrag: {
        '.write': `${MITGLIED} && ${danach(4)} === $saison && (${wo('verwaltung')}.exists() || ${OFFEN} && (${LEITET} || ${RECHT} === 'bearbeiten' && (!data.exists() || data.child('von').val() === auth.uid)))`,
        '.validate': `$saison.matches(${SAISON}) && ${BEZIRK} && $eintrag.matches(/^[0-9a-z]{6,20}$/) && newData.hasChildren(['t', 'd', 'k', 'p', 'h', 'von'])`,
        t: { '.validate': 'newData.val() === now' }, d: { '.validate': 'newData.isString() && newData.val().matches(/^20[0-9][0-9]-[01][0-9]-[0-3][0-9]$/)' }, k: { '.validate': zahl(1, 2000, true) }, p: { '.validate': zahl(1, 99, true) }, h: { '.validate': zahl(.25, 24) },
        von: { '.validate': `data.exists() ? newData.val() === data.val() : newData.val() === auth.uid || (${wo('verwaltung')}.exists() || ${LEITET}) && newData.isString() && root.child('mitglieder').child(newData.val()).exists()` }, g: { '.validate': 'newData.val() === auth.uid' }, n: { '.validate': 'newData.isString() && newData.val().length <= 200' }, $anderes: NICHTS,
      } },
    } },
    jahre: { '.read': MITGLIED, $saison: { '.write': VERWALTER, $team: {
      '.validate': `$saison.matches(${SAISON}) && ${BEZIRK}`, r: { '.validate': zahl(0, 1000000, true) }, h: { '.validate': zahl(0, 100000) }, e: { '.validate': zahl(0, 100000, true) }, g: { '.validate': zahl(0, 100000, true) }, t: { '.validate': 'newData.isString() && newData.val().length < 20000 && newData.val().matches(/^[0-9.,|-]+$/)' }, $anderes: NICHTS,
    } } },
    stand: { '.read': MITGLIED, $team: {
      '.write': SCHREIBT, '.validate': `${BEZIRK} && newData.hasChildren(['t', 'von', 'd'])`,
      t: { '.validate': 'newData.val() === now' }, von: { '.validate': 'newData.val() === auth.uid' }, d: { '.validate': 'newData.isString() && newData.val().length < 200000' }, $anderes: NICHTS,
    } },
    // Derselbe Eintrag darf noch einmal kommen (die Antwort ging im Funkloch verloren), aber nur unverändert
    verlauf: { '.read': MITGLIED, $team: {
      '.indexOn': ['t'], '.write': `${MITGLIED} && ${OFFEN} && ${LEITET} && !newData.exists()`,
      $eintrag: {
        '.write': `${SCHREIBT} && (!data.exists() || ${['z', 'von', 'd'].map((f) => `data.child('${f}').val() === newData.child('${f}').val()`).join(' && ')}) || ${VERWALTER} && !newData.exists() && data.child('z').val() * 1000 + ${START} < root.child('saison/jetzt/ab').val()`, '.validate': `${BEZIRK} && $eintrag.matches(/^[0-9a-z]{6,20}$/) && newData.hasChildren(['t', 'z', 'von', 'd'])`,
        t: { '.validate': 'newData.val() === now' }, z: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() < 4000000000' }, von: { '.validate': 'newData.isString() && newData.val().length === 6 && auth.uid.beginsWith(newData.val())' },
        d: { '.validate': 'newData.isString() && newData.val().length < 60000' }, $anderes: NICHTS,
      },
    } },
    // Auch hier: dieselbe Rückmeldung darf noch einmal kommen, aber nur unverändert
    feedback: { '.read': VERWALTER, '.indexOn': ['t'], $eintrag: {
      '.write': `${MITGLIED} && newData.exists() && !newData.child('ok').exists() && (!data.exists() || ${['von', 'art', 'text'].map((f) => `data.child('${f}').val() === newData.child('${f}').val()`).join(' && ')} && !data.child('ok').exists()) || ${VERWALTER} && data.exists() && !newData.exists()`,
      '.validate': "$eintrag.matches(/^[0-9a-z]{6,20}$/) && newData.hasChildren(['t', 'von', 'art', 'text', 'bezirk', 'geraet'])",
      t: { '.validate': 'newData.val() === now' }, von: { '.validate': 'newData.isString() && newData.val().length === 6 && auth.uid.beginsWith(newData.val())' }, art: { '.validate': 'newData.isString() && newData.val().matches(/^(fehler|karte|idee)$/)' },
      text: { '.validate': 'newData.isString() && newData.val().length >= 3 && newData.val().length <= 1500' }, bezirk: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9a-z_]{1,20}$/)' }, geraet: { '.validate': 'newData.isString() && newData.val().length <= 200' }, karte: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9.,]{5,40}$/)' },
      ok: { '.write': `${VERWALTER} && data.parent().exists()`, '.validate': 'newData.val() === true' }, $anderes: NICHTS,
    } },
    fortschritt: { '.read': MITGLIED, $team: {
      '.write': SCHREIBT, '.validate': `${BEZIRK} && newData.hasChildren(['t', 'e', 'g']) && (!data.exists() || newData.child('t').val() >= data.child('t').val())`,
      t: { '.validate': 'newData.isNumber() && newData.val() <= now' }, e: { '.validate': zahl(0, 100000) }, g: { '.validate': zahl(0, 100000) }, $anderes: NICHTS,
    } },
  } };
};
module.exports = regeln;

if (require.main === module) (async () => {
  const fs = require('fs'), { probe, neuesKennwort } = require('../docs/programm/konto.js'), ziel = process.argv[2]; if (!ziel) { console.log('Bitte eine Ausgabedatei nennen, außerhalb des Repositorys.'); process.exit(1); }
  const code = `Start-${neuesKennwort().split('-')[1]}${neuesKennwort().split('-')[1]}`; fs.writeFileSync(ziel, JSON.stringify(regeln(await probe(code)), null, 2) + '\n'); console.log(`Regeln: ${ziel}\nGründercode (gilt genau einmal, solange es noch keinen Verwalter gibt): ${code}`);
})();
