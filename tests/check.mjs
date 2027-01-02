// Checks out/ after a build: node tests/check.mjs [--links]. With --links it also opens every address outside of the site.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { load } from '../scripts/releases.mjs';
import { movedPages } from '../scripts/docs.mjs';

const { site } = load();
const errors = [];
const text = (file) => readFileSync(`out/${file}`, 'utf8');
const exists = (address) => {
  const path = `out/${decodeURIComponent(address.split(/[?#]/)[0]).replace(/^\//, '')}`;
  return existsSync(path) && (statSync(path).isFile() || existsSync(`${path.replace(/\/$/, '')}/index.html`));
};
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1];
/** As a reader counts it: an entity is one character. */
const plain = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, '_');

const outside = new Set();
const titles = new Map();
const ids = new Map();
const sections = [];
const files = readdirSync('out', { recursive: true }).map((f) => f.replaceAll('\\', '/'));
for (const name of files.filter((f) => f.endsWith('.html') && !f.startsWith('docs/')).sort()) {
  const source = text(name);
  const page = source.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g, (all) => all.slice(0, all.indexOf('>') + 1));
  const tags = page.match(/<[a-zA-Z][^>]*>/g) ?? [];
  const here = `/${name.replace(/index\.html$/, '')}`;
  const own = tags.map((t) => attr(t, 'id')).filter(Boolean);
  ids.set(here, new Set(own));
  const twice = own.filter((id, i) => own.indexOf(id) !== i);
  if (twice.length) errors.push(`${name}: twice the id ${twice}`);
  if (/\{\{[a-z_]+\}\}/.test(page)) errors.push(`${name}: a {{name}} was left in the text`);
  if (/^(<{7}|={7}|>{7})( |$)/m.test(source)) errors.push(`${name}: a merge conflict was left in the text`);
  const levels = tags.map((t) => t.match(/^<h([1-6])\b/)?.[1]).filter(Boolean).map(Number);
  if (levels.filter((l) => l === 1).length !== 1 || levels[0] !== 1 || levels.some((l, i) => i && l > levels[i - 1] + 1)) errors.push(`${name}: headings ${levels}`);
  const title = plain(page.match(/<title>([^<]*)<\/title>/)?.[1].trim() ?? '');
  if (title.length < 10 || title.length > 70) errors.push(`${name}: a title of ${title.length} characters`);
  const description = plain(attr(tags.find((t) => attr(t, 'name') === 'description') ?? '', 'content') ?? '');
  if (name !== '404.html' && (description.length < 70 || description.length > 175)) errors.push(`${name}: a description of ${description.length} characters`);
  const full = page.match(/<title>([^<]*)<\/title>/)?.[1];
  if (titles.has(full)) errors.push(`${name}: the same title as ${titles.get(full)}`);
  titles.set(full, name);
  for (const tag of tags) {
    if (/^<img\b/.test(tag) && attr(tag, 'alt') === undefined) errors.push(`${name}: an image without alt`);
    if (/^<(img|script|source|iframe|link)\b/.test(tag) && attr(tag, 'rel') !== 'canonical') {
      for (const it of [attr(tag, 'src'), attr(tag, 'href'), attr(tag, 'srcSet') ?? attr(tag, 'srcset')].filter(Boolean))
        if (/^(https?:)?\/\//.test(it) || !exists(it)) errors.push(`${name}: loads ${it}`);
    }
    if (!/^<a\b/.test(tag)) continue;
    const it = attr(tag, 'href')?.replaceAll('&amp;', '&');
    if (it === undefined) errors.push(`${name}: a link without href`);
    else if (/^(https?|mailto):/.test(it)) outside.add(it);
    else if (it.startsWith('#')) {
      if (!ids.get(here).has(it.slice(1))) errors.push(`${name}: no ${it}`);
    } else if (!exists(it)) errors.push(`${name}: no page ${it}`);
    else if (it.includes('#')) sections.push([name, it]);
  }
  for (const [it] of page.matchAll(/https:\/\/[^\s<"]+\/releases\/download\/[^\s<"]+/g)) outside.add(it);
}
for (const [name, it] of sections) {
  const [to, fragment] = it.split('#');
  if (fragment && ids.has(to) && !ids.get(to).has(decodeURIComponent(fragment))) errors.push(`${name}: no section ${it}`);
}
for (const [here, page] of movedPages()) {
  if (!existsSync(`out/${here.replace(/^\//, '')}/index.html`) || text(`${here.replace(/^\//, '')}/index.html`) !== page) errors.push(`${here}: not the page that leads to the new place`);
  for (const [, it] of page.matchAll(/<a href="([^"]+)"/g)) outside.add(it);
}
for (const css of files.filter((f) => f.endsWith('.css')))
  for (const [, name] of text(css).matchAll(/url\(["']?([^)"']+)/g)) if (!name.startsWith('data:') && !exists(name)) errors.push(`${css}: no ${name}`);

// The files of the check page are the ones that try-files.txt names.
if (site.try !== false) {
  for (const line of readFileSync('try-files.txt', 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [file, size, sha] = line.split(/\s+/);
    const path = `out/try/${file}`;
    if (!existsSync(path)) errors.push(`try/${file}: missing (python fetch.py brings it)`);
    else if (statSync(path).size !== Number(size) || createHash('sha256').update(readFileSync(path)).digest('hex') !== sha) errors.push(`try/${file}: not the file that try-files.txt names`);
  }
} else if (existsSync('out/try') || existsSync('out/check')) errors.push('try is off, but out/ has try/ or check/');

// release.json is what the installers believe: it has to fit site.toml, the pages and the scripts.
const release = JSON.parse(text('release.json'));
if (text(`releases/${release.tag}.json`) !== text('release.json')) errors.push('releases/TAG.json is not release.json');
const current = JSON.parse(text('releases.json')).releases.find((r) => r.tag === release.tag);
if (current?.artifacts.some((a) => a.product === 'rattle' && a.os === 'macos') !== 'macos_file' in release) errors.push('release.json: macos_file and the Mac compiler of the release differ');
if (release.tag !== site.tag || release.name !== site.release) errors.push('release.json: tag or name differs from site.toml');
if (!release.repo?.startsWith('https://github.com/') || release.sums_file !== 'SHA256SUMS') errors.push('release.json: repo or sums_file');
for (const [os, ext, size] of [['linux', ['.tar.gz', '.tar.xz'], site.linux_size], ['windows', ['.zip'], site.windows_size]]) {
  const [file, sha, bytes, unpacked] = ['file', 'sha256', 'bytes', 'unpacked_bytes'].map((k) => release[`${os}_${k}`]);
  if (!file?.startsWith(`rattle-x86_64-${os}`) || !ext.some((e) => file.endsWith(e))) errors.push(`release.json: ${os}_file ${file}`);
  if (!/^[0-9a-f]{64}$/.test(sha)) errors.push(`release.json: ${os}_sha256 is not 64 lower-case hex digits`);
  if (!(bytes > 0 && bytes < unpacked)) errors.push(`release.json: ${os}_bytes and ${os}_unpacked_bytes`);
  else if (`${Math.round(bytes / 1e6)} MB` !== size) errors.push(`release.json: ${os}_bytes is ${bytes}, and site.toml says ${size}`);
}
const install = text('install/index.html').replaceAll('<wbr/>', '');
for (const line of [`curl -fsSL ${site.url}/install.sh | sh`, `irm ${site.url}/install.ps1 | iex`, `releases/download/${site.tag}/${release.linux_file}`])
  if (!install.includes(line)) errors.push(`install/: the page does not say ${line}`);
// The scripts: plain ASCII, LF, and one call in the last line, so that a cut download runs nothing.
for (const [name, last] of [['install.sh', 'main "$@"'], ['install.ps1', 'Install-Rattle @args']]) {
  const raw = readFileSync(`out/${name}`);
  if (raw.includes(13) || raw.some((b) => b > 127)) errors.push(`${name}: not plain ASCII with LF`);
  if (raw.toString('ascii').replace(/\n+$/, '').split('\n').at(-1) !== last) errors.push(`${name}: the last line is not ${last}`);
  if (raw.at(-1) !== 10) errors.push(`${name}: no newline at the end`);
}
// releases.json lists every release.
const listing = JSON.parse(text('releases.json'));
if (listing.schema !== 1 || listing.releases?.[0]?.tag !== site.tag) errors.push('releases.json: schema, or the newest release is not the current one');

if (process.argv.includes('--links')) {
  for (const it of [...outside].sort()) {
    let status;
    // Some sites answer HEAD with 404 for a page that is there, so ask once more with GET.
    for (const method of ['HEAD', 'GET']) {
      try {
        status = (await fetch(it, { method, headers: { 'User-Agent': 'Mozilla/5.0 (link check)' }, signal: AbortSignal.timeout(30000) })).status;
      } catch (e) {
        status = e.message;
      }
      if (status === 200) break;
    }
    console.log(status, it);
    if (status !== 200) errors.push(`${status}: ${it}`);
  }
}
console.log(errors.length ? errors.join('\n') : `check: ${titles.size} pages are right`);
process.exit(errors.length ? 1 : 0);
