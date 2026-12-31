// Kleiner Webserver zum Ausprobieren: liefert docs/ unter /gelbe-saecke/ wie GitHub Pages.  node test/server.js [Port]
const http = require('http'), fs = require('fs'), path = require('path');
const WURZEL = path.join(__dirname, '..', 'docs'), ART = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.txt': 'text/plain' };
module.exports = (port = 0) => new Promise((ok) => {
  const s = http.createServer((q, a) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (!p.startsWith('/gelbe-saecke/')) { a.writeHead(404); return a.end('nicht da'); }
    p = p.slice('/gelbe-saecke/'.length) || 'index.html'; const f = path.join(WURZEL, p);
    if (!f.startsWith(WURZEL) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { a.writeHead(404); return a.end('nicht da'); }
    a.writeHead(200, { 'content-type': ART[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(a);
  }).listen(port, '127.0.0.1', () => ok(s));
});
if (require.main === module) module.exports(+process.argv[2] || 8080).then((s) => console.log(`http://localhost:${s.address().port}/gelbe-saecke/`));
