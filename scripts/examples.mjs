// The pages of "Rattle by example": /examples/ and /examples/NAME/.
//
// Every program is a package of cargo-rattle in examples/NAME/ (Rattle.json, src/, specs/, proofs/). The code on a page is read
// from those files, and the compiler's words from examples/out/NAME/{proved,broken}.txt, which examples/run.sh writes. Nothing is
// typed twice. examples/NAME/broken/ holds the files that differ in the deliberately wrong version. examples/NAME/page.html is the
// text: "key: value" lines, a blank line, then HTML with these lines standing alone:
//   {{code PATH}}  a file of the package    {{pair}}  the refused and the proved version
//   {{program}}    the functions of the page {{output}}  the output of a proved run    {{run}}  what the proved program prints.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const DIR = fileURLToPath(new URL('../examples', import.meta.url));
const PACKAGE = 'Rattle 0.1.0'; // the compiler package that run.sh proved the programs with; the outputs on the pages are from it

const readText = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const read = (name, path) => readText(join(DIR, name, path));
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const cap = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>');

function headBody(text) {
  const at = text.indexOf('\n\n');
  const meta = Object.fromEntries(text.slice(0, at).split('\n').map((l) => [l.slice(0, l.indexOf(': ')), l.slice(l.indexOf(': ') + 2)]));
  return [meta, text.slice(at + 2).trim()];
}

const names = () => readText(join(DIR, 'order.txt')).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

// The indexes of the lines of a contract: from `requires` or `ensures` to the brace that closes it.
function contractLines(lines) {
  const bold = new Set();
  let depth = 0;
  const braces = (s) => (s.match(/\{/g)?.length ?? 0) - (s.match(/\}/g)?.length ?? 0);
  lines.forEach((line, i) => {
    if (!depth && /^\s*(requires|ensures)/.test(line)) {
      bold.add(i);
      depth = braces(line);
    } else if (depth) {
      bold.add(i);
      depth += braces(line);
    }
  });
  return bold;
}

// A listing as plain text. The contract lines are bold, in one run, so that a copy has the same line breaks as the file.
function code(text) {
  const rows = text.replace(/\n+$/, '').split('\n');
  const bold = contractLines(rows);
  const out = [];
  let run = [];
  [...rows, null].forEach((line, i) => {
    if (line !== null && bold.has(i)) {
      run.push(esc(line));
      return;
    }
    if (run.length) {
      out.push(`<b>${run.join('\n')}</b>`);
      run = [];
    }
    if (line !== null) out.push(esc(line));
  });
  return out.join('\n');
}

// A `pre` with a listing. The lines in `changed` get the colour of the change as a background behind the text, in a gradient
// at the height of their line, so that they are plain lines of text and nothing in the markup splits them.
function block(text, changed = new Set()) {
  const rows = text.replace(/\n+$/, '').split('\n');
  const marks = [];
  for (let i = 0; i < rows.length; i++) {
    if (!changed.has(i)) continue;
    let j = i;
    while (changed.has(j + 1)) j++;
    marks.push([i, j - i + 1]);
    i = j;
  }
  const style = marks.length
    ? ` style="background-image: ${marks.map(() => 'linear-gradient(var(--mark), var(--mark))').join(', ')}; background-repeat: no-repeat; ` +
      `background-size: ${marks.map(([, n]) => `100% ${n}lh`).join(', ')}; background-position: ${marks.map(([s]) => `0 calc(1rem + ${s}lh)`).join(', ')}"`
    : '';
  return `<pre class="code" tabindex="0"${style}><code>${code(text)}</code></pre>`;
}

// The item of `fn name`: its doc lines and attributes above, and everything to its closing brace. A method is moved to the left edge.
function fn(text, name, docs = false) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => new RegExp(`\\bfn ${name}\\b`).test(l));
  if (at < 0) throw new Error(`no fn ${name}`);
  const indent = lines[at].match(/^ */)[0];
  let start = at;
  while (start && (lines[start - 1].startsWith(`${indent}///`) || lines[start - 1].startsWith(`${indent}#[`))) start--;
  const end = lines.findIndex((l, i) => i >= at && l === `${indent}}`);
  return lines.slice(start, end + 1).filter((l) => docs || !l.trimStart().startsWith('///')).map((l) => l.slice(indent.length)).join('\n');
}

// The indexes of the lines of `mine` that are not in the longest common run of lines with `other`.
function changedLines(mine, other) {
  const a = mine.split('\n');
  const b = other.split('\n');
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const changed = new Set();
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) {
      i++;
      j++;
    } else if (j >= b.length || t[i + 1][j] >= t[i][j + 1]) changed.add(i++);
    else j++;
  }
  return changed;
}

