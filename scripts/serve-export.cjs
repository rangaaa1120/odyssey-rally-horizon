// Local preview of the same static export used by the desktop/Android packages.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../out');
const portIndex = process.argv.indexOf('--port');
const port = Number(portIndex < 0 ? process.env.PORT || 3000 : process.argv[portIndex + 1]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');
if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('Run npm run build first.');
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.txt':'text/plain; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.ico':'image/x-icon', '.woff2':'font/woff2', '.woff':'font/woff', '.mp3':'audio/mpeg', '.wav':'audio/wav' };
const withinRoot = file => { const relative = path.relative(root, file); return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative); };
http.createServer(async (req, res) => {
  if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405, { Allow:'GET, HEAD' }); return res.end(); }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.resolve(root, '.' + pathname);
    if (!withinRoot(file) || pathname.includes('\0')) { res.writeHead(403); return res.end(); }
    let found;
    for (const candidate of [file, file + '.html', path.join(file, 'index.html')]) {
      try { if ((await fs.promises.stat(candidate)).isFile()) { found = candidate; break; } } catch {}
    }
    const status = found ? 200 : 404;
    file = await fs.promises.realpath(found || path.join(root, '404.html'));
    if (!withinRoot(file)) { res.writeHead(403); return res.end(); }
    res.writeHead(status, { 'Content-Type':types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-cache', 'X-Content-Type-Options':'nosniff' });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  } catch { res.writeHead(400); res.end('Bad request'); }
}).listen(port, '127.0.0.1', () => console.log(`ODYSSEY is ready at http://localhost:${port}`));
