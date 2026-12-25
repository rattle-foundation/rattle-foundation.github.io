// A static server for looking at out/, as GitHub Pages serves it: node scripts/serve.mjs DIR PORT
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const [dir = 'out', port = '4173'] = process.argv.slice(2);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.sh': 'text/plain', '.ps1': 'text/plain', '.webmanifest': 'application/manifest+json', '.gz': 'application/gzip', '.data': 'text/x-script' };

createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join(dir, normalize(url));
  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!url.endsWith('/')) return res.writeHead(301, { Location: `${url}/` }).end();
    file = join(file, 'index.html');
  }
  const found = existsSync(file);
  if (!found) file = join(dir, '404.html');
  res.writeHead(found ? 200 : 404, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(Number(port), '127.0.0.1');