function result(name, kind) {
  let text = readText(join(DIR, 'out', name, `${kind}.txt`)).split('\n---status\n')[0];
  const [body, ran] = text.split('\n---run\n');
  text = body;
  const seconds = text.match(/^seconds (.*)$/m)[1];
  text = text.replace(/\nexit \d+\nseconds .*/g, '').replace(/^\n+|\n+$/g, '');
  return { text, ran: (ran ?? '').trim(), seconds };
}

// What `prove` prints when it proves, without the checks of the kit and the closing note.
const provedLines = (text) => text.split('\n').filter((l) => !l.startsWith('    Checking the proof kit') && !l.startsWith('note:')).join('\n');

// The refusal, with the dump of what the checker knows left out (three dots stand for it).
function refusalLines(text) {
  const out = [];
  let skipping = false;
  let seen = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('    Checking the proof kit') || line.startsWith('     Proving')) continue;
    if (line.startsWith('error: ') && line.includes('has goals')) out.push(line, '…');
    else if (line.startsWith('    goal ')) {
      out.push(line);
      skipping = false;
      seen = true;
    } else if (line.startsWith('      -- no longer known')) skipping = true;
    else if (line.startsWith('      -- Take ') && seen && !skipping) {
      out.push('…'); // the values once more, in the proof's own names: too long for a page
      skipping = true;
    }
    else if (line.startsWith('      -- ') && !skipping && seen) out.push(line);
    else if (line.startsWith('    if a goal is false')) out.push('…');
    else if (line.startsWith('error: the proof of')) out.push(line);
  }
  return out.join('\n').replace(/\n…\n…/g, '\n…');
}

function answerHtml(text) {
  const shown = esc(text);
  return shown.replace(/(?<=and the goal fails, )(at [^\n]*)/g, '<b>$1</b>');
}

