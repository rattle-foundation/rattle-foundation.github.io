"""The pages of /docs/: the Markdown files of rattle-foundation/rattle, rendered at the tag of site.toml and never copied by hand.

docs.toml names the files and their order. The files are read from Git: from the repository that DOCS_REPO names, if that is
set, and otherwise from docs-source/, a clone without file contents that this module makes and that fetches what it reads."""
import functools, html, os, pathlib, posixpath, re, subprocess, tomllib, urllib.parse

from markdown_it import MarkdownIt

import examples

ROOT = pathlib.Path(__file__).parent
SITE = tomllib.loads((ROOT / "site.toml").read_text(encoding="utf-8"))
TAG, REPO = SITE["tag"], SITE["repo"]
TOC = tomllib.loads((ROOT / "docs.toml").read_text(encoding="utf-8"))["group"]
PAGES = [p | {"group": g["name"]} for g in TOC for p in g["pages"]]
BY_FILE = {p["file"]: p for p in PAGES}
BOOK = "https://proofsallthewaydown.com/"


def git(*args, repo):
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True).stdout.decode("utf-8")


@functools.cache
def source():
    """The repository that holds the tag."""
    if os.environ.get("DOCS_REPO"):
        return pathlib.Path(os.environ["DOCS_REPO"])
    repo = ROOT / "docs-source"
    if not repo.is_dir():
        subprocess.run(["git", "clone", "--quiet", "--depth", "1", "--filter=blob:none", "--no-checkout", "--branch", TAG, REPO, str(repo)], check=True)
    elif subprocess.run(["git", "-C", str(repo), "rev-parse", "--quiet", "--verify", f"refs/tags/{TAG}"], capture_output=True).returncode:
        git("fetch", "--quiet", "--depth", "1", "--filter=blob:none", "origin", "tag", TAG, repo=repo)
    return repo


@functools.cache
def tree():
    """(files, folders) of the repository at the tag."""
    files = set(git("ls-tree", "-r", "-z", "--name-only", f"refs/tags/{TAG}", repo=source()).split("\0")) - {""}
    folders = {"/".join(f.split("/")[:i]) for f in files for i in range(f.count("/") + 1)}
    return files, folders


@functools.cache
def read(path):
    if path not in tree()[0]:
        raise SystemExit(f"docs: {path} is not at {TAG}; correct docs.toml")
    return git("show", f"refs/tags/{TAG}:{path}", repo=source())


# GitHub's markdown is CommonMark with tables and strikethrough. Raw HTML is read only to be thrown away (comments) or shown as text.
MD = MarkdownIt("commonmark", {"html": True}).enable(["table", "strikethrough"])


def raw_html(self, tokens, i, options, env):
    rest = re.sub(r"<!--.*?-->", "", tokens[i].content, flags=re.S)
    return html.escape(rest, quote=False) if rest.strip() else ""


def code_block(self, tokens, i, options, env):
    text = tokens[i].content
    lang = (tokens[i].info.split() or [""])[0]
    # The same bold contract lines as on the pages of "Rattle by example".
    shown = examples.code(text) if lang == "rattle" else html.escape(text.rstrip("\n"), quote=False)
    return f'<pre tabindex="0"><code>{shown}</code></pre>\n'


MD.add_render_rule("html_block", raw_html)
MD.add_render_rule("html_inline", raw_html)
MD.add_render_rule("fence", code_block)
MD.add_render_rule("code_block", code_block)
MD.add_render_rule("table_open", lambda *a: '<div class="scroll" tabindex="0">\n<table>\n')
MD.add_render_rule("table_close", lambda *a: "</table>\n</div>\n")


def plain(inline):
    """The text of an inline token as a reader sees it."""
    return "".join(c.content if c.type in ("text", "code_inline") else " " if c.type in ("softbreak", "hardbreak") else "" for c in inline.children or [])


