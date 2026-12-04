// Redraws the README screenshots in docs/images; needs `npm run preview` on :4173. Usage: node tests/e2e/shots.mjs [dir]
import { fileURLToPath } from 'node:url';
import { URL_, launch, sleep } from './harness.mjs';

const OUT = process.argv[2] ?? fileURLToPath(new URL('../../docs/images', import.meta.url));
const { send, ev, shot, errors, close } = await launch(OUT);

const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const act = (action, v) => click(`[data-action="${action}"]${v ? `[data-v="${v}"]` : ''}`);
const key = (k) => ev(`document.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(k)}}))`);
const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
const until = async (expr, ms = 20000) => {
  for (let t = 0; t < ms && !(await ev(expr)); t += 200) await sleep(200);
};
// Fresh storage, then the settings a screenshot needs; the doors are answered unless asked for.
const start = async (prefs = {}, door = 'new') => {
  await ev(`localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(prefs)})) localStorage.setItem('hyprpage.' + k, v); location.reload()`);
  await sleep(1500);
  if (door) await act('door', door);
  await closeTips();
};
// The tour tips would sit over the picture, and the control they point at stays filled until closed.
const closeTips = async () => {
  await ev(`document.querySelector('[data-action="guide-close"]')?.click()`);
  await sleep(300);
};
const next = async (n) => {
  for (let i = 0; i < n; i++) await key('ArrowRight');
  await sleep(200);
};

await send('Runtime.enable');
await send('Page.enable');
// Stills only: no opening typing, no slide-in half way through a frame.
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Page.navigate', { url: URL_ });
await sleep(1500);

// Desktop, dark.
await size(1280, 900);
await start({ theme: 'dark' }, null);
await shot('doors');
await act('door', 'new');
await closeTips();
await next(4);
await shot('simulate');

await act('edit');
await ev(`document.getElementById('workName').value = 'Night shift'`);
await sleep(300);
await shot('edit');
await act('edit');

await start({ theme: 'dark' });
await act('predict');
for (let i = 0; i < 4; i++) await act('guess', 'miss');
await sleep(200);
await shot('predict');

await start({ theme: 'dark', switcher: 'on' });
await ev(`const s = document.getElementById('preset'); s.value = 'belady'; s.dispatchEvent(new Event('change'))`);
await act('view', 'analyze');
await act('belady');
await sleep(400);
await shot('analyze');

await start({ theme: 'dark' });
await act('view', 'table');
await next(6);
await shot('table');

await start({ theme: 'dark' });
await act('view', 'lab');
await act('lab-run');
await until(`document.getElementById('labCount').textContent.startsWith('100,000 of 100,000')`);
await sleep(300);
await shot('lab');

await start({ theme: 'dark', palette: 'rosepine' });
await act('settings');
await act('settings-tab', 'look');
await sleep(300);
await shot('settings');

// Light theme, another palette.
await start({ theme: 'light', palette: 'nord' });
await next(5);
await shot('light');

// A fixed tab bar would float mid-page in a full-page capture, so the phone viewport grows to the page height first.
const tall = async (name) => {
  await size(390, 780, true);
  await sleep(200);
  const h = await ev('document.documentElement.scrollHeight');
  await size(390, Math.max(780, h), true);
  await sleep(300);
  await shot(name);
};

// Phone.
await size(390, 780, true);
await start({ theme: 'dark' });
await next(4);
await tall('phone');
await act('view', 'analyze');
await tall('phone-analyze');
await act('view', 'table');
await tall('phone-table');
await act('view', 'lab');
await act('lab-run');
await until(`document.getElementById('labCount').textContent.startsWith('100,000 of 100,000')`);
await tall('phone-lab');

console.log(errors.length ? `console errors: ${errors.join(' | ')}` : 'shots written to ' + OUT);
close();
process.exit(errors.length ? 1 : 0);
