// Headless Brave (CDP) check of the calmer layout: one setup row, one status line, folded drawers. Needs `npm run preview` on :4173. Usage: node tests/e2e/calm.mjs <screenshot dir>
import { URL_, launch, sleep } from './harness.mjs';

const OUT = process.argv[2] ?? '/tmp';
const { send, ev, shot, errors, close } = await launch(OUT);

const results = [];
const check = (name, ok, info = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : info}`.trim());

// Page helpers.
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent.trim() ?? 'missing ${sel}'`);
const view = (v) => click(`[data-action="view"][data-v="${v}"]`);
// On screen means drawn, and not inside a drawer that is closed.
const onScreen = (sel) =>
  ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e?.offsetParent) return false; for (let d = e.closest('details'); d; d = d.parentElement?.closest('details')) if (!d.open && !d.contains(e.closest('summary'))) return false; return true; })()`);
const top = (sel) => ev(`Math.round(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().top)`);
const next = (n = 1) => ev(`for (let i = 0; i < ${n}; i++) document.querySelector('.playback [data-action="next"]').click()`);
const apply = (refs) =>
  ev(`document.getElementById('refs').value = ${JSON.stringify(refs)}; document.querySelector('[data-action="apply"]').click()`);
const noOverflow = () => ev('document.documentElement.scrollWidth <= window.innerWidth + 1');
const isOpen = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).open`);
const near = (a, b, d = 4) => Math.abs(a - b) <= d;

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Page.navigate', { url: URL_ });
await sleep(1500);
await ev(`localStorage.clear(); localStorage.setItem('hyprpage.theme','dark'); localStorage.setItem('hyprpage.switcher','on'); localStorage.setItem('hyprpage.guideSeen', '1'); location.reload()`);
await sleep(2000);
await apply('1 2 3 1 4 5');

// One setup row: title, workload, slots and edit on the left; Predict and the tour on the right.
const [tTitle, tSetup, tPredict, tHelp] = [await top('.top .title'), await top('.top .setup'), await top('#predictBtn'), await top('[data-action="guide-open"]')];
check('title, setup, Predict and ? share one row', near(tTitle, tSetup) && near(tTitle, tPredict) && near(tTitle, tHelp), `${tTitle} ${tSetup} ${tPredict} ${tHelp}`);
check('Predict sits right of the setup controls', await ev(`document.getElementById('predictBtn').getBoundingClientRect().left > document.querySelector('.top .setup').getBoundingClientRect().right`));
check('policy tabs sit on their own row below', (await top('#policyField')) > tTitle + 10);
check('the read-only summary is hidden on Simulate', !(await onScreen('#setupSummary')));

// Simulate: one status line instead of queue, so-far and swap disk lines.
await next();
check('status line holds queue, counts and swap disk', await ev(`(() => { const s = document.getElementById('runStatus'); return !!s && ['queue', 'sofar', 'swap'].every((id) => s.contains(document.getElementById(id))); })()`));
check('no separate so-far block remains', await ev(`!document.querySelector('.sofar')`));
const [tQueue, tSofar, tSwap] = [await top('#queue'), await top('#sofar'), await top('#swap')];
check('queue, counts and swap disk share one line', near(tQueue, tSofar) && near(tQueue, tSwap), `${tQueue} ${tSofar} ${tSwap}`);
check('the transfer line says how the page moved on a miss', (await text('#transfer')).includes('swap'), await text('#transfer'));
await next(3);
check('a hit leaves the transfer line empty', (await text('#transfer')) === '', await text('#transfer'));

// Drawers: three, closed, in one row.
const drawers = await ev(`[...document.querySelectorAll('.drawers > details')].map((d) => d.querySelector('summary').textContent.trim().replace(/\\s+/g, ' ')).join('|')`);
check('three drawers: apps, compare, legend', /^open an app \(\d+\)\|compare algorithms\|legend$/.test(drawers), drawers);
check('drawers start closed', await ev(`[...document.querySelectorAll('.drawers > details')].every((d) => !d.open)`));
const dt = await ev(`[...document.querySelectorAll('.drawers > details')].map((d) => Math.round(d.getBoundingClientRect().top)).join()`);
check('drawers sit in one row', new Set(dt.split(',')).size === 1, dt);
check('the legend is hidden until its drawer opens', !(await onScreen('#legend')));
await ev(`document.querySelector('.drawers > details:nth-child(3) summary').click()`);
check('opening the legend drawer shows the colours', (await onScreen('#legend')) && (await text('#legend')).includes('just loaded'), await text('#legend'));
await ev(`document.querySelector('.drawers > details:nth-child(1) summary').click()`);
check('opening the apps drawer shows the dock', await onScreen('#dock'));
// Two drawers open together stack; their contents never overlap.
check('open drawers do not overlap', await ev(`(() => { const r = [...document.querySelectorAll('.drawers > details[open] > :not(summary)')].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0).sort((x, y) => x.top - y.top); return r.length >= 2 && r.every((b, i) => i === 0 || b.top >= r[i - 1].bottom - 1); })()`));
// Opening a drawer never moves the titles of the others.
const titles = () => ev(`[...document.querySelectorAll('.drawers > details > summary')].map((s) => { const r = s.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top); }).join('|')`);
await ev(`document.querySelectorAll('.drawers > details').forEach((d) => (d.open = false))`);
await sleep(300);
const still = await titles();
let moved = '';
for (const n of [1, 2, 3]) {
  await ev(`document.querySelector('.drawers > details:nth-child(${n}) summary').click()`);
  for (let k = 0; k < 5; k++) {
    const now = await titles();
    if (now !== still) moved += `${n}:${now} `;
    await sleep(40);
  }
  check(`drawer ${n} opens below its title`, await ev(`(() => { const d = document.querySelector('.drawers > details:nth-child(${n})'); return d.open && d.querySelector(':scope > :not(summary)').getBoundingClientRect().top >= d.querySelector('summary').getBoundingClientRect().bottom - 1; })()`));
  await ev(`document.querySelector('.drawers > details:nth-child(${n}) summary').click()`);
  await sleep(300);
}
check('drawer titles never move while another opens', moved === '', moved);
await ev(`document.querySelectorAll('.drawers > details').forEach((d) => (d.open = false))`);

