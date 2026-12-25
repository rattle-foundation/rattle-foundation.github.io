// A small headless Chrome driver over the DevTools protocol. Never opens a window; kills its own process.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// CHROME names the browser; without it the usual places are tried.
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch(extra = []) {
  const profile = mkdtempSync(join(tmpdir(), 'cdp-'));
  if (!CHROME) throw new Error('no Chrome found: set CHROME');
  const chrome = spawn(CHROME,
    ['--headless=new', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...extra, 'about:blank'],
    { stdio: 'ignore', windowsHide: true });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !existsSync(portFile); i++) await sleep(50);
  await sleep(100);
  const [port] = readFileSync(portFile, 'utf8').split('\n');
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const waiting = new Map();
  const listeners = [];
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.reject(new Error(d.error.message)) : w.resolve(d.result); }
    else for (const l of listeners) l(d);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { waiting.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const on = (fn) => listeners.push(fn);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  const logs = [];
  on((d) => {
    if (d.method === 'Runtime.exceptionThrown') logs.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Log.entryAdded' && d.params.entry.level !== 'verbose') logs.push(`${d.params.entry.level}: ${d.params.entry.text} ${d.params.entry.url ?? ''}`);
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) logs.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  const page = {
    send, on, logs, sleep,
    async viewport(width, height, { scale = 1, mobile = false, scheme = 'dark', reduced = false } = {}) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
    },
    async go(url) {
      const loaded = new Promise((r) => { const f = (d) => { if (d.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(f), 1); r(); } }; on(f); });
      await send('Page.navigate', { url });
      await loaded;
    },
    async eval(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; },
    async shot(path, full = false) {
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
      const { writeFileSync } = await import('node:fs');
      writeFileSync(path, Buffer.from(data, 'base64'));
    },
    async close() {
      try { await send('Browser.close'); } catch {}
      await sleep(400);
      chrome.kill();
      try { rmSync(profile, { recursive: true, force: true }); } catch {}
    },
  };
  return page;
}
