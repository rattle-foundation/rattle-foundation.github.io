// Compares the site before the rebuild with the site after it: node tests/compare.mjs OLD_OUT NEW_OUT
// OLD_OUT is what `python build.py` of the last commit before the rebuild wrote.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

const [before, after] = process.argv.slice(2);
if (!after) throw new Error('usage: node tests/compare.mjs OLD_OUT NEW_OUT');
const list = (root) => readdirSync(root, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => statSync(`${root}/${f}`).isFile());
const old = list(before);
let bad = 0;
const fail = (m) => (bad++, console.log('FAIL', m));
// Read by installers, `cargo rattle` and search engines: not one byte may differ.
const same = old.filter((f) => /^(install\.(sh|ps1)|releases?\.json|releases\/.*\.json|robots\.txt|social\.png|favicon\.(ico|svg)|.*icon.*\.png|site\.webmanifest|try\/.*|docs\/.*|coil.*\.svg|logo.*\.svg|fonts\/.*|[0-9a-f]{32}\.txt)$/.test(f));
for (const f of same) {
  if (!existsSync(`${after}/${f}`)) fail(`${f} is gone`);
  else if (!readFileSync(`${before}/${f}`).equals(readFileSync(`${after}/${f}`))) fail(`${f} differs`);
}
console.log(`${same.length} files compared byte for byte`);
// Every page still answers. The old style sheet goes: only the old pages read it.
for (const f of old) if (f !== 'style.css' && !existsSync(`${after}/${f}`)) fail(`no address /${f}`);
const locations = (root) => [...readFileSync(`${root}/sitemap.xml`, 'utf8').matchAll(/<loc>([^<]+)/g)].map((m) => m[1]).sort();
if (locations(before).join() !== locations(after).join()) fail('the sitemap names other addresses');
// The listings of the examples, with the compiler's words, say what they said.
const listings = (file) =>
  [...readFileSync(file, 'utf8').matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/g)].map((m) =>
    m[1].replace(/<[^>]+>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim());
const examples = old.filter((f) => /^examples\/.+\/index\.html$/.test(f));
let count = 0;
for (const f of examples) {
  if (!existsSync(`${after}/${f}`)) continue;
  const now = listings(`${after}/${f}`);
  for (const l of listings(`${before}/${f}`)) {
    count++;
    if (!now.includes(l)) fail(`${f}: a listing is not there any more: ${l.slice(0, 80)}`);
  }
}
console.log(`${count} listings of ${examples.length} example pages compared`);
console.log(bad ? `${bad} failures` : 'compare: all the same');
process.exit(bad ? 1 : 0);