def slugger():
    """GitHub's names for headings, so that a link to a section of the file on GitHub works here too."""
    seen = {}

    def slug(text):
        base = re.sub(r"[^\w\- ]", "", text.strip().lower()).replace(" ", "-")
        name, n = base, seen.get(base, 0)
        while name in seen:
            n += 1
            name = f"{base}-{n}"
        seen[base] = n
        seen.setdefault(name, 0)
        return name

    return slug


def rewrite(href, path):
    """A link of the file `path`: to the page here if the target is one, else to GitHub at the tag."""
    url = urllib.parse.urlsplit(href)
    if url.scheme or url.netloc:
        m = re.fullmatch(rf"{re.escape(REPO)}/(?:blob|tree)/(?:main|{re.escape(TAG)})/([^?#]*)(#.*)?", href)
        if m and m[1] in BY_FILE:
            return f"/docs/{BY_FILE[m[1]]['url']}/{m[2] or ''}"
        return href
    if not url.path:
        return href
    fragment = f"#{url.fragment}" if url.fragment else ""
    target = urllib.parse.unquote(url.path)
    target = posixpath.normpath(target.lstrip("/") if target.startswith("/") else posixpath.join(posixpath.dirname(path), target))
    if target == "..":
        return REPO + fragment
    if target.startswith("../"):  # GitHub's own pages of a repository, as ../../security/advisories/new
        return f"{REPO}/{target.lstrip('./')}{fragment}"
    if target == ".":
        return f"{REPO}/tree/{TAG}{fragment}"
    files, folders = tree()
    if target in folders and target + "/README.md" in BY_FILE:
        target += "/README.md"
    if target in BY_FILE:
        return f"/docs/{BY_FILE[target]['url']}/{fragment}"
    if target in files:
        return f"{REPO}/blob/{TAG}/{urllib.parse.quote(target)}{fragment}"
    if target in folders:
        return f"{REPO}/tree/{TAG}/{urllib.parse.quote(target)}{fragment}"
    print(f"docs: {path} links to {href}, which is not at {TAG}")
    return f"/docs/missing/{target}{fragment}"  # check.py fails on it


@functools.cache
def parse(path):
    """(tokens, headings) of a file: headings are (level, id, text), and every link already points where it goes from the site."""
    tokens = MD.parse(read(path))
    slug, headings = slugger(), []
    for i, token in enumerate(tokens):
        if token.type == "heading_open":
            text = plain(tokens[i + 1])
            token.attrSet("id", slug(text))
            headings.append((int(token.tag[1]), token.attrGet("id"), text))
        for child in token.children or []:
            if child.type == "image":
                raise SystemExit(f"docs: {path} has an image; the docs pages load nothing")
            if child.type == "link_open":
                child.attrSet("href", rewrite(child.attrGet("href"), path))
    return tokens, headings


def body(path):
    """The HTML of a file below its title, and its headings."""
    tokens, headings = parse(path)
    if not tokens or tokens[0].type != "heading_open" or tokens[0].tag != "h1":
        raise SystemExit(f"docs: {path} does not begin with a title")
    out = MD.renderer.render(tokens[3:], MD.options, {})
    # The names of the reference's rules, as r[closure.syntax], stay as text, on a line of their own.
    out = re.sub(r"<p>r\[([\w.\-]+)\]\n", r'<p><span class="rule">r[\1]</span>', out)
    # A link to each section, beside its heading and not inside it, so that the heading's name stays the text.
    def linked(m):
        label = html.escape(next(t for _, i, t in headings if i == m[2]))
        return f'<div class="head h{m[1]}"><h{m[1]} id="{m[2]}">{m[3]}</h{m[1]}><a class="anchor" href="#{m[2]}" aria-label="Link to the section {label}">#</a></div>'

    out = re.sub(r'<h([2-6]) id="([^"]*)">(.*?)</h\1>', linked, out, flags=re.S)
    return out, headings


def inline_code(text):
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", html.escape(text, quote=False))


def menu(current):
    out = ['<ul><li><a href="/docs/">All documentation</a></li></ul>']
    for group in TOC:
        here = any(p["url"] == current for p in group["pages"])
        items = "".join(f'<li><a href="/docs/{p["url"]}/"{" aria-current=page" if p["url"] == current else ""}>{html.escape(p["name"])}</a></li>' for p in group["pages"])
        out.append(f'<details{" open" if here else ""}>\n<summary>{group["name"]}</summary>\n<ul>{items}</ul>\n</details>')
    return "\n".join(out)


