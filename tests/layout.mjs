// Measures every page of out/ in headless Chrome, from the smallest phone to a wide screen: node tests/layout.mjs
// It fails if a page scrolls sideways, if a control is too small to tap or text too small to read, or if the console
// reports an error.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { launch } from './cdp.mjs';

const WIDTHS = [320, 344, 360, 375, 390, 412, 430, 480, 544, 600, 768, 820, 912, 1024, 1280, 1920, 2560];
const PORT = 4190;
const { routes } = JSON.parse(readFileSync('generated/site.json', 'utf8'));
const server = spawn(process.execPath, ['scripts/serve.mjs', 'out', String(PORT)], { stdio: 'ignore', windowsHide: true });
const page = await launch();
const found = [];
const measure = `(() => {
  const found = [];
  const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W) found.push('scrolls sideways, ' + document.documentElement.scrollWidth + ' wide');
  const name = (e) => '<' + e.tagName.toLowerCase() + ' class="' + (e.getAttribute('class') || '') + '"> ' + e.textContent.trim().slice(0, 30);
  // Without the focus, the skip link and the animations' pause buttons are not on the screen.
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('.sr-only, .skip, .pause-key');
  for (const e of document.querySelectorAll('body *'))
    if (seen(e) && !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) found.push('small text: ' + name(e));
  // Controls on their own need 36px; a link inside a sentence does not.
  for (const e of document.querySelectorAll('button, summary, .button, header a, footer li a'))
    if (seen(e) && e.getClientRects().length && e.getBoundingClientRect().height < 35.5) found.push(Math.round(e.getBoundingClientRect().height) + ' high to tap: ' + name(e));
  return found;
})()`;
try {
  for (const width of WIDTHS) {
    await page.viewport(width, 900);
    for (const route of routes.filter((r) => r !== '/404')) {
      await page.go(`http://127.0.0.1:${PORT}${route === '/' ? '/' : `${route}/`}`);
      await page.eval('document.fonts.ready.then(() => 1)');
      for (const it of await page.eval(measure)) found.push(`${route} at ${width}: ${it}`);
    }
  }
  found.push(...page.logs);
} finally {
  await page.close();
  server.kill();
}
console.log(found.length ? found.join('\n') : `layout: ${routes.length - 1} pages at ${WIDTHS.length} widths are right`);
process.exit(found.length ? 1 : 0);
