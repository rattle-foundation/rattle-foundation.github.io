// The worker of the try page: it holds the checker (a WebAssembly module) and its library, and checks the text it is given.
// Everything stays in this worker: the text is not sent to any server, and nothing is fetched after the first check but
// the two files below, which are this site's own.
import { Tree, run } from "./wasi.js";

const WASM = "antt.wasm.gz";
const PACK = "std.bin.gz";
const CACHE_PREFIX = "antt-checker-";

let loaded = null;

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** The bytes of a file of this site that is packed with gzip, kept in the browser's own cache so that the next visit needs no network.
 *  The file must be this site's own, must have the size that the page names, and, if it is gzip, the SHA-256 that the page names:
 *  a copy that does not fit is thrown away, never used and never kept.
 *  If the server has already unpacked it on the way (a header can say so), the bytes are not packed any more, and are taken as they are.
 *  `onBytes(n, fromCache)` says how many bytes arrived. */
async function fetchPacked(name, version, expect, cacheName, onBytes) {
  const url = new URL(name, import.meta.url);
  if (url.origin !== self.location.origin) throw new Error(`${name}: not a file of this site`);
  url.searchParams.set("v", version);
  let cache = null;
  try { cache = await caches.open(cacheName); } catch { /* a private window may have none */ }
  let response = cache ? await cache.match(url) : undefined;
  const fromCache = Boolean(response);
  if (!response) {
    response = await fetch(url);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
  }
  const parts = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    onBytes(value.length, fromCache);
  }
  const packed = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { packed.set(p, at); at += p.length; }
  if (packed[0] !== 0x1f || packed[1] !== 0x8b) return packed;
  const wrong = size !== expect.bytes || hex(await crypto.subtle.digest("SHA-256", packed)) !== expect.sha;
  if (wrong) {
    if (cache) { try { await cache.delete(url); } catch { /* nothing to do */ } }
    throw new Error(`${name}: the file is not the one that this page was made for`);
  }
  // only a copy that has passed the check is kept, and only after it was read in full, so that the progress follows the network
  if (cache && !fromCache) { try { await cache.put(url, new Response(packed, { headers: { "Content-Type": "application/gzip" } })); } catch { /* a full disk */ } }
  const out = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function unpack(bytes) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const view = new DataView(buffer);
  const head = new TextDecoder().decode(new Uint8Array(buffer, 0, 8));
  if (head !== "ANTTPACK") throw new Error("the library file is not what was expected");
  const count = view.getUint32(8, true);
  let at = 12;
  const files = [];
  for (let i = 0; i < count; i++) {
    const length = view.getUint16(at, true);
    const path = new TextDecoder().decode(new Uint8Array(buffer, at + 2, length));
    const size = view.getUint32(at + 2 + length, true);
    files.push([path, size]);
    at += 2 + length + 4;
  }
  return files.map(([path, size]) => {
    const bytes = new Uint8Array(buffer, at, size);
    at += size;
    return [path, bytes];
  });
}

async function load(message, post) {
  if (loaded) return loaded;
  const { version, files: expect } = message;
  const cacheName = CACHE_PREFIX + version;
  const total = expect[WASM].bytes + expect[PACK].bytes;
  let got = 0, fresh = 0;
  const count = (n, fromCache) => {
    got += n;
    if (!fromCache) fresh += n;
    post({ type: "loading", bytes: got, total, fromCache: fresh === 0 });
  };
  post({ type: "loading", bytes: 0, total, fromCache: false });
  const wasm = fetchPacked(WASM, version, expect[WASM], cacheName, count);
  const pack = fetchPacked(PACK, version, expect[PACK], cacheName, count);
  const [wasmBytes, packBytes] = await Promise.all([wasm, pack]);
  post({ type: "preparing" });
  const module = await WebAssembly.compile(wasmBytes);
  const files = unpack(packBytes);
  // an older version's copy is of no use any more
  try { for (const key of await caches.keys()) if (key.startsWith(CACHE_PREFIX) && key !== cacheName) await caches.delete(key); } catch { /* none */ }
  loaded = { module, files };
  return loaded;
}

const decoder = new TextDecoder();

// The stack that the checker may use, in KiB. A proof by `grind` on numbers below 2 ^ 32 needs more than 900. With 1100, Chromium,
// Firefox and WebKit accept none of the checker's 6,726 fixtures that the native checker refuses, and 8 end without a verdict.
const STACK_KIB = 1100;

async function check(message) {
  const { module, files } = await load(message, (m) => postMessage({ ...m, id: message.id }));
  postMessage({ type: "checking" });
  const tree = new Tree();
  for (const [path, bytes] of files) tree.put(path, bytes.slice());
  tree.put("try/src/Try.antt", new TextEncoder().encode(message.source));
  const chunks = [];
  const take = (parts) => { for (const p of parts) chunks.push(p); };
  const started = performance.now();
  const result = await run(module, {
    tree,
    args: ["antt", "check", ...(message.flags ?? []), "try/src/Try.antt"],
    env: { ANTT_CACHE_DIR: "/cache", ANTT_STACK_KIB: String(message.stackKiB ?? STACK_KIB) },
    out: take,
    err: take,
  });
  const text = decoder.decode(await new Blob(chunks).arrayBuffer());
  return { ...result, text, ms: Math.round(performance.now() - started) };
}

onmessage = async ({ data }) => {
  if (data.type !== "check") return;
  try {
    const result = await check(data);
    postMessage({ type: "done", id: data.id, ...result });
  } catch (e) {
    postMessage({ type: "done", id: data.id, status: null, trap: String(e && e.message ? e.message : e), text: "", ms: 0, failedToLoad: true });
  }
};