def contents(headings):
    """"On this page" for a long page."""
    shown = [h for h in headings if h[0] in (2, 3)]
    if len(shown) > 24:
        shown = [h for h in shown if h[0] == 2]
    if len(shown) < 4:
        return ""
    items = "".join(f'<li class="h{level}"><a href="#{name}">{html.escape(text)}</a></li>' for level, name, text in shown)
    return f'<details class="toc">\n<summary>On this page</summary>\n<ul>{items}</ul>\n</details>'


def article(position):
    page = PAGES[position]
    text, headings = body(page["file"])
    title, path = headings[0][2], page["file"]
    steps = ""
    for other, label in ((position - 1, "Before"), (position + 1, "Next")):
        if 0 <= other < len(PAGES):
            steps += f'<li><a href="/docs/{PAGES[other]["url"]}/"><span>{label}</span>{html.escape(PAGES[other]["name"])}</a></li>'
        else:
            steps += "<li></li>"
    return f"""<div class="page docs">
<details class="docmenu">
<summary>Documentation menu</summary>
<nav class="docnav" aria-label="Documentation">
{menu(page["url"])}
</nav>
</details>
<nav class="docnav docside" aria-label="Documentation">
{menu(page["url"])}
</nav>
<article id="content" class="doc">
<p class="crumb">{page["group"]}</p>
<h1 id="{headings[0][1]}">{html.escape(title)}</h1>
<p class="release">For {SITE_RELEASE}. <a href="{REPO}/blob/{TAG}/{path}">Source file</a> · <a href="{REPO}/edit/main/{path}">Edit this page</a> on GitHub. An edit shows here with a later release.</p>
{contents(headings)}
{text.strip()}
<div class="steps"><ul>{steps}</ul></div>
</article>
</div>"""


SITE_RELEASE = ""  # set by pages(), from the release data of build.py


def start():
    groups = ""
    for group in TOC:
        name = re.sub(r"\W+", "-", group["name"].lower())
        rows = "".join(f'<li><a href="/docs/{p["url"]}/">{html.escape(p["name"])}</a><p>{inline_code(p["about"])}</p></li>' for p in group["pages"])
        groups += f'<section aria-labelledby="{name}">\n<h2 id="{name}">{group["name"]}</h2>\n<ul class="index">{rows}</ul>\n</section>\n'
    return f"""<div class="page">
<div class="opening">
<h1>Rattle documentation</h1>
<p class="lede">Write programs in Rattle, prove what they do, and see what such a proof means. These pages are for {SITE_RELEASE}.</p>
<div class="row"><a class="button" href="/docs/first-proof/">Write your first proof</a><a class="second" href="/install/">Install Rattle</a></div>
</div>
<section aria-labelledby="after">
<h2 id="after">After your first proof</h2>
<div class="body">
<p>Read <a href="{BOOK}"><cite>Proofs All the Way Down</cite></a>, a book by jsl about learning Rattle and the ideas inside its compiler. It is jsl’s own project.</p>
</div>
</section>
{groups}</div>"""


def pages(release):
    """Yields (address, meta, body) for the start page and each file of docs.toml."""
    global SITE_RELEASE
    SITE_RELEASE = release
    yield "/docs/", {"title": "Rattle documentation: language, proofs and tools", "description": f"The documentation of Rattle, {release}: your first proof, the language reference, the libraries, AnTT, and what a proof means."}, start()
    for i, page in enumerate(PAGES):
        out = article(i)
        title = parse(page["file"])[1][0][2]
        title = f"{title} · Rattle docs" if len(title) <= 56 else f"{page['name']} · Rattle docs"
        about = page["about"].replace("`", "")
        yield f"/docs/{page['url']}/", {"title": title, "description": f"{about} Rattle documentation for {release}.", "skip": "content", "raw": "yes"}, out
