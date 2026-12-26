// Tests of the check page: "Accepted" may come from one place only, the checker's own exit status 0 after a full run.
// Everything else must read "No verdict" (or "Refused" where the checker refuses), and never "Accepted".
//
//   node tests/try.mjs OUT_DIR [chromium|firefox|webkit]
//   SKIP_HEAVY=1 leaves out the two tests that fill the module's memory; BROWSER_PATH names a browser to use.
//
// OUT_DIR is the built site (npm run build) with static/try/antt.wasm.gz and std.bin.gz put in out/try/.
// Needs Node 22 and Playwright (`npm i playwright`, `npx playwright install chromium firefox webkit`).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url);
const playwright = require("playwright");
const root = path.resolve(process.argv[2]);
const which = process.argv[3] ?? "chromium";
const mime = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
  if (!fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": mime[path.extname(p)] ?? "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const base = `http://localhost:${server.address().port}`;

const header = "from std.Nat use ℕ, zero, suc, ◌+◌\nfrom std.Path use refl, ◌≡◌\n\n";
const right = header.replace("zero, suc,", "zero,") + "add-zero : (n : ℕ) → n + zero ≡ n\nadd-zero n = refl\n";
const wrong = header + "add-one : (n : ℕ) → n + suc zero ≡ n\nadd-one n = refl\n";
const deep = (n) => header + "big : ℕ\nbig = " + "suc (".repeat(n) + "zero" + ")".repeat(n) + "\n";
const wide = (n) => header + Array.from({ length: n }, (_, i) => `d${i} : ℕ\nd${i} = suc (suc zero)\n`).join("");

const failures = [];
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failures.push(what); };
const browser = await playwright[which].launch(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {});

async function open(setup, hash = "") {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", error => ok(false, error.message));
  if (setup) await setup(page);
  await page.goto(`${base}/check/${hash}`);
  return page;
}
const shown = (page) => page.evaluate(() => {
  const v = document.getElementById("verdict");
  return v.hidden ? null : document.getElementById("result").textContent;
});
async function put(page, text) { await page.evaluate((t) => { document.getElementById("source").value = t; }, text); }
async function waitVerdict(page, ms = 180000) { await page.waitForFunction(() => !document.getElementById("verdict").hidden, null, { timeout: ms }); return shown(page); }

// A fragment is editor input only. Even a closing textarea tag must remain text.
{
  const text = right + "-- </textarea><img id=intruder src=/leak> + % &lesson= # ℕ";
  const requests = [];
  const page = await open(p => p.on("request", r => requests.push(r.url())),
    "#proof=" + encodeURIComponent(text) + "&lesson=lesson07.html");
  const value = () => page.inputValue("#source");
  ok(await value() === text && !await page.locator("#intruder").count(), "shared proof stays literal");
  ok(!requests.some(url => /intruder|leak|worker[.]js|[.]gz/.test(url)), "no proof or checker request on load");
  ok(await shown(page) === null, "no verdict on load");
  await page.click("#check");
  ok(await waitVerdict(page) === "Accepted.", "explicit check of shared proof");
  for (const fragment of ["%FF", "x".repeat(8000), ""]) {
    await page.evaluate(hash => new Promise(resolve => {
      window.addEventListener("hashchange", () => resolve(), { once: true });
      location.hash = "#proof=" + hash;
    }), fragment);
    ok(await shown(page) === null && await value() === text, "invalid link clears verdict and preserves edits");
  }
  await page.evaluate(() => { location.hash = "#proof=a+b"; });
  await page.waitForFunction(() => document.getElementById("source").value === "a+b");
  ok(await shown(page) === null, "literal plus survives a same-page link");
  await page.context().close();
}

{
  const page = await open(null, "#proof=%FF");
  ok((await page.textContent("#about")).includes("could not be read") && await shown(page) === null
    && await page.getAttribute("#examples button[data-id=true]", "aria-pressed") === "true"
    && (await page.inputValue("#source")).includes("larger_is"), "a damaged proof link says so, shows the first example and checks nothing");
  await page.context().close();
}

