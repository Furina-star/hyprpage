// Headless Brave (CDP) end-to-end check (needs `npm run preview` on :4173) for hyprpage: totals, dock, labels, Belady, exports, themes.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] ?? '/tmp';
const URL_ = 'http://127.0.0.1:4173/';
const port = 9333;
const brave = spawn('brave', [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`,
  '--user-data-dir=/tmp/hyprpage-brave', '--window-size=1440,1400', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 75 && !ws; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = list.find((t) => t.type === 'page');
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {}
}
if (!ws) { console.log('brave did not expose CDP'); brave.kill(); process.exit(2); }
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description ?? ''));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  if (!expr.includes(';')) expr = expr;
  const r = await send('Runtime.evaluate', { expression: '{' + expr + '}', awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(expr + ' -> ' + JSON.stringify(r.result.exceptionDetails));
  return r.result.result.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, 'base64'));
};
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const results = [];
const check = (name, ok, info = '') => { results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: URL_ });
await sleep(1500);
await ev(`localStorage.clear(); localStorage.setItem('hyprpage.theme','dark'); location.reload()`);
await sleep(1500);

const score = await ev(`[...document.querySelectorAll('.srow')].map(r => r.querySelector('.sname').textContent + ' ' + r.querySelector('.scount').textContent)`);
check('class-notes totals', JSON.stringify(score) === JSON.stringify(['FIFO* 10M/2H', 'LRU 9M/3H', 'LFU 8M/4H', 'MFU 10M/2H']), JSON.stringify(score));

// Step through all 12 on each policy and read live KPIs.
for (const [i, p, h, m] of [[1, 'FIFO', 2, 10], [2, 'LRU', 3, 9], [3, 'LFU', 4, 8], [4, 'MFU', 2, 10]]) {
  await click(`.tab:nth-child(${i})`);
  await click('[data-action="reset"]');
  for (let k = 0; k < 12; k++) await click('[data-action="next"]');
  const kp = await ev(`[document.getElementById('kHits').textContent, document.getElementById('kMiss').textContent]`);
  check(`${p} live KPIs @t12`, kp[0] === String(h) && kp[1] === String(m), JSON.stringify(kp));
}
await click('.tab:nth-child(3)');
await ev(`document.querySelector('#scrub').value = 4; document.querySelector('#scrub').dispatchEvent(new Event('input'))`);
const tech = await ev(`document.querySelector('[data-action="explain"][data-v="tech"]').click(); document.getElementById('explain').textContent`);
check('LFU tie-break explain @t4', tech.includes('tied with p=0,p=1 -> FIFO tie-break'), tech.slice(0, 120));
await click('[data-action="explain"][data-v="plain"]');
const active = await ev(`document.querySelector('.matrix th.active')?.textContent`);
check('matrix active column = scrub', active === '4', active);
await ev(`document.querySelectorAll('.matrix th[data-col="7"]')[0].click()`);
check('matrix column click jumps', (await ev(`document.getElementById('stepLbl').textContent`)) === 't7/12');

await ev(`document.querySelector('[data-action="explain"][data-v="tech"]').click()`);
await shot('dark-lfu-t7');
await click('[data-action="explain"][data-v="plain"]');

// Dock: kitty (page 0) appended live.
await click('.dock-app[data-v="5"]');
const dock = await ev(`[document.getElementById('refs').value, document.getElementById('stepLbl').textContent, document.getElementById('transfer').textContent]`);
check('dock appends + steps', dock[0].endsWith('3, 5') && dock[1] === 't13/13', JSON.stringify(dock));

// Labels toggle.
const apps = await ev(`document.querySelector('.card .card-app').textContent`);
await click('[data-action="labels"][data-v="raw"]');
const raw = await ev(`document.querySelector('.card .card-app').textContent`);
check('labels toggle', /[a-z]{3,}/.test(apps) && raw.startsWith('page '), `${apps} | ${raw}`);
await click('[data-action="labels"][data-v="apps"]');

// Belady preset + scanner.
await ev(`const s=document.getElementById('preset'); s.value='belady'; s.dispatchEvent(new Event('change'))`);
await click('.tab:nth-child(1)');
await click('[data-action="belady"]');
const bel = await ev(`document.getElementById('belady').textContent`);
check('belady scanner 3->4', bel.includes('3→4 (9→10)'), bel.slice(0, 80));
await click('[data-action="frames-inc"]');
check('belady fifo 4 frames = 10', (await ev(`document.querySelector('.srow .scount').textContent`)) === '10M/2H');

// Exports: capture clipboard + blob.
await ev(`window.__copied=''; navigator.clipboard.writeText = async (t) => { window.__copied = t; }; const o = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then(t => window.__csv = t); return o(b); }; 1`);
await click('[data-action="copy-md"]');
await click('[data-action="csv"]');
await sleep(300);
const md = await ev('window.__copied');
const csv = await ev('window.__csv');
check('markdown export', md.includes('| Step | Ref | F0 | F1 | F2 | F3 |') && md.includes('**Misses:** 10'), md.split('\n')[2]);
check('csv export', csv.startsWith('Step,Ref,F0,F1,F2,F3,Status') && csv.trim().split('\n').length === 13, csv.split('\n')[1]);

// Trace tabs and keyboard.
await click('[data-action="trace"][data-v="exam"]');
check('exam table rows', (await ev(`document.querySelectorAll('.exam tbody tr').length`)) === 12);
await click('[data-action="trace"][data-v="audit"]');
check('audit log lines', (await ev(`document.querySelectorAll('.log-line[data-col]').length`)) === 12);
await ev(`document.dispatchEvent(new KeyboardEvent('keydown', {key: '2'})); document.dispatchEvent(new KeyboardEvent('keydown', {key: 'l'})); document.dispatchEvent(new KeyboardEvent('keydown', {key: 'l'}))`);
check('keys 2 + l l', (await ev(`document.querySelector('.tab.active').textContent + ' ' + document.getElementById('stepLbl').textContent`)) === '2:LRU t2/12');
await ev(`document.querySelector('[data-action="pin"]').click()`);
check('pin default', (await ev(`localStorage.getItem('hyprpage.default') + ' ' + document.querySelector('.tab.active').textContent`)) === 'lru 2:LRU*');
await ev(`localStorage.removeItem('hyprpage.default')`);
await click('[data-action="trace"][data-v="matrix"]');

// Light theme screenshot on class notes at t6.
await ev(`const s=document.getElementById('preset'); s.value='class'; s.dispatchEvent(new Event('change')); document.dispatchEvent(new KeyboardEvent('keydown', {key: 't'})); 1`);
for (let k = 0; k < 6; k++) await click('[data-action="next"]');
check('theme light', (await ev(`document.documentElement.dataset.theme`)) === 'light');
await shot('light-class-t6');
await ev(`document.dispatchEvent(new KeyboardEvent('keydown', {key: 't'}))`);
await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
await sleep(200);
await shot('dark-narrow');
const overflow = await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`);
check('narrow: no page h-overflow', overflow);

check('no console errors', errors.length === 0, errors.join(' | '));
console.log(results.join('\n'));
ws.close();
brave.kill();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
