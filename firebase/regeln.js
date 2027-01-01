// Regeln der Firebase-Datenbank: wer darf was lesen und ändern. Geprüft wird das in der Datenbank selbst, nicht nur in der Karte. Test: node test/regeln.js
// node firebase/regeln.js Ausgabedatei     schreibt den fertigen Text für die Firebase-Konsole und nennt den einmaligen Gründercode (beides nicht ins Repository legen)
//
// intern/kennwort, intern/probe    Vereinskennwort (sieht nur der Verwalter) und sein Prüfwert
// verwaltung/<Person>              true = Verwalter
// gesperrt/<Person>                true = vom Verwalter entfernt
// eintritt/<Person>                {t, k} letzter Versuch mit dem Vereinskennwort, nur der Prüfwert; höchstens einer alle 10 Sekunden
// zugang/<Person>                  true = das Vereinskennwort war richtig
// namen/<vorname klein>            gehört dieser Person; dadurch gibt es jeden Namen nur einmal
// mitglieder/<Person>              {name, seit}. Mehr nicht: Die Mailadresse kennt nur der Anmeldedienst, hier wird sie abgewiesen, auch als Name (kein @, kein Punkt, keine Ziffern).
// rechte/<bezirk>/<Person>         leitung, bearbeiten, lesen oder anfrage. Ohne Eintrag: lesen
// sperre/<bezirk>                  {t, von, grund?} vom Verwalter gesperrter Bezirk: Lesen geht weiter, ändern kann dort niemand etwas, auch der Verwalter nicht. Aus Team und Anfrage herausgehen geht immer.
// stand/<bezirk>                   {t, von, d} Häkchen, Problemstellen, Kommentare, Abschnitte als ein Text
// verlauf/<bezirk>/<Kennung>       {t, z, von, d} ein Eintrag je Änderung: wer hat wann was erledigt, wieder geöffnet, geändert (verlauf.js). Kommt nur dazu, ändert sich nie;
//                                  von = erste sechs Zeichen der Person. Leeren kann ihn der Teamleiter, und nur als Ganzes.
// fortschritt/<bezirk>             {t, e, g} erledigte und alle Wohneinheiten, für die Liste der Teams
// feedback/<Kennung>               {t, von, art, text, bezirk, geraet, karte, ok} Rückmeldung zur App. Schreiben darf jedes Mitglied, lesen, als erledigt markieren (ok) und löschen nur der Verwalter.
const wo = (p, wer = 'auth.uid') => `root.child('${p}').child(${wer})`, DA = 'auth != null', ICH = `${DA} && auth.uid === $uid`, MITGLIED = `${DA} && ${wo('mitglieder')}.exists()`, VERWALTER = `${DA} && ${wo('verwaltung')}.exists()`, FREI = `!${wo('gesperrt')}.exists()`;
const VERSUCH = `${wo('eintritt')}.child('k').val()`, RECHT = "root.child('rechte').child($team).child(auth.uid).val()", BEZIRK = '$team.matches(/^[0-9a-z_]{1,20}$/)', NICHTS = { '.validate': false };
const NAME = '/^[^0-9@._%+]{2,20}$/', OFFEN = "!root.child('sperre').child($team).exists()", SCHREIBT = `${MITGLIED} && newData.exists() && ${OFFEN} && (${RECHT} === 'leitung' || ${RECHT} === 'bearbeiten')`;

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
      '.read': ICH, '.write': `${ICH} && (!newData.exists() || auth.token.email_verified === true && ${FREI} && (data.exists() || ${wo('zugang')}.exists())) || ${VERWALTER} && $uid !== auth.uid && !newData.exists()`, '.validate': "newData.hasChildren(['name', 'seit'])",
      name: { '.validate': `newData.isString() && newData.val().matches(${NAME}) && newData.parent().parent().parent().child('namen').child(newData.val().toLowerCase()).val() === $uid` },
      seit: { '.validate': 'newData.val() === now || newData.val() === data.val()' }, $anderes: NICHTS,
    } },
    sperre: { '.read': MITGLIED, $team: {
      '.write': VERWALTER, '.validate': `${BEZIRK} && newData.hasChildren(['t', 'von'])`,
      t: { '.validate': 'newData.val() === now' }, von: { '.validate': 'newData.val() === auth.uid' }, grund: { '.validate': 'newData.isString() && newData.val().length >= 1 && newData.val().length <= 60' }, $anderes: NICHTS,
    } },
    // Teamleiter ernennt nur der Verwalter. Der Teamleiter gibt „lesen“ oder „bearbeiten“, aber nicht an andere Teamleiter. Selbst kann man nur anfragen oder gehen.
    rechte: { '.read': MITGLIED, $team: { $uid: {
      '.write': `${MITGLIED} && (${OFFEN} || !newData.exists()) && (${wo('verwaltung')}.exists() || ${RECHT} === 'leitung' && data.val() !== 'leitung' && newData.val() !== 'leitung' || $uid === auth.uid && data.val() !== 'leitung' && (newData.val() === 'anfrage' || !newData.exists()) || $uid === auth.uid && !newData.exists() && !newData.parent().parent().parent().child('mitglieder').child($uid).exists())`,
      '.validate': `${BEZIRK} && newData.isString() && newData.val().matches(/^(leitung|bearbeiten|lesen|anfrage)$/) && ${wo('mitglieder', '$uid')}.exists()`,
    } } },
    stand: { '.read': MITGLIED, $team: {
      '.write': SCHREIBT, '.validate': `${BEZIRK} && newData.hasChildren(['t', 'von', 'd'])`,
      t: { '.validate': 'newData.val() === now' }, von: { '.validate': 'newData.val() === auth.uid' }, d: { '.validate': 'newData.isString() && newData.val().length < 200000' }, $anderes: NICHTS,
    } },
    // Derselbe Eintrag darf noch einmal kommen (die Antwort ging im Funkloch verloren), aber nur unverändert
    verlauf: { '.read': MITGLIED, $team: {
      '.indexOn': ['t'], '.write': `${MITGLIED} && ${OFFEN} && ${RECHT} === 'leitung' && !newData.exists()`,
      $eintrag: {
        '.write': `${SCHREIBT} && (!data.exists() || ${['z', 'von', 'd'].map((f) => `data.child('${f}').val() === newData.child('${f}').val()`).join(' && ')})`, '.validate': `${BEZIRK} && $eintrag.matches(/^[0-9a-z]{6,20}$/) && newData.hasChildren(['t', 'z', 'von', 'd'])`,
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
      t: { '.validate': 'newData.isNumber() && newData.val() <= now' }, e: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 100000' }, g: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 100000' }, $anderes: NICHTS,
    } },
  } };
};
module.exports = regeln;

if (require.main === module) (async () => {
  const fs = require('fs'), { probe, neuesKennwort } = require('../docs/programm/konto.js'), ziel = process.argv[2]; if (!ziel) { console.log('Bitte eine Ausgabedatei nennen, außerhalb des Repositorys.'); process.exit(1); }
  const code = `Start-${neuesKennwort().split('-')[1]}${neuesKennwort().split('-')[1]}`; fs.writeFileSync(ziel, JSON.stringify(regeln(await probe(code)), null, 2) + '\n'); console.log(`Regeln: ${ziel}\nGründercode (gilt genau einmal, solange es noch keinen Verwalter gibt): ${code}`);
})();
