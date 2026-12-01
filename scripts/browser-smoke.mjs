// Browser-level smoke test using only Node 22 + installed Google Chrome/Chromium.
// Verifies real navigation, project CRUD, persistence, mobile menu and runtime exceptions.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';

const root = process.cwd();
const output = path.join(root, 'artifacts');
fs.mkdirSync(output, { recursive: true });
const chrome = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/chromium', 'google-chrome', 'chromium']
  .filter(Boolean).find(function (bin) { return spawnSync('which', [bin], { encoding: 'utf8' }).status === 0 || fs.existsSync(bin); });
if (!chrome) { console.error('A Chrome/Chromium binary is required for browser smoke tests.'); process.exit(1); }

const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml', '.json':'application/json', '.webmanifest':'application/manifest+json' };
const server = http.createServer(function (req, res) {
  let name;
  try { name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch (_) { res.writeHead(400); res.end('Invalid URL'); return; }
  if (name === '/') name = '/index.html';
  const file = path.resolve(root, '.' + name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'text/plain', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
server.listen(0, '127.0.0.1');
await new Promise(function (resolve) { server.once('listening', resolve); });
const appPort = server.address().port;
const port = 9227 + Math.floor(Math.random() * 500);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'prince-os-smoke-'));
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-allow-origins=*', '--remote-debugging-port=' + port, '--user-data-dir=' + temp, 'about:blank'], { stdio: 'ignore' });
let ws; let nextId = 1; const callbacks = new Map(); const runtimeErrors = [];
function send(method, params = {}) {
  const id = nextId++;
  return new Promise(function (resolve, reject) {
    const timeout = setTimeout(function () { callbacks.delete(id); reject(new Error('CDP timeout: ' + method)); }, 12000);
    callbacks.set(id, { resolve, reject, timeout });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function js(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result?.value;
}
async function waitFor(expression, timeout = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try { if (await js(expression)) return; } catch (_) { /* navigation may recreate execution context */ }
    await sleep(120);
  }
  throw new Error('Timed out waiting for: ' + expression);
}
async function snapshot(name) {
  const data = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(output, name), Buffer.from(data.data, 'base64'));
}
try {
  let endpoint;
  for (let i = 0; i < 250; i++) {
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/json/list');
      if (response.ok) {
        const tabs = await response.json();
        endpoint = tabs.find(function (tab) { return tab.type === 'page'; })?.webSocketDebuggerUrl;
        if (endpoint) break;
      }
    } catch (_) {}
    await sleep(140);
  }
  if (!endpoint) throw new Error('Cannot connect to headless Chrome within startup window. Check installed Chrome and runner resources.');
  ws = new WebSocket(endpoint);
  await new Promise(function (resolve, reject) { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  ws.addEventListener('message', function (event) {
    const msg = JSON.parse(event.data);
    if (msg.method === 'Runtime.exceptionThrown') runtimeErrors.push(msg.params.exceptionDetails?.text || 'runtime error');
    if (msg.id && callbacks.has(msg.id)) {
      const c = callbacks.get(msg.id); callbacks.delete(msg.id); clearTimeout(c.timeout);
      if (msg.error) c.reject(new Error(JSON.stringify(msg.error))); else c.resolve(msg.result || {});
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:' + appPort + '/' });
  await waitFor("document.querySelector('.hero h1')?.textContent.includes('Build what')");
  assert.equal(await js("document.querySelectorAll('.metric-card').length"), 4);
  await snapshot('prince-os-desktop.png');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  // CSS media-query transitions must settle before capturing the narrow layout.
  await sleep(650);
  await snapshot('prince-os-mobile.png');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  await js("document.querySelector('[data-nav=projects]').click()");
  await waitFor("document.querySelectorAll('.project-card').length >= 5");
  await js("document.querySelector('[data-action=new-project]').click()");
  await waitFor("!!document.querySelector('form[data-form=project]')");
  await js("(()=>{const f=document.querySelector('form[data-form=project]');f.elements.name.value='Smoke Verified Project';f.elements.description.value='Real browser CRUD test';f.requestSubmit()})()");
  await waitFor("document.querySelector('main').innerText.includes('Smoke Verified Project')");
  await send('Page.reload');
  await waitFor("document.querySelector('main')?.innerText.includes('Smoke Verified Project')");
  assert.equal(await js("JSON.parse(localStorage.getItem('prince-os:v1')).projects.some(p=>p.name==='Smoke Verified Project')"), true);

  await js("document.querySelector('[data-nav=missions]').click()");
  await waitFor("!!document.querySelector('.kanban-board')");
  await js("document.querySelector('[data-action=new-task]').click()");
  await waitFor("!!document.querySelector('form[data-form=task]')");
  await js("(()=>{const f=document.querySelector('form[data-form=task]');f.elements.title.value='Smoke mission';f.requestSubmit()})()");
  await waitFor("document.querySelector('main')?.innerText.includes('Smoke mission')");

  await js("document.querySelector('[data-nav=finance]').click()");
  await waitFor("!!document.querySelector('.finance-stats')");
  assert.equal(await js("document.querySelector('.chart-empty')!==null"), true);
  await js("document.querySelector('[data-nav=council]').click()");
  await waitFor("!!document.querySelector('#ai-output')");
  assert.equal(await js("document.querySelector('#ai-output').textContent.includes('AI COUNCIL BRIEF')"), true);
  await js("document.querySelector('[data-nav=capsule]').click()");
  await waitFor("!!document.querySelector('.sealed-letter')");
  await js("document.querySelector('[data-action=reveal-letter]').click()");
  await waitFor("!!document.querySelector('.letter-display')");

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await js("document.querySelector('[data-nav=overview]')?.click()");
  await waitFor("!!document.querySelector('.mobile-toggle')");
  await js("document.querySelector('[data-action=toggle-menu]').click()");
  assert.equal(await js("document.querySelector('.sidebar').classList.contains('sidebar-open')"), true);
  assert.equal(runtimeErrors.length, 0, 'Browser runtime exceptions: ' + runtimeErrors.join('; '));
  console.log('Browser smoke OK: desktop, navigation, project CRUD persistence, tasks, finances, council, capsule, mobile menu.');
  console.log('Screenshots: artifacts/prince-os-desktop.png, artifacts/prince-os-mobile.png');
} finally {
  for (const [id, callback] of callbacks) { clearTimeout(callback.timeout); callback.reject(new Error('Closed')); }
  ws?.close();
  proc.kill('SIGTERM');
  server.close();
  try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 }); } catch (error) { console.warn('Chrome temp cleanup skipped:', error.code); }
}
