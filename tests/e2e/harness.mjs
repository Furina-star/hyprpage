// Headless Brave over the Chrome DevTools Protocol: starts the browser, attaches to its page and hands back send, ev and shot.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const URL_ = 'http://127.0.0.1:4173/';
const PORT = 9333;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Start Brave on a new profile and attach to its first page; `out` is where shots are written.
export async function launch(out) {
  // A new profile each run, so no state carries over.
  const profile = mkdtempSync(join(tmpdir(), 'hyprpage-brave-'));
  const brave = spawn('brave', [
    '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`, '--window-size=1280,1100', '--no-first-run', 'about:blank',
  ], { stdio: 'ignore' });
  // Never leave a stray browser behind, even when a selector is missing.
  process.on('exit', () => {
    brave.kill();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  });

  // Wait for the DevTools endpoint, then attach to the first page.
  let ws;
  for (let i = 0; i < 75 && !ws; i++) {
    await sleep(200);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
    } catch {}
  }
  if (!ws) {
    console.log('brave did not expose CDP');
    process.exit(2);
  }
  await new Promise((r) => ws.addEventListener('open', r));

  let id = 0;
  const pending = new Map();
  const errors = [];
  const requests = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
    if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
    if (m.method === 'Runtime.exceptionThrown')
      errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description ?? ''));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  });

  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      pending.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });

  // Evaluate in a block so repeated `const` declarations do not clash.
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `{${expr}}`, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(`${expr} -> ${r.result.exceptionDetails.exception?.description}`);
    return r.result.result.value;
  };

  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    writeFileSync(`${out}/${name}.png`, Buffer.from(r.result.data, 'base64'));
  };

  return { send, ev, shot, errors, requests, close: () => ws.close() };
}