// Following a second link must detach an in-flight check, even before its worker loads.
{
  const page = await open(null, "#proof=" + encodeURIComponent(right));
  await page.evaluate(hash => {
    document.getElementById("check").click();
    location.hash = hash;
  }, "#proof=" + encodeURIComponent(wrong));
  await page.waitForFunction(t => document.getElementById("source").value === t, wrong);
  ok(await shown(page) === null && await page.isEnabled("#check") && await page.isEditable("#source"),
    "a new proof link cancels the previous check and waits for the reader");
  await page.click("#check");
  ok(await waitVerdict(page) === "Refused.", "the verdict belongs to the second proof");
  await page.context().close();
}

// 1. the two answers, and a right one after a wrong one
{
  const page = await open();
  await put(page, right); await page.click("#check");
  ok(await waitVerdict(page) === "Accepted.", "a right theorem is accepted");
  await put(page, wrong); await page.click("#check");
  await page.waitForFunction(() => document.getElementById("result").textContent !== "Accepted.");
  ok(await waitVerdict(page) === "Refused.", "a wrong theorem is refused");
  await put(page, right); await page.click("#check");
  await page.waitForFunction(() => document.getElementById("result").textContent === "Accepted.");
  ok(true, "a right theorem after a wrong one is accepted again");
  await page.context().close();
}

// 2. a limit: a text nested far deeper than the stack. Whatever ends it (the checker's own refusal or the browser's call stack), it is no verdict.
if (!process.env.SKIP_HEAVY) {
  const page = await open();
  await put(page, deep(30000)); await page.click("#check");
  const r = await waitVerdict(page);
  ok(r === "No verdict.", `a text that is too deep gives "No verdict" (got ${r})`);
  await put(page, right); await page.click("#check");
  await page.waitForFunction(() => document.getElementById("result").textContent === "Accepted.", null, { timeout: 180000 });
  ok(true, "the check after a limit is right again");
  await page.context().close();
}

// 3. the memory limit: a text that needs more than the module may hold
if (!process.env.SKIP_HEAVY) {
  const page = await open();
  // a text of some megabytes: the editor is hidden while it is set, or the browser spends minutes laying it out
  await page.evaluate((t) => { const e = document.getElementById("source"); e.style.display = "none"; e.value = t; document.getElementById("check").click(); }, wide(200000));
  const r = await waitVerdict(page);
  await page.evaluate(() => { document.getElementById("source").style.display = ""; });
  ok(r === "No verdict.", `a text that needs too much memory gives "No verdict" (got ${r})`);
  await put(page, wrong); await page.click("#check");
  await page.waitForFunction(() => document.getElementById("result").textContent === "Refused.", null, { timeout: 180000 });
  ok(true, "the check after the memory limit is right again");
  await page.context().close();
}

// 4. Stop in the middle of a check: nothing is shown, and a new check answers for itself
{
  const page = await open();
  await put(page, right); await page.click("#check");
  await page.waitForTimeout(40); await page.click("#stop");
  await page.waitForTimeout(1500);
  ok(await shown(page) === null, "Stop leaves no verdict, and an answer that was on its way does not appear");
  await put(page, wrong); await page.click("#check");
  ok(await waitVerdict(page) === "Refused.", "the check after Stop answers for its own text (not the stopped one)");
  await page.context().close();
}

// 5. a reload in the middle of a check
{
  const page = await open();
  await put(page, right); await page.click("#check");
  await page.waitForTimeout(60);
  await page.reload();
  await page.waitForTimeout(1500);
  ok(await shown(page) === null, "after a reload no old verdict is shown");
  await page.context().close();
}

