// The one script of this site. It loads nothing but the worker, and the worker loads the checker only when somebody presses Check.
// The text is handed to the worker of this tab and goes nowhere else. A link that carries a text holds it after the "#",
// which a browser never sends to a server.
(() => {
  const $ = (id) => document.getElementById(id);
  const root = $("try");
  const source = $("source");
  const EXAMPLES = [
    {
      "id": "true",
      "tag": "A true claim",
      "title": "The larger of two numbers",
      "text": "from Prim.Native.Nat use ℕ, ◌≤◌\nfrom native.Bool use leb\nfrom std.Bool use cond\n\n-- fn larger(a: u32, b: u32) -> u32 { if a <= b { b } else { a } }\nlarger : ℕ → ℕ → ℕ\nlarger a b = cond (leb a b) b a\n\n-- For every a and b, the result is at least both.\nlarger_is : (a b : ℕ) → (a ≤ larger a b) × (b ≤ larger a b)\nunfolding larger\nlarger_is a b = grind\n",
      "about": "In Rust this is `if a <= b { b } else { a }`. The theorem says the result is never below a or b, for every a and b, not only for the ones you tried. The numbers here are unbounded, not u32.",
      "expect": "Expected answer: Accepted."
    },
    {
      "id": "false",
      "tag": "A false claim",
      "title": "The same function, a wrong claim",
      "text": "from Prim.Native.Nat use ℕ\nfrom std.Path use ◌≡◌\nfrom native.Bool use leb\nfrom std.Bool use cond\n\n-- fn larger(a: u32, b: u32) -> u32 { if a <= b { b } else { a } }\nlarger : ℕ → ℕ → ℕ\nlarger a b = cond (leb a b) b a\n\n-- Wrong: the result is always a.\nlarger_is : (a b : ℕ) → larger a b ≡ a\nunfolding larger\nlarger_is a b = grind\n",
      "about": "The claim is that the result is always a. The checker refuses it and names numbers that break it, so you can see what is wrong.",
      "expect": "Expected answer: Refused, with a counterexample."
    },
    {
      "id": "hole",
      "tag": "A hole to fill",
      "title": "Almost a proof",
      "text": "from Prim.Native.Nat use ℕ, ◌≤◌\nfrom native.Bool use leb\nfrom std.Bool use cond\n\n-- fn larger(a: u32, b: u32) -> u32 { if a <= b { b } else { a } }\nlarger : ℕ → ℕ → ℕ\nlarger a b = cond (leb a b) b a\n\n-- Replace ?proof with grind, then check again.\nlarger_is : (a b : ℕ) → (a ≤ larger a b) × (b ≤ larger a b)\nunfolding larger\nlarger_is a b = ?proof\n",
      "about": "The proof is missing: `?proof` is a hole, and the checker shows the goal that it has to fill. Replace `?proof` with `grind`, which joins arithmetic and case splits, and check again.",
      "expect": "Expected answer: Not finished, with the goal."
    },
    {
      "id": "induction",
      "tag": "An induction",
      "title": "Summing two lists",
      "text": "from Prim.Native.Nat use ℕ, ◌+◌\nfrom native.Nat use add_assoc, zero-add\nfrom std.List use List, [], ◌++◌, ◌∷◌\nfrom std.Path use sym, ◌≡◌\n\n-- sum is a loop over the list, written as a recursive function.\nsum : List ℕ → ℕ\nsum = elim [ [] ↦ 0 | x ∷ (r → ih) ↦ x + ih ]\n\n-- Summing two lists joined end to end gives the two sums added.\n-- Induction is recursion: the second clause uses the proof for the shorter list.\nsum-append : (xs ys : List ℕ) → sum (xs ++ ys) ≡ sum xs + sum ys\nunfolding sum\nsum-append [] ys = sym (zero-add (sum ys))\nsum-append (x ∷ xs) ys = simp (sum-append xs ys, add_assoc)\n",
      "about": "`sum` is a loop written as a recursive function. Induction is recursion too: the second clause of the proof uses the proof for the shorter list.",
      "expect": "Expected answer: Accepted."
    },
    {
      "id": "index",
      "tag": "A bounds check",
      "title": "An index that stays inside",
      "text": "from Prim.Native.Nat use ℕ, ◌-◌, ◌<◌\n\n-- v[len - 1 - i] is inside v when i is.\nmirror-index : (len i : ℕ) → i < len → len - 1 - i < len\nmirror-index len i h = omega\n",
      "about": "In Rust, `v[len - 1 - i]` is in bounds when `i` is. `omega` settles claims of this kind about numbers: sums, differences, orderings.",
      "expect": "Expected answer: Accepted."
    }
  ];
  // A module with one `try_table`: a browser that cannot validate it has no WebAssembly exceptions, and the checker needs them.
  const probe = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 8, 1, 6, 0, 31, 64, 0, 11, 11]);
  const can = typeof Worker === "function" && typeof DecompressionStream === "function" && typeof WebAssembly === "object" && WebAssembly.validate(probe);
  if (!can) {
    $("unsupported").hidden = false;
    $("check").disabled = true;
    $("share").disabled = true;
    return;
  }
  const files = {
    "antt.wasm.gz": { bytes: Number(root.dataset.wasmBytes), sha: root.dataset.wasmSha },
    "std.bin.gz": { bytes: Number(root.dataset.packBytes), sha: root.dataset.packSha },
  };
  const totalBytes = Number(root.dataset.bytes);
  const mb = (n) => (n / 1e6).toFixed(1);
  let worker = null;
  let last = 0;          // the number of the last check: counted up for ever, so that no answer is taken for another check's
  let busy = false;      // a check is running
  let checked = null;    // the text that was sent: a verdict stands only beside exactly this text
  let current = null;    // the example that the editor still holds unchanged, or null

  const say = (text) => { $("progress").textContent = text; };
  const announce = (text) => { $("announce").textContent = text; };

  // `code` in a sentence becomes <code>
  function setAbout(parts) {
    const p = $("about");
    p.replaceChildren();
    parts.split("`").forEach((piece, i) => {
      if (!piece) return;
      if (i % 2) { const c = document.createElement("code"); c.textContent = piece; p.append(c); } else p.append(piece);
    });
  }

  function show(kind, result, meaning, said) {
    const box = $("verdict");
    box.hidden = false;
    box.className = `verdict ${kind}`;
    $("result").textContent = result;
    $("meaning").textContent = meaning;
    $("said").textContent = said;
    $("said").parentElement.hidden = said === "";
    announce(`${result} ${meaning}`);
  }

  function hide() { $("verdict").hidden = true; announce(""); }

  function bar(value) {
    const b = $("bar");
    if (value === null) { b.hidden = true; return; }
    b.hidden = false;
    b.value = value;
  }

  let fromCheck = false; // Check had the focus when the run disabled it

  function idle() {
    busy = false;
    bar(null);
    $("check").disabled = false;
    // a disabled button loses the focus: hand it back, unless the reader has moved on
    if (fromCheck && [document.body, $("check"), $("stop")].includes(document.activeElement)) $("check").focus();
    fromCheck = false;
    $("stop").disabled = true;
    source.readOnly = false;
    for (const b of document.querySelectorAll("#examples button")) b.disabled = false;
    $("share").disabled = false;
  }

  function working() {
    busy = true;
    fromCheck = document.activeElement === $("check");
    $("check").disabled = true;
    $("stop").disabled = false;
    source.readOnly = true;
    for (const b of document.querySelectorAll("#examples button")) b.disabled = true;
    $("share").disabled = true;
  }

  function drop() {
    worker?.terminate();
    worker = null;
  }

  function mark() {
    for (const b of document.querySelectorAll("#examples button")) b.setAttribute("aria-pressed", String(b.dataset.id === current?.id));
  }

  function choose(example, fromLink, quiet) {
    current = example;
    source.value = example.text;
    setAbout(example.about);
    hide();
    say(fromLink ? "Nothing has been checked yet. Press Check." : example.expect);
    $("shared").textContent = "";
    mark();
    if (!quiet) history.replaceState(null, "", `#e=${example.id}`);
  }

  // The text of a link: UTF-8 as base64url, after "#t="
  function encode(text) {
    let binary = "";
    for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  }
  function decode(code) {
    const binary = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  }

  // Shows a text that a link carries. Nothing is checked until the reader presses Check.
  function load(text) {
    source.value = text;
    current = null;
    mark();
    setAbout("This text came from a link. It is shown here as it was written, and nothing has been checked yet. Read it before you run it.");
    hide();
    say("Press Check to check it.");
    $("shared").textContent = "";
  }

  // "#proof=" and encodeURIComponent of the text, as the book and Rattle Shed write it. Split at "&" before decoding, so that
  // "+" and an encoded "&" stay in the text and further fields such as "&lesson=" are left out. null if it cannot be read.
  function proofText() {
    if (location.hash.length > 8000) return null;
    try { return decodeURIComponent(location.hash.slice("#proof=".length).split("&", 1)[0]) || null; } catch { return null; }
  }

  function fromAddress(initial) {
    const hash = location.hash.slice(1);
    const named = /^e=([\w-]+)$/.exec(hash);
    const own = /^t=(.*)$/.exec(hash);
    const example = named && EXAMPLES.find((e) => e.id === named[1]);
    if (example) { choose(example, false); return true; }
    if (hash.startsWith("proof=")) {
      const text = proofText();
      if (text !== null) {
        load(text);
      } else if (initial) {
        choose(EXAMPLES[0], false, true);
        setAbout("The text in this link could not be read, so the first example is shown instead. The link may have been cut off on the way, or be too long.");
      } else {
        // the reader is on the page already: what is in the editor stays
        hide();
        say("The text in this link could not be read, so the editor is unchanged. The link may have been cut off on the way, or be too long.");
      }
      return true;
    }
    if (own) {
      try {
        load(decode(own[1]));
        return true;
      } catch {
        choose(EXAMPLES[0], false, true);
        setAbout("The text in this link could not be read, so the first example is shown instead. The link may have been cut off on the way.");
        return true;
      }
    }
    return false;
  }

  /** The declarations that the checker says it admitted, from its summary line, or null if there is none. */
  function admitted(text) {
    const m = /(\d+) declaration\(s\) admitted/.exec(text);
    return m ? Number(m[1]) : null;
  }
  const count = (re, text) => Number(re.exec(text)?.[1] ?? 0);

  function answer(m) {
    const seconds = (m.ms / 1000).toFixed(1);
    const said = m.text.trim();
    if (source.value !== checked) {
      // cannot happen while the editor is read-only; if it does, the answer is for another text
      hide();
      say("The text has changed. Press Check.");
    } else if (m.failedToLoad) {
      show("unsettled", "The checker did not load.", "Nothing was checked. Try again, or check your connection.", m.trap);
      say("");
    } else if (m.status === 0 && admitted(said) === 0) {
      show("unsettled", "Nothing to check.", "The text has no declaration, so there is nothing that AnTT could accept or refuse.", said);
      say("");
    } else if (m.status === 0 && admitted(said) === null) {
      // exit status 0 without the checker's own summary: not a verdict that this page will call a yes
      show("unsettled", "No verdict.", "The checker ended without saying what it admitted.", said);
      say("");
    } else if (m.status === 0 && (count(/(\d+) with holes/, said) > 0 || count(/(\d+) axioms?\b/, said) > 0)) {
      // a hole or an axiom is not a proof: this page does not call it a yes
      show("unsettled", "No verdict.", "The text has a hole or an axiom, so it is not a finished proof.", said);
      say("");
    } else if (m.status === 0) {
      show("proved", "Accepted.", `AnTT checked every declaration in ${seconds} s.`, said);
      say("");
    } else if (m.status === 1 && count(/(\d+) with holes/, said) > 0 && count(/(\d+) rejected/, said) === 0) {
      // refused only because a hole is left: the goal in the answer says what to fill in
      show("unsettled", "Not finished.", "The text has a hole, a place marked with ?. It is not a proof yet, and the answer shows the goal that the hole has to fill.", said);
      say("");
    } else if (m.status === 1) {
      show("refused", "Refused.", `AnTT does not accept this text. It answered in ${seconds} s.`, said);
      say("");
    } else if (m.status === null) {
      const stack = /call stack/i.test(m.trap || "");
      show("unsettled", "No verdict.", stack
        ? "The browser’s own stack ran out before the checker’s limit did. That says nothing about whether your text is right."
        : "The checker stopped before it could answer. That says nothing about whether your text is right.", said);
      say("");
      drop();
    } else {
      show("unsettled", "No verdict.", "The checker could not tell, and its words say why. That says nothing about whether your text is right.", said);
      say("");
    }
    idle();
  }

  let shownMb = -1;
  function start() {
    const mine = new Worker("/try/worker.js", { type: "module" });
    worker = mine;
    shownMb = -1;
    mine.onmessage = ({ data }) => {
      if (mine !== worker || data.id !== undefined && data.id !== last) return;   // an old worker or an old check
      if (data.type === "loading") {
        const got = Math.min(data.bytes, data.total);
        bar(got / data.total);
        // the words change by whole megabytes only, so that a screen reader is not read every chunk
        const whole = Math.floor(got / 1e6);
        if (whole !== shownMb) {
          shownMb = whole;
          say(data.fromCache
            ? `Taking the checker from this browser’s copy: ${mb(got)} of ${mb(data.total)} MB, no download.`
            : `Loading the checker from this site: ${mb(got)} of ${mb(data.total)} MB.`);
        }
      } else if (data.type === "preparing") {
        bar(null);
        say("Preparing the checker…");
      } else if (data.type === "checking") {
        bar(null);
        say("Checking…");
      } else if (data.type === "done" && busy) {
        answer(data);
      }
    };
    mine.onerror = () => {
      if (mine !== worker) return;
      drop();
      show("unsettled", "The checker did not load.", "Nothing was checked. Try again, or check your connection.", "");
      say("");
      idle();
    };
  }

  $("check").addEventListener("click", () => {
    if (busy) return;
    if (!worker) start();
    last += 1;
    checked = source.value;
    working();
    hide();
    say("Starting…");
    worker.postMessage({ type: "check", id: last, version: root.dataset.version, files, source: checked });
  });

  $("stop").addEventListener("click", () => {
    if (!busy) return;
    drop();
    hide();
    say("Stopped. Nothing was decided.");
    idle();
    $("check").focus();
  });

  $("share").addEventListener("click", async () => {
    if (busy) return;
    const link = `${location.origin}${location.pathname}#t=${encode(source.value)}`;
    history.replaceState(null, "", link);
    const note = link.length > 4000 ? " It is long, and some chat programs cut long links." : "";
    let copied = false;
    try { await navigator.clipboard.writeText(link); copied = true; } catch { /* no permission, or not a secure page */ }
    $("shared").textContent = (copied
      ? "Link copied. It holds your text after the #, which your browser does not send to any server."
      : "The link is now in the address bar: copy it from there. It holds your text after the #, which your browser does not send to any server.") + note;
  });

  // A verdict stands only beside the text that was checked.
  source.addEventListener("input", () => {
    if (current && source.value !== current.text) { current = null; mark(); }
    $("shared").textContent = "";
    if (location.hash) history.replaceState(null, "", location.pathname);
    if (!$("verdict").hidden) {
      hide();
      say("The text has changed. Press Check.");
    }
  });

  const list = $("examples");
  for (const example of EXAMPLES) {
    const item = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "example";
    b.dataset.id = example.id;
    b.setAttribute("aria-pressed", "false");
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = example.tag;
    const title = document.createElement("span");
    title.textContent = example.title;
    b.append(tag, title);
    b.addEventListener("click", () => { if (!busy) choose(example, false); });
    item.append(b);
    list.append(item);
  }
  // A proof link ends a running check, whose answer would be for another text; other changes wait until it is over.
  window.addEventListener("hashchange", () => {
    if (busy) {
      if (!location.hash.startsWith("#proof=")) return;
      drop();
      idle();
    }
    fromAddress(false);
  });
  if (!fromAddress(true)) choose(EXAMPLES[0], false, true);
})();
