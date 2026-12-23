# The website of Rattle

This is the source of <https://rattlefoundation.org>, the website of [rattle-foundation/rattle](https://github.com/rattle-foundation/rattle), an independent community project that isn't affiliated with Anthropic.

The pages are written in TypeScript and React (React Router 8, Tailwind CSS 4) and are all rendered to static files when the site is built. They work without a script; a script adds the system detection and the copy button. `static/try/try.js` on `/check/` runs the AnTT proof checker in a worker of the visitor's tab. A page loads nothing from another server, and each page carries a content security policy that says so.

| File | What it is |
|---|---|
| `app/` | The pages and their parts. `app/tokens.css` holds the colours, fonts and measures shared with the documentation site |
| `site.toml` | The current release and its sizes. A new release changes this file (and adds `data/releases/TAG.json`, made by `release_data.py`) |
| `static/` | Files served as they are: install scripts, fonts, logo, icons |
| `pages/speed.html` | The text of `/speed/`, with the numbers as the benchmark's script writes them |
| `scripts/` | What the build runs: reads `site.toml`, the releases and `examples/`, and puts `out/` together |
| `static/try/` | The script (with the examples) and worker of the check page. `antt.wasm.gz` and `std.bin.gz` (the checker and its library) are built from the repository and are not in git: `antt/tools/wasm/` builds them, `fetch.py` downloads them |
| `tests/check.mjs` | Looks for broken links, missing titles, wrong release facts and the like |
| `tests/layout.mjs` | Measures every page in Chrome at 17 widths, from a small phone to a wide screen |
| `tests/try.mjs` | Drives the check page in Chrome, Firefox and Safari's engine: no answer but the checker's own exit 0 shows "Accepted"; the examples, links, the cache and "no request to another server" are tested too |

To see a change, you need Node 24 and Python 3.11 or newer:

```sh
python fetch.py
npm ci --ignore-scripts
npm run build
node tests/check.mjs --links
node tests/layout.mjs
npm run preview
```

Every number and every compiler output on the pages has to come from a real run or from the repository. Pull requests are welcome, a typo included.

The text and code are under [Apache 2.0](LICENSE), the fonts under the [SIL Open Font License](static/fonts/LICENSE.txt).

## Open a proof in the editor

Append `#proof=` and the result of `encodeURIComponent(source)` to `/check/`.
For example, a link to [a small proof with a hole](https://rattle-foundation.github.io/check/#proof=id%20%3A%20%28A%20%3A%20Type%200%29%20%E2%86%92%20A%20%E2%86%92%20A%0Aid%20A%20x%20%3D%20%3Fgoal) fills the editor. Only Check starts the checker.
The fragment stays in the browser. Anyone with the link can read the proof,
and the browser may save it in history. Keep the encoded fragment within
8,000 characters including the hash. Extra fields such as Rattle Shed's
`&lesson=` are ignored.