// 6. the checker cannot be had (the file is missing, or the worker dies): no verdict, and certainly not Accepted
{
  const page = await open(async (p) => { await p.route("**/try/antt.wasm.gz*", (r) => r.abort()); });
  await put(page, right); await page.click("#check");
  const r = await waitVerdict(page, 60000);
  ok(r !== "Accepted." && r !== null, `a checker that cannot be fetched gives no "Accepted" (got ${r})`);
  await page.context().close();
}
{
  const page = await open(async (p) => { await p.route("**/try/antt.wasm.gz*", (r) => r.fulfill({ status: 200, body: Buffer.from("not a module") })); });
  await put(page, right); await page.click("#check");
  const r = await waitVerdict(page, 60000);
  ok(r !== "Accepted." && r !== null, `a checker that is not a module gives no "Accepted" (got ${r})`);
  await page.context().close();
}
{
  // the worker script itself fails to load
  const page = await open(async (p) => { await p.route("**/try/worker.js*", (r) => r.abort()); });
  await put(page, right); await page.click("#check");
  const r = await waitVerdict(page, 60000);
  ok(r !== "Accepted." && r !== null, `a worker that does not start gives no "Accepted" (got ${r})`);
  await page.context().close();
}

// 7. a verdict stands only beside the text that was checked: (a) edit after a verdict, (b) change the text while a check runs
{
  const page = await open();
  await put(page, right); await page.click("#check");
  ok(await waitVerdict(page) === "Accepted.", "setup: a right theorem is accepted");
  await page.click("#source"); await page.keyboard.press("End"); await page.keyboard.type(" ");
  ok(await shown(page) === null, "(a) after an edit the verdict is gone");
  ok((await page.textContent("#progress")).startsWith("The text has changed"), "(a) and the page says that the text has changed");
  await page.click("#examples button[data-id=false]");
  ok(await shown(page) === null, "(a) loading an example clears the verdict");
  await page.context().close();
}
{
  const page = await open();
  await put(page, right); await page.click("#check");
  // while it runs: the editor is read-only, the examples are disabled, and clicking them (even by script) changes nothing
  ok(await page.evaluate(() => document.getElementById("source").readOnly), "(b) the editor is read-only while a check runs");
  ok(await page.evaluate(() => [...document.querySelectorAll("#examples button")].every((b) => b.disabled)), "(b) the example buttons are disabled while a check runs");
  await page.evaluate(() => document.querySelector("#examples button[data-id=false]").click());
  await page.focus("#source"); await page.keyboard.type("xyz");
  ok(await page.evaluate((t) => document.getElementById("source").value === t, right), "(b) the text did not change while the check ran");
  const r = await waitVerdict(page);
  ok(r === "Accepted.", "(b) the verdict is for the text that was sent");
  ok(await page.evaluate((t) => document.getElementById("source").value === t, right), "(b) and it stands beside that text");
  await page.context().close();
}

// 8. what counts as a yes: nothing to check, imports only, a hole, an axiom, a module that is not there, a warning
{
  const page = await open();
  const answer = async (text) => { await put(page, text); await page.click("#check"); await page.waitForFunction(() => !document.getElementById("check").disabled, null, { timeout: 180000 }); return shown(page); };
  ok(await answer("") === "Nothing to check.", "an empty text: nothing to check");
  ok(await answer("-- only a comment\n") === "Nothing to check.", "only a comment: nothing to check");
  ok(await answer("from std.Nat use ℕ\n") === "Nothing to check.", "only imports: nothing to check");
  ok(await answer(header + "h : (n : ℕ) → n + zero ≡ n\nh n = ?x\n") === "Not finished.", "a hole is \"Not finished\", not a yes");
  ok(await answer(header + "axiom bad : (n : ℕ) → n + suc zero ≡ n\n") !== "Accepted.", "an axiom is not accepted");
  ok(await answer("from std.Nope use Foo\n\nx : Foo\nx = Foo\n") === "Refused.", "a module that is not there is refused");
  ok(await answer(header + "x : ℕ\nx = zero\n\uFFFE\n") === "Refused.", "a character that is not one is refused");
  ok(await answer(right.replace("zero,", "zero, suc,")) === "Accepted.", "a text with only a warning is accepted");
  await page.context().close();
}

