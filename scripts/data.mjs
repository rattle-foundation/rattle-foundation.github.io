// Writes generated/ from site.toml, data/releases and examples/: what the pages are built from.
import { mkdirSync, writeFileSync } from 'node:fs';
import { load, tryVersion } from './releases.mjs';
import { examples } from './examples.mjs';

const { site } = load();
site.try_version = await tryVersion();
const { list, pages } = examples(site);
const routes = [
  '/',
  '/install',
  '/examples',
  ...list.map((e) => `/examples/${e.name}`),
  ...(site.try === false ? [] : ['/check']),
  '/proofs',
  '/rust',
  '/project',
  '/speed',
  '/404',
];
mkdirSync('generated', { recursive: true });
const write = (name, data) => writeFileSync(`generated/${name}.json`, `${JSON.stringify(data, null, 2)}\n`);
write('site', { ...site, routes });
write('examples', list);
for (const p of pages) write(`example-${p.name}`, p);
console.log(`data: ${routes.length} pages`);
