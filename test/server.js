// Kleiner Webserver zum Ausprobieren: liefert docs/ unter /gelbe-saecke/ wie GitHub Pages.  node test/server.js [Port]
// ort.wurzel (anderer Ordner), ort.bremse (Name -> Wartezeit in ms) und ort.dienst ({schluessel, ablage}: mit Konto und Teams, statt dienst.js) darf der Test im laufenden Betrieb ändern.
const http = require('http'), fs = require('fs'), path = require('path');
const WURZEL = path.join(__dirname, '..', 'docs'), ART = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.txt': 'text/plain' };
module.exports = (port = 0, ort = {}) => new Promise((ok) => {
  const s = http.createServer(async (q, a) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (!p.startsWith('/gelbe-saecke/')) { a.writeHead(404); return a.end('nicht da'); }
    p = p.slice('/gelbe-saecke/'.length) || 'index.html'; if (ort.bremse) await new Promise((w) => setTimeout(w, ort.bremse(p))); const wurzel = ort.wurzel || WURZEL, f = path.join(wurzel, p);
    if (!f.startsWith(wurzel) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { a.writeHead(404); return a.end('nicht da'); }
    if (ort.dienst && p === 'programm/dienst.js') { a.writeHead(200, { 'content-type': ART['.js'] }); return a.end('window.DIENST = ' + JSON.stringify(ort.dienst)); }
    if (ort.dienst && p === 'index.html') { a.writeHead(200, { 'content-type': ART['.html'] }); return a.end(fs.readFileSync(f, 'utf8').replace("connect-src 'self'", "connect-src 'self' " + ort.dienst.ablage)); }
    a.writeHead(200, { 'content-type': ART[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(a);
  }).listen(port, '127.0.0.1', () => ok(s));
});
if (require.main === module) module.exports(+process.argv[2] || 8080).then((s) => console.log(`http://localhost:${s.address().port}/gelbe-saecke/`));
