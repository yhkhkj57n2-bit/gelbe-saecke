// Firebase-Prüfstand: Googles eigener Nachbau von Anmeldedienst und Datenbank auf diesem Rechner. Braucht Java und firebase-tools (npm install -g firebase-tools);
// liegt das Programm woanders, FIREBASE=/pfad/zu/firebase setzen. Jeder Test bekommt seinen eigenen, leeren Raum mit den Regeln aus firebase/regeln.js.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), regeln = require('../firebase/regeln.js'), KONTO = require('../docs/programm/konto.js'), SAISON = require('../docs/programm/saison.js');
const PROJEKT = 'demo-gelbe-saecke', AN = 'http://127.0.0.1:9099', DB = 'http://127.0.0.1:9000', CHEF = { Authorization: 'Bearer owner' }, GRUENDER = 'Start-PROBE234', KENNWORT = 'Gelb-7KMQR4', JETZT = KONTO.JETZT;
const laeuft = async () => { try { return (await fetch(AN + '/')).ok && !!(await fetch(DB + '/.json?ns=wach', { headers: CHEF })).status; } catch (e) { return false; } };
// -> stopp(); läuft schon einer, wird er mitbenutzt. null: nicht installiert
async function start() {
  if (await laeuft()) return () => {}; const o = fs.mkdtempSync(path.join(os.tmpdir(), 'pruefstand-')), dienst = (port) => ({ host: '127.0.0.1', port });
  fs.writeFileSync(path.join(o, 'regeln.json'), '{"rules":{".read":false,".write":false}}'); fs.writeFileSync(path.join(o, 'firebase.json'), JSON.stringify({ database: { rules: 'regeln.json' }, emulators: { auth: dienst(9099), database: dienst(9000), hub: dienst(4400), logging: dienst(4500), ui: { enabled: false } } }));
  let weg = false; const k = spawn(process.env.FIREBASE || 'firebase', ['emulators:start', '--only', 'auth,database', '--project', PROJEKT], { cwd: o, stdio: 'ignore', env: { ...process.env, FIREBASE_CLI_DISABLE_UPDATE_CHECK: '1' } }); k.on('error', () => { weg = true; }); k.on('exit', () => { weg = true; });
  for (let i = 0; i < 120 && !weg; i++) { if (await laeuft()) return () => new Promise((ok) => { k.on('exit', ok); k.kill('SIGINT'); }); await new Promise((ok) => setTimeout(ok, 500)); } return null;
}
const json = async (r) => ({ ok: r.ok, code: r.status, wert: await r.json().catch(() => null) });
async function konto(was, koerper) { return json(await fetch(`${AN}/identitytoolkit.googleapis.com/v1/accounts:${was}?key=probe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(koerper) })); }
// Letzte Mail an diese Adresse; art: VERIFY_EMAIL oder PASSWORD_RESET
async function post(mail, art = 'VERIFY_EMAIL') { const l = (await (await fetch(`${AN}/emulator/v1/projects/${PROJEKT}/oobCodes`)).json()).oobCodes.filter((c) => c.email === mail && c.requestType === art); return { n: l.length, ...l[l.length - 1] }; }
const klick = async (mail) => (await fetch((await post(mail)).oobLink)).ok;
// Eigener Raum. ruf(Ausweis | null | 'KONSOLE', Art, Pfad, Wert)
async function raum(text) {
  const ns = 'probe' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ruf = async (wer, art, pfad, wert, kopf, frage) => json(await fetch(`${DB}/${encodeURI(pfad)}.json?ns=${ns}${wer && wer !== 'KONSOLE' ? '&auth=' + wer : ''}${frage ? '&' + encodeURI(frage) : ''}`, { method: art, headers: { ...(wer === 'KONSOLE' ? CHEF : {}), ...kopf }, body: wert === undefined ? undefined : JSON.stringify(wert) }));
  const r = await (await fetch(`${DB}/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: CHEF, body: text || JSON.stringify(regeln(await KONTO.probe(GRUENDER))) })).json(); if (r.status !== 'ok') throw new Error('Regeln nicht angenommen: ' + JSON.stringify(r));
  const konsole = async (pfad, wert) => (await ruf('KONSOLE', wert === undefined ? 'GET' : 'PUT', pfad, wert)).wert;
  // Fertiges Mitglied ohne Umweg über die Oberfläche: mail = name@ns.example, rechte = {Bezirk: leitung | bearbeiten}
  const mitglied = async (name, rechte = {}, passwort = 'geheim-12345') => { const mail = `${name.toLowerCase().replace(/[^a-z]/g, '')}@${ns}.example.org`, { wert: k } = await konto('signUp', { email: mail, password: passwort, returnSecureToken: true }); await konto('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: k.idToken }); await klick(mail); await konsole('mitglieder/' + k.localId, { name, seit: Date.now() }); await konsole('namen/' + name.toLowerCase(), k.localId); await konsole('zugang/' + k.localId, true); for (const b in rechte) { if (rechte[b] === 'leitung') await konsole('leitung/' + b, k.localId); await konsole(`rechte/${b}/${k.localId}`, rechte[b] === 'leitung' ? 'bearbeiten' : rechte[b]); } return { uid: k.localId, mail, passwort, name }; };
  const verein = async () => { await konsole('intern', { kennwort: KENNWORT, probe: await KONTO.probe(KENNWORT) }); await konsole('saison/jetzt', { ...SAISON.erste(Date.now()), t: Date.now(), von: 'pruefstand' }); };
  return { ns, ruf, konsole, mitglied, verein, adresse: `https://${ns}.europe-west1.firebasedatabase.app` };
}
module.exports = { start, konto, post, klick, raum, AN, DB, PROJEKT, GRUENDER, KENNWORT, JETZT };