// Cards: label, status, page, app; the in / used / freq line only in Technical mode.
check('plain cards hide the in / used / freq line', await ev(`[...document.querySelectorAll('#frames .card-meta')].every((m) => !m.offsetParent)`));
check('plain cards keep it in the tooltip', await ev(`document.querySelector('#frames .card:not(.empty)').title.includes('freq')`));
await click('[data-action="explain"][data-v="tech"]');
check('Technical cards show the in / used / freq line', await ev(`[...document.querySelectorAll('#frames .card-meta')].every((m) => m.offsetParent)`));
await click('[data-action="explain"][data-v="plain"]');

// The purpose box shows only before the first Next.
await click('.playback [data-action="reset"]');
check('purpose box shows at step 0', await onScreen('#purpose'));
await next();
check('purpose box folds away after the first Next', !(await onScreen('#purpose')));
await click('.playback [data-action="reset"]');
check('purpose box returns on Reset', await onScreen('#purpose'));

// The sidebar keeps identity and run setup, but not the numbers the status line shows.
const rows = await ev(`[...document.querySelectorAll('#pane dt')].map((d) => d.textContent).join()`);
check('sidebar keeps Policy, Frames and Step', ['Policy', 'Frames', 'Step'].every((k) => rows.includes(k)), rows);
check('sidebar drops Hits and Faults', !rows.includes('Hits') && !rows.includes('Faults'), rows);

// Other tabs: a read-only summary instead of the setup row.
for (const v of ['analyze', 'table', 'lab']) {
  await view(v);
  check(`${v}: setup row and Predict are gone`, !(await onScreen('.top .setup')) && !(await onScreen('#predictBtn')));
  const sum = await text('#setupSummary');
  check(`${v}: one-line summary`, (await onScreen('#setupSummary')) && /^[A-Z]+ · \d+ slots · \S/.test(sum), sum);
  check(`${v}: tour button stays`, await onScreen('[data-action="guide-open"]'));
}

// Analyze: Demand paging EAT folds into a drawer; both cards end on the same edge.
await view('analyze');
check('EAT drawer is closed and shows its value', !(await isOpen('#view-analyze details.eat')) && (await onScreen('#kEat')) && /\d/.test(await text('#kEat')), await text('#kEat'));
check('EAT inputs are hidden while it is closed', !(await onScreen('#ma')));
const duo = () => ev(`[...document.querySelectorAll('.duo > *')].map((c) => { const r = c.getBoundingClientRect(); return Math.round(r.top) + ':' + Math.round(r.bottom); }).join()`);
const same = (s) => new Set(s.split(',')).size === 1;
check('EAT and Belady cards line up while closed', same(await duo()), await duo());
await ev(`document.querySelector('#view-analyze details.eat summary').click()`);
check('opening EAT shows its inputs', await onScreen('#ma'));
check('EAT and Belady cards line up with EAT open', same(await duo()), await duo());
await click('[data-action="belady"]');
check('EAT and Belady cards line up with the scan open', same(await duo()), await duo());
await click('[data-action="belady"]');

// Table: the helper sentence is a tooltip, not a line.
await view('table');
check('Table has no helper line', !(await onScreen('#view-table .note')));
check('Table explains rows in a tooltip', await ev(`document.querySelector('#view-table .info').title.includes('memory slot')`));
check('the matrix spreads over the window', await ev(`(() => { const t = document.querySelector('#view-table .matrix').getBoundingClientRect(); const v = document.querySelector('#view-table').getBoundingClientRect(); return t.width >= v.width - 20; })()`));
check('Table tooltip is reachable by keyboard', await ev(`document.querySelector('#view-table .info').tabIndex === 0`));

// Lab: the intro folds into "How it works"; the page opens on the controls.
await view('lab');
check('Lab intro is a closed drawer', !(await isOpen('#view-lab details.lab-how')) && !(await onScreen('#labDemo')));
check('Lab controls are in the first screen', (await top('#labRun')) < 420, await top('#labRun'));
await ev(`document.querySelector('#view-lab details.lab-how summary').click()`);
check('opening How it works shows the example', await onScreen('#labDemo'));

// Every tab fits a phone.
await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
for (const v of ['simulate', 'analyze', 'table', 'lab']) {
  await view(v);
  check(`${v} fits 320 px`, await noOverflow());
}
await view('simulate');
await ev(`document.querySelectorAll('.drawers > details').forEach((d) => (d.open = true))`);
check('simulate fits 320 px with every drawer open', await noOverflow());
await send('Emulation.clearDeviceMetricsOverride');
await shot('calm-simulate');

check('no console errors', errors.length === 0, errors.join(' | '));
console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`${results.length - failed}/${results.length} passed`);
close();
process.exit(failed ? 1 : 0);
