# The website of Rattle

This is the source of <https://rattle-foundation.github.io>, the website of [rattle-foundation/rattle](https://github.com/rattle-foundation/rattle), an independent community project that isn't affiliated with Anthropic.

It is plain HTML and one style sheet. The only script is `static/try/try.js`, on the page `/check/`, which runs the AnTT proof checker in a worker of the visitor's tab; `check.py` allows that script and no other. A page loads nothing from another server.

| File | What it is |
|---|---|
| `pages/` | The text of each page |
| `site.toml` | The current release and its sizes. A new release changes this file |
| `static/` | Style, fonts, logo |
| `docs.toml`, `docs.py` | The pages of `/docs/`: which Markdown files of the repository, in which order. Their text is read at the `tag` of `site.toml`, so it is never copied here, and a new release moves them |
| `build.py` | Puts the pages together into `out/` |
| `check.py` | Looks for broken links, missing titles and the like |
| `static/try/` | The script (with the examples) and worker of the check page. `antt.wasm.gz` and `std.bin.gz` (the checker and its library) are built from the repository and are not in git: `antt/tools/wasm/` builds them |
| `tests/try.mjs` | Drives the check page in Chrome, Firefox and Safari's engine: no answer but the checker's own exit 0 shows "Accepted"; the examples, links, the cache and "no request to another server" are tested too |
| `layout.py` | Measures every page in Chrome at 16 widths, from a small phone to a wide screen |

To see a change, you need Python 3.11 or newer and Git:

```sh
python -m pip install --require-hashes --only-binary=:all: -r requirements.txt
python build.py
python check.py --links
python layout.py
python -m http.server --directory out
```

The first build clones the repository's release tag into `docs-source/`. With a clone of your own that has the tag, set `DOCS_REPO` to its folder. `check.py` follows every link of the docs into the repository at that tag; with `--links` it does not open the other links that the docs' own text has.

Every number and every compiler output on the pages has to come from a real run or from the repository. Pull requests are welcome, a typo included.

The text and code are under [Apache 2.0](LICENSE), the fonts under the [SIL Open Font License](static/fonts/LICENSE.txt).
