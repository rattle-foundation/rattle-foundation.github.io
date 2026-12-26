// Clicks every link inside the built site, as a reader does, and compares the page with the one that loads directly.
// A page can be there for a direct visit and still be missing after a click, when the data for the router is not.
// Usage: node tests/click.mjs [ADDRESS]; without an address it serves out/ itself.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { launch } from './cdp.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
let server;
let base = process.argv[2]?.replace(/\/$/, '');
if (!base) {
  server = createServer((request, response) => {
    let file = normalize(join('out', decodeURIComponent(new URL(request.url, 'http://x').pathname)));
    if (!file.startsWith('out')) return response.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    const found = existsSync(file);
    if (!found) file = join('out', '404.html');
    response.writeHead(found ? 200 : 404, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}

const page = await launch();
await page.viewport(1200, 900, { scheme: 'light', reduced: true });
const heading = `document.querySelector('h1')?.textContent ?? ''`;
const links = `[...new Set([...document.querySelectorAll('a[href^="/"]')].filter((a) => !a.target && !a.hasAttribute('download') && /^\\/([a-z0-9/-]*\\/)?$/.test(a.getAttribute('href'))).map((a) => a.getAttribute('href')))]`;
const ready = async () => {
  for (let i = 0; i < 100 && !(await page.eval(`document.readyState === 'complete' && (!!window.__reactRouterDataRouter || !document.querySelector('script[type=module]'))`)); i++) await page.sleep(50);
};

const headings = new Map();
const clicks = [];
const queue = ['/'];
while (queue.length) {
  const path = queue.shift();
  if (headings.has(path)) continue;
  await page.go(base + path);
  await ready();
  headings.set(path, await page.eval(heading));
  for (const to of await page.eval(links)) if (to !== path) { clicks.push([path, to]); queue.push(to); }
}

let failed = 0;
for (const [from, to] of clicks) {
  await page.go(base + from);
  await ready();
  await page.eval(`document.querySelector('a[href="${to}"]').click()`);
  let got = '';
  for (let i = 0; i < 60; i++) {
    await page.sleep(50);
    got = await page.eval(`location.pathname + ' ' + (${heading})`).catch(() => '');
    if (got === `${to} ${headings.get(to)}`) break;
  }
  if (!headings.get(to) || got !== `${to} ${headings.get(to)}`) { failed++; console.log(`${from}: a click on ${to} shows "${got}", not "${headings.get(to)}"`); }
}
await page.close();
server?.close();
console.log(`${headings.size} pages, ${clicks.length} clicks, ${failed} failed`);
process.exit(failed || headings.size < 2 ? 1 : 0);