// 9. proofs that need the checker's stack: `grind_qf` on 32-bit numbers. The right one ended in a limit when the budget was 900 KiB.
{
  const page = await open();
  const answer = async (text) => { await put(page, text); await page.click("#check"); await page.waitForFunction(() => !document.getElementById("check").disabled, null, { timeout: 180000 }); return shown(page); };
  const fact = (sum) => `from Prim.Native.Nat use ℕ, ◌+◌, ◌-◌, ◌/◌, ◌<◌, ◌≤◌, ◌^◌\n\nfits : (a b : ℕ) → a ≤ b → a < 2 ^ 32 → b < 2 ^ 32 → ${sum} < 2 ^ 32\nfits = grind_qf\n`;
  ok(await answer(fact("a + (b - a) / 2")) === "Accepted.", "a right fact about 32-bit numbers is accepted");
  ok(await answer(fact("a + b")) === "Refused.", "a wrong fact about 32-bit numbers is refused");
  ok(/`a` = `\d+`, `b` = `\d+`/.test(await page.textContent("#said")), "and the checker names numbers for which it fails");
  await page.context().close();
}

// 10. the examples: each answers as its caption says, and only the true ones are accepted
{
  const page = await open();
  const want = { true: "Accepted.", false: "Refused.", hole: "Not finished.", induction: "Accepted.", index: "Accepted." };
  for (const [id, verdict] of Object.entries(want)) {
    await page.click(`#examples button[data-id=${id}]`);
    ok(await page.getAttribute(`#examples button[data-id=${id}]`, "aria-pressed") === "true", `example ${id} is marked as chosen`);
    await page.click("#check");
    ok(await waitVerdict(page) === verdict, `example ${id} answers "${verdict}"`);
    await page.waitForFunction(() => !document.getElementById("check").disabled);
  }
  // the refusal names numbers; the hole shows its goal
  await page.click("#examples button[data-id=false]"); await page.click("#check"); await waitVerdict(page);
  ok(/`a` = `0`/.test(await page.textContent("#said")) || /`b` = `\d+`/.test(await page.textContent("#said")), "the false example's refusal names numbers");
  await page.context().close();
}

// 11. a link carries a text in its fragment: it is shown, not checked, never requested, and it survives a round trip
{
  const seen = [];
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("request", (r) => seen.push(r.url()));
  await page.goto(`${base}/check/`);
  const own = header + "-- größer ∀ ≡ → ß\nx : ℕ\nx = suc zero\n";
  await put(page, own);
  await page.evaluate(() => { document.getElementById("source").dispatchEvent(new Event("input")); });
  await page.click("#share");
  await page.waitForFunction(() => document.getElementById("shared").textContent !== "");
  const link = page.url();
  ok(/#t=[\w-]+$/.test(link), "Copy a link puts the text after #t= in the address");
  const other = await context.newPage();
  other.on("request", (r) => seen.push(r.url()));
  await other.goto(link);
  ok(await other.evaluate((t) => document.getElementById("source").value === t, own), "the link brings the text back, signs and all");
  ok(await shown(other) === null, "a text from a link is not checked by itself");
  ok(!seen.some((u) => u.includes("antt.wasm") || u.includes("t=")), "no checker was fetched, and the text was in no request");
  ok((await other.textContent("#about")).includes("came from a link"), "the page says that the text came from a link");
  const broken = await context.newPage();
  await broken.goto(`${base}/check/#t=%%%`);
  ok((await broken.textContent("#about")).includes("could not be read"), "a damaged link says so and loads no text");
  const named = await context.newPage();
  await named.goto(`${base}/check/#e=hole`);
  ok(await named.getAttribute("#examples button[data-id=hole]", "aria-pressed") === "true", "#e=NAME chooses that example");
  await context.close();
}

// 12. nothing goes to anybody but this site, and a second visit downloads nothing
{
  const seen = [];
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("request", (r) => seen.push(r.url()));
  await page.goto(`${base}/check/`);
  await page.click("#check");
  ok(await waitVerdict(page) === "Accepted.", "setup: first visit");
  ok(seen.every((u) => u.startsWith(base) || u.startsWith("data:") || u.startsWith("blob:")), "every request of the first visit goes to this site");
  const first = seen.filter((u) => u.includes(".gz")).length;
  ok(first === 2, `the first visit fetches the two files (${first})`);
  seen.length = 0;
  const again = await context.newPage();
  again.on("request", (r) => seen.push(r.url()));
  await again.goto(`${base}/check/`);
  await again.click("#check");
  const early = await again.evaluate(() => document.getElementById("progress").textContent);
  ok(await waitVerdict(again) === "Accepted.", "the second visit answers");
  ok(!seen.some((u) => u.includes(".gz")), "the second visit fetches neither file");
  await context.close();
}

// 13. a file that has the right size but is not the file that the page was made for is not used and not kept
{
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route("**/try/std.bin.gz*", async (route) => {
    const response = await route.fetch();
    const body = Buffer.from(await response.body());
    body[Math.floor(body.length / 2)] ^= 1;
    await route.fulfill({ response, body });
  });
  await page.goto(`${base}/check/`);
  await page.click("#check");
  const r = await waitVerdict(page, 120000);
  ok(r === "The checker did not load.", `a changed library file gives no verdict (got ${r})`);
  const kept = await page.evaluate(async () => { for (const k of await caches.keys()) { const c = await caches.open(k); if ((await c.keys()).some((q) => q.url.includes("std.bin"))) return true; } return false; });
  ok(!kept, "and the changed file is not kept");
  await context.close();
}

// 14. keyboard alone: Tab reaches an example, Space chooses it, Tab on to Check, Enter checks
{
  const page = await open();
  await page.keyboard.press("Tab");
  const names = [];
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.id === "examples" || document.activeElement?.dataset?.id === "hole")); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  ok(await page.getAttribute("#examples button[data-id=hole]", "aria-pressed") === "true", "Space on an example chooses it");
  while (!(await page.evaluate(() => document.activeElement?.id === "check"))) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  ok(await waitVerdict(page) === "Not finished.", "Enter on Check checks the chosen example");
  await page.context().close();
}

