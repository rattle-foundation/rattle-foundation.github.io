// The facts of the site: site.toml and data/releases/TAG.json. A new release changes site.toml and adds its data file.
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'smol-toml';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

export function load() {
  const site = parse(read('site.toml'));
  const data = Object.fromEntries(
    readdirSync(new URL('../data/releases', import.meta.url))
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f.slice(0, -5), JSON.parse(read(`data/releases/${f}`))]),
  );
  const key = (r) => [r.date, ...r.version.split(/[.-]/)];
  const releases = Object.values(data).sort((a, b) => compare(key(b), key(a)));
  const current = data[site.tag];
  site.release = current.name;
  site.released = longDate(current.date);
  site.sums_file = 'SHA256SUMS';
  for (const os of ['linux', 'windows']) {
    const a = current.artifacts.find((x) => x.product === 'rattle' && x.os === os);
    Object.assign(site, {
      [`${os}_file`]: a.file,
      [`${os}_bytes`]: a.bytes,
      [`${os}_sha256`]: a.sha256,
      [`${os}_unpacked_bytes`]: a.unpacked_bytes,
      [`${os}_size`]: `${Math.round(a.bytes / 1e6)} MB`,
    });
    // The archive and what it unpacks to are on disk together for a moment.
    if (os === 'linux') site.linux_disk = `${Math.ceil((a.bytes + a.unpacked_bytes) / 1e9)} GB`;
  }
  const rows = tryFiles();
  const size = (name) => rows.find((r) => r.name === name);
  site.try_bytes = String(rows.reduce((n, r) => n + r.size, 0));
  site.try_wasm_bytes = String(size('antt.wasm.gz').size);
  site.try_pack_bytes = String(size('std.bin.gz').size);
  site.try_wasm_sha = size('antt.wasm.gz').sha;
  site.try_pack_sha = size('std.bin.gz').sha;
  site.try_mb = String(Math.round(Number(site.try_bytes) / 1e6));
  return { site, releases, current };
}

export async function tryVersion() {
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(tryFiles().map((r) => r.sha).join('')).digest('hex').slice(0, 12);
}

export function tryFiles() {
  return read('try-files.txt')
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => {
      const [name, size, sha] = l.split(/\s+/);
      return { name, size: Number(size), sha };
    });
}

function compare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const [x, y] = [a[i], b[i]];
    if (x === y) continue;
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    return /^\d+$/.test(x) && /^\d+$/.test(y) ? Number(x) - Number(y) : x < y ? -1 : 1;
  }
  return 0;
}

export function longDate(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// What install.sh and install.ps1 read. One "key": value per line, so that a shell can read it with sed.
export function releaseJson(rel, repo) {
  const data = { schema: 1, tag: rel.tag, name: rel.name, released: longDate(rel.date), repo, sums_file: 'SHA256SUMS' };
  // macos_* only where the release has a Mac compiler: install.sh says "no download for the Mac yet" without them.
  for (const os of ['linux', 'windows', 'macos']) {
    const a = rel.artifacts.find((x) => x.product === 'rattle' && x.os === os);
    if (!a && os === 'macos') continue;
    Object.assign(data, { [`${os}_file`]: a.file, [`${os}_bytes`]: a.bytes, [`${os}_sha256`]: a.sha256, [`${os}_unpacked_bytes`]: a.unpacked_bytes });
  }
  return `{\n${Object.entries(data).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`;
}

// What tools read instead of GitHub's API: every release, newest first. Fields are only ever added.
export function releasesJson(releases, repo) {
  const out = releases.map((rel) => ({
    version: rel.version,
    tag: rel.tag,
    date: rel.date,
    preview: rel.version.includes('preview'),
    page: `${repo}/releases/tag/${rel.tag}`,
    artifacts: rel.artifacts.map((a) => ({
      product: a.product, os: a.os, arch: a.arch, url: `${repo}/releases/download/${rel.tag}/${a.file}`, file: a.file, archive: a.archive,
      bytes: a.bytes, unpacked_bytes: a.unpacked_bytes, sha256: a.sha256, sha512: a.sha512, folder: a.folder, bin: a.bin,
      can_prove: a.can_prove, needs: a.needs,
    })),
  }));
  return `${JSON.stringify({ schema: 1, releases: out }, null, 2)}\n`;
}
