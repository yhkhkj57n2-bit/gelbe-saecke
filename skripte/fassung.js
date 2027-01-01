// Macht aus docs/ eine neue Fassung: Prüfsummen aller Dateien nach docs/sw.js, Kennung nach docs/index.html. Nach jeder Änderung in docs/ aufrufen.
// node skripte/fassung.js [Ordner]              schreibt
// node skripte/fassung.js --pruefen [Ordner]    meldet nur, ob die Liste noch stimmt
const fs = require('fs'), path = require('path'), crypto = require('crypto'), arg = process.argv.slice(2), nur = arg.includes('--pruefen'), O = arg.find((a) => !a.startsWith('--')) || path.join(__dirname, '..', 'docs');
const LIB = 'lib/maplibre-gl-5.24.2/', DATEIEN = ['./', ...['app.js', 'bezirke.js', 'logik.js', 'formen.js', 'marker.js', 'team.js', 'luftbild.js', 'uebersicht.js', 'dienst.js', 'konto.js', 'verein.js', 'feedback.js', 'verlauf.js', 'stil.css'].map((d) => 'programm/' + d), 'manifest.webmanifest', LIB + 'maplibre-gl.js', LIB + 'maplibre-gl.css', 'bild/zeichen-192.png', 'bild/dino.svg', 'daten/uebersicht.json', ...[400, 500, 600, 700].map((w) => `schrift/roboto-condensed-latin-${w}-normal.woff2`)];
const ort = (d) => path.join(O, d === './' ? 'index.html' : d), sha = (b, art) => crypto.createHash('sha256').update(b).digest(art);
const ohne = (t) => t.replace(/\?f=[0-9a-f]*/g, '?f=').replace(/data-fassung="[0-9a-f]*"/, 'data-fassung=""');
const seite = fs.readFileSync(ort('./'), 'utf8'), summen = (l) => Object.fromEntries(l.map((d) => [d, sha(fs.readFileSync(ort(d)), 'base64')])), liste = summen(DATEIEN.slice(1)), karten = summen(require(path.resolve(ort('programm/bezirke.js'))).KARTEN.flatMap((b) => [`daten/bezirk-${b}.json`, `daten/nachbarn-${b}.json`])), sw = fs.readFileSync(path.join(O, 'sw.js'), 'utf8');
// Die Datenbank aus dienst.js muss auch in index.html (connect-src) stehen, sonst sperrt der Browser sie
const ablage = /ablage: '([^']*)'/.exec(fs.readFileSync(ort('programm/dienst.js'), 'utf8'))[1]; if (ablage && !new RegExp(`connect-src [^;]*${ablage.replace(/[.]/g, '\\.')}[ ;]`).test(seite)) { console.log(`In docs/index.html fehlt ${ablage} bei connect-src.`); process.exit(1); }
const f = sha(ohne(seite) + JSON.stringify([liste, karten]) + sw.replace(/\/\*<\*\/[^]*\/\*>\*\//, ''), 'hex').slice(0, 10);
const neueSeite = ohne(seite).replace(/\?f=/g, '?f=' + f).replace('data-fassung=""', `data-fassung="${f}"`), alle = { './': sha(neueSeite, 'base64'), ...liste };
const zeilen = (o) => Object.entries(o).map(([d, s]) => `  '${d}': '${s}',`).join('\n'), neuesSw = sw.replace(/\/\*<\*\/[^]*\/\*>\*\//, `/*<*/ FASSUNG = '${f}', DATEIEN = {\n${zeilen(alle)}\n}, KARTEN = {\n${zeilen(karten)}\n}; /*>*/`);
if (!neueSeite.includes(`data-fassung="${f}"`) || !neuesSw.includes(`FASSUNG = '${f}'`)) throw new Error('Marken in index.html oder sw.js fehlen');
if (nur) { const gut = neueSeite === seite && neuesSw === sw; console.log(gut ? `Fassung ${f} stimmt` : 'docs/ wurde geändert: bitte node skripte/fassung.js aufrufen'); process.exit(gut ? 0 : 1); }
fs.writeFileSync(ort('./'), neueSeite); fs.writeFileSync(path.join(O, 'sw.js'), neuesSw); console.log('Fassung ' + f);
