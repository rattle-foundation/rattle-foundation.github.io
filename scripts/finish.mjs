// Puts the built site into out/: the pages of the router, the files that tools read, the addresses of the old
// documentation, the sitemap and the content security policy of each page.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { load, releaseJson, releasesJson } from './releases.mjs';
import { movedPages } from './docs.mjs';

const out = 'out';
const { site, releases, current } = load();
const { routes } = JSON.parse(readFileSync('generated/site.json', 'utf8'));
const write = (file, data) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
};

rmSync(out, { recursive: true, force: true });
cpSync('build/client', out, { recursive: true });
if (site.try === false) rmSync(join(out, 'try'), { recursive: true, force: true });
rmSync(join(out, '.vite'), { recursive: true, force: true });
rmSync(join(out, '__spa-fallback.html'), { force: true });

// After a click on /examples/NAME/ the router asks for /examples/NAME/_.data, but the build writes NAME.data.
for (const name of readdirSync(out, { recursive: true }).filter((f) => f.endsWith('.data')))
  if (!/(^|[\\/])_\.data$/.test(name)) cpSync(join(out, name), join(out, name.slice(0, -'.data'.length), '_.data'));

// GitHub Pages reads 404.html for every address without a file.
cpSync(join(out, '404', 'index.html'), join(out, '404.html'));
rmSync(join(out, '404'), { recursive: true });

write(join(out, 'release.json'), releaseJson(current, site.repo));
for (const rel of releases) write(join(out, 'releases', `${rel.tag}.json`), releaseJson(rel, site.repo));
write(join(out, 'releases.json'), releasesJson(releases, site.repo));
const addresses = routes.filter((r) => r !== '/404').map((r) => (r === '/' ? '/' : `${r}/`));
const urls = addresses.map((a) => `<url><loc>${site.url}${a}</loc><lastmod>${site.changed}</lastmod></url>\n`).join('');
write(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>\n`);
write(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);

// The check page is plain HTML with one script of its own (see app/routes/check.tsx).
if (site.try !== false) {
  const path = join(out, 'check', 'index.html');
  const html = readFileSync(path, 'utf8')
    .replace(/<link rel="modulepreload"[^>]*>/g, '')
    .replace(/<script(?![^>]*ld\+json)[^>]*>[\s\S]*?<\/script>/g, '');
  if (!html.includes('</body>')) throw new Error('finish: check/ has no </body>');
  writeFileSync(path, html.replace('</body>', '<script src="/try/try.js" defer></script></body>'));
}

// The pages are readable without React, so its modules wait behind the style sheet and the fonts on a slow line.
for (const name of readdirSync(out, { recursive: true }).filter((f) => f.endsWith('.html'))) {
  const path = join(out, name);
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll('<link rel="modulepreload"', '<link rel="modulepreload" fetchpriority="low"'));
}

// The policy sits in each page, because GitHub Pages sends no headers of ours and the hashes of the inline scripts
// differ from page to page. Nothing is loaded from another server.
for (const name of readdirSync(out, { recursive: true }).filter((f) => f.endsWith('.html'))) {
  const path = join(out, name);
  const html = readFileSync(path, 'utf8');
  const hashes = new Set();
  for (const [, attributes, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
    if (!/\ssrc=/.test(attributes) && !/application\/ld\+json/.test(attributes) && body) hashes.add(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  const check = name.replaceAll('\\', '/') === 'check/index.html';
  const policy = [
    "default-src 'none'",
    // The check page compiles the proof checker, a WebAssembly module, in a worker of this site.
    ['script-src', "'self'", ...hashes, ...(check ? ["'wasm-unsafe-eval'"] : [])].join(' '),
    "style-src 'self'",
    // React sets a few custom properties in style attributes, and the listings mark changed lines that way.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  if (!html.includes('<head>')) throw new Error(`finish: ${name} has no <head>`);
  writeFileSync(path, html.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${policy}"/>`));
}

// The documentation was at /docs/ here; GitHub Pages has no redirects, so a small page at each old address sends on.
for (const [here, html] of movedPages()) write(join(out, here, 'index.html'), html);
console.log(`finish: ${addresses.length} pages in ${out}/`);
