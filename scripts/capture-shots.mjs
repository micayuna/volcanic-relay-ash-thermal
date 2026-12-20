// capture-shots.mjs — photograph the 4 dossier screenshots from the running
// game (1280x720 JPEG, each compressed into the 100-180 KiB target band,
// hard cap 256 KiB). Local tool only; the game itself needs no build step.
// Usage: node scripts/capture-shots.mjs   (needs Playwright chromium)
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  try {
    const body = await readFile(join(ROOT, 'game', rel));
    res.writeHead(200, { 'content-type': MIME[extname(rel)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('nf'); }
});
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}/`;

const SHOTS = [
  ['01-chase-ring.jpg', '?shot=01-chase-ring'],
  ['02-chase-approach.jpg', '?shot=02-chase-approach'],
  ['03-cockpit-instrument.jpg', '?shot=03-cockpit-instrument'],
  ['04-debrief.jpg', '?shot=04-debrief']
];
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = await import('/home/hatch/workspace/make-fun/token-radar-01/shot/node_modules/playwright/index.mjs')); }
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.error('PAGE ERROR', e.message));
for (const [name, query] of SHOTS) {
  await page.goto(base + query, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__VR3DReady && window.__VR3DFrames >= 4, null, { timeout: 90000 });
  await page.waitForTimeout(400);
  let quality = 90, buf;
  do {
    buf = await page.screenshot({ type: 'jpeg', quality });
    if (buf.length > 180 * 1024) quality -= 5;
  } while (buf.length > 180 * 1024 && quality > 42);
  await writeFile(join(ROOT, 'screenshots', name), buf);
  console.log(name, `${(buf.length / 1024).toFixed(0)} KiB`, `q${quality}`,
    buf.length >= 100 * 1024 && buf.length <= 256 * 1024 ? 'IN BAND' : 'CHECK SIZE');
}
await browser.close();
server.close();