// 15. what the page does with answers that the checker could give: a stand-in worker answers, so that exit status 0 can come with any text
{
  const stub = (status, text) => `onmessage = ({ data }) => postMessage({ type: "done", id: data.id, status: ${status}, text: ${JSON.stringify(text)}, ms: 5 });`;
  const cases = [
    [0, "", "No verdict.", "exit status 0 without the summary line is no verdict"],
    [0, "x: 1 declaration(s) admitted, 0 rejected, 1 with holes; from the cache", "No verdict.", "exit status 0 with a hole is no verdict"],
    [0, "x: 1 declaration(s) admitted, 0 rejected, 0 with holes, 1 axiom", "No verdict.", "exit status 0 with an axiom is no verdict"],
    [0, "x: 2 declaration(s) admitted, 0 rejected, 0 with holes; ok", "Accepted.", "exit status 0 with the summary and nothing open is accepted"],
    [1, "x: 1 declaration(s) admitted, 0 rejected, 1 with holes; ok", "Not finished.", "exit status 1 with only a hole is not finished"],
    [1, "x: 1 declaration(s) admitted, 1 rejected, 0 with holes; ok", "Refused.", "exit status 1 with a rejection is refused"],
    [1, "no summary at all", "Refused.", "exit status 1 without a summary is refused, never accepted"],
    [3, "x: out of memory", "No verdict.", "exit status 3 is no verdict"],
    [2, "usage", "No verdict.", "exit status 2 is no verdict"],
    [null, "", "No verdict.", "a trap is no verdict"],
  ];
  for (const [status, text, want, what] of cases) {
    const page = await open(async (p) => { await p.route("**/try/worker.js*", (r) => r.fulfill({ contentType: "text/javascript", body: stub(status, text) })); });
    await page.click("#check");
    const r = await waitVerdict(page, 30000);
    ok(r === want, `${what} (got ${r})`);
    await page.context().close();
  }
}

await browser.close();
server.close();
console.log(failures.length ? `${failures.length} FAILED` : "all passed");
process.exit(failures.length ? 1 : 0);