function pair(name, meta) {
  const f = meta.function;
  const good = fn(read(name, 'src/main.rt'), f);
  const bad = fn(read(name, 'broken/src/main.rt'), f);
  const badOut = result(name, 'broken').text;
  const goodOut = result(name, 'proved').text;
  const steps = goodOut.match(/Proved `[^`]+` \((\d+) steps, ([\d.]+)s\)/);
  const proved = esc(provedLines(goodOut)).replace('Proved', '<b>Proved').replace('\n        Made', '</b>\n        Made');
  return `<div class="pair">
<section class="refused">
<h3>Refused</h3>
${block(bad, changedLines(bad, good))}
<p class="result">${cap(meta.refused)}</p>
<p>${meta.refused_text}</p>
<details>
<summary>What it prints</summary>
<pre class="answer" tabindex="0"><code>${answerHtml(refusalLines(badOut))}</code></pre>
<p class="source">From <code>cargo-rattle prove</code> in ${PACKAGE}. Three dots stand for lines left out.</p>
</details>
</section>
<section class="proved">
<h3>Proved</h3>
${block(good, changedLines(good, bad))}
<p class="result">${cap(meta.proved)}</p>
<p>${meta.proved_text} The proof took ${steps[2]} seconds.</p>
<details>
<summary>What it prints</summary>
<pre class="answer" tabindex="0"><code>${proved}</code></pre>
<p class="source">From <code>cargo-rattle prove</code> in ${PACKAGE}, without the note at its end.</p>
</details>
</section>
</div>`;
}

// The functions that the page is about, with the contract in bold, and the whole file behind a button.
function program(name, meta) {
  const text = read(name, 'src/main.rt');
  let ghosts = text.split('\n').filter((l) => l.startsWith('ghost'));
  let shown;
  if (meta.show === '*') {
    shown = text.slice(0, text.indexOf('#[unconfined]')).trimEnd();
    ghosts = [];
  } else shown = (meta.show ?? meta.function).split(',').map((f) => fn(text, f.trim(), true)).join('\n\n');
  if (ghosts.length) shown = `${ghosts.join('\n')}\n\n${shown}`;
  const whole = `\n<details>\n<summary><code>src/main.rt</code>, the whole file with <code>main</code></summary>\n<p class="file"><code>src/main.rt</code></p>\n${block(text)}\n</details>`;
  const label = meta.show !== '*' ? 'Part of' : 'The first part of';
  return `<p class="file">${label} <code>src/main.rt</code>, without <code>main</code></p>\n${block(shown)}${whole}`;
}

const listing = (name, path) => `<p class="file"><code>${path}</code></p>\n${block(read(name, path))}`;

function filesBelow(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true }).map((f) => join(dir, f)).filter((f) => statSync(f).isFile());
}

// The commands that make the package, and where each file of the page goes. Only what is true of this package.
function makeStep(name) {
  const pkg = join(DIR, name);
  const files = ['src', 'specs', 'proofs'].flatMap((d) => filesBelow(join(pkg, d))).map((f) => relative(pkg, f).replaceAll('\\', '/')).sort();
  const defaultLib = readText(join(DIR, 'overflow', 'proofs', 'Lib.antt'));
  const own = files.filter((f) => !(f === 'proofs/Lib.antt' && read(name, f) === defaultLib));
  const commands = [`cargo-rattle new ${name}`, `cd ${name}`, ...(files.includes('specs/Lib.antt') ? ['mkdir specs'] : [])];
  const refers = files.some((f) => read(name, f).includes(`Rattle.${name}.`));
  const tags = own.map((f) => `<code>${f}</code>`);
  const listed = tags.length === 1 ? tags[0] : `${tags.slice(0, -1).join(', ')} and ${tags.at(-1)}`;
  let ref;
  for (const f of files) {
    const m = read(name, f).match(new RegExp(`Rattle\\.${name}\\.[a-z_.]+`));
    if (m) {
      ref = m[0].replace(/\.+$/, '');
      break;
    }
  }
  let text;
  if (own.length === 1 && own[0] === 'src/main.rt') {
    text = 'Then replace <code>src/main.rt</code>, which the command <code>new</code> wrote, with the whole file that is behind the first listing, since the listing itself stops before <code>main</code>.';
  } else {
    const taken = ['src/main.rt', 'proofs/Lib.antt'].filter((f) => own.includes(f)).map((f) => `<code>${f}</code>`);
    text = `Then replace or add these files, which are all below: ${listed}. The command <code>new</code> has written ${taken.join(' and ')} already, so ${taken.length === 1 ? 'that one is' : 'those two are'} replaced. For <code>src/main.rt</code>, copy the whole file that is behind the first listing, since the listing itself stops before <code>main</code>.`;
  }
  text += refers && ref ? ` The package has to be called <code>${name}</code>, because the code says <code>${ref}</code>.` : ` Call it <code>${name}</code> to get the output below.`;
  if (!own.includes('proofs/Lib.antt')) text += ' Leave the <code>proofs/Lib.antt</code> that <code>new</code> wrote as it is.';
  return `<h2>Make the package</h2>\n<pre class="plain" tabindex="0"><code>${commands.join('\n')}</code></pre>\n<p>${text}</p>\n<p>On Windows, <code>cargo-rattle run</code> works, and <code>cargo-rattle prove</code> needs the <a href="/install/#windows">proof kit</a>.</p>`;
}

function body(name, meta, source) {
  const out = [];
  const parts = source.split(/^\{\{(pair|output|run|program|code [^}]+)\}\}$/m);
  parts.forEach((part, i) => {
    if (i % 2 === 0) {
      if (i === 0) {
        const at = part.trim().indexOf('</p>');
        const [lede, rest] = [part.trim().slice(0, at), part.trim().slice(at + 4)];
        out.push(`${lede}</p>`, makeStep(name), rest.trim());
      } else out.push(part.trim());
      return;
    }
    if (part === 'pair') out.push(`<h2>${cap(meta.pair_title)}</h2>\n<p>${cap(meta.pair_lede)}</p>\n${pair(name, meta)}`);
    else if (part === 'program') out.push(program(name, meta));
    else if (part === 'output') out.push(`<pre class="plain" tabindex="0"><code>${esc(provedLines(result(name, 'proved').text))}</code></pre>`);
    else if (part === 'run')
      out.push(`<pre class="plain" tabindex="0"><code>cargo-rattle run</code></pre>\n<pre class="plain" tabindex="0"><code>${esc(result(name, 'proved').ran)}</code></pre>\n<p class="source">From <code>cargo-rattle run</code> in ${PACKAGE}. It also prints how the program was built, and four notes, before this; they are left out here.</p>`);
    else out.push(listing(name, part.slice(part.indexOf(' ') + 1)));
  });
  return out.filter(Boolean).join('\n');
}

export function examples() {
  const all = names();
  const list = [];
  const pages = [];
  all.forEach((name, i) => {
    const [meta, source] = headBody(read(name, 'page.html'));
    result(name, 'proved');
    list.push({ name, short: meta.short, one: meta.one });
    pages.push({ name, title: meta.pagetitle, description: meta.description, heading: meta.title, html: body(name, meta, source), position: i + 1, total: all.length });
  });
  for (const [i, p] of pages.entries()) {
    p.before = i > 0 ? { name: all[i - 1], short: list[i - 1].short } : null;
    p.next = i < all.length - 1 ? { name: all[i + 1], short: list[i + 1].short } : null;
  }
  return { list, pages };
}
