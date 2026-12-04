// Headless Brave (CDP) check of the page flights in Simulate; needs `npm run preview` on :4173. Usage: node tests/e2e/flight.mjs <screenshot dir>
import { URL_, launch, sleep } from './harness.mjs';

const OUT = process.argv[2] ?? '/tmp';
const { send, ev, shot, errors, close } = await launch(OUT);

const results = [];
const check = (name, ok, info = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : info}`.trim());

// Page helpers.
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const apply = (refs) =>
  ev(`document.getElementById('refs').value = ${JSON.stringify(refs)}; document.querySelector('[data-action="apply"]').click()`);
const next = (n = 1) => ev(`for (let i = 0; i < ${n}; i++) document.querySelector('.playback [data-action="next"]').click()`);
const reset = () => click('.playback [data-action="reset"]');
const motion = (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
const speed = (ms) => ev(`const s = document.getElementById('speed'); s.value = '${ms}'; s.dispatchEvent(new Event('change'))`);
const noOverflow = () => ev('document.documentElement.scrollWidth <= window.innerWidth + 1');

// What is in the air right now.
const flying = () => ev(`document.querySelectorAll('#flightLayer .flight').length`);
const part = (cls) => ev(`document.querySelectorAll('#flightLayer .${cls}').length`);
const layerKids = () => ev(`document.getElementById('flightLayer')?.children.length ?? 0`);
const hiddenCards = () => ev(`[...document.querySelectorAll('#frames .card')].filter((c) => getComputedStyle(c).visibility === 'hidden').length`);

await send('Runtime.enable');
await send('Page.enable');
await motion('no-preference');
await send('Page.navigate', { url: URL_ });
await sleep(1500);
await ev(`localStorage.clear(); localStorage.setItem('hyprpage.theme','dark'); localStorage.setItem('hyprpage.switcher','on'); localStorage.setItem('hyprpage.guideSeen', '1'); location.reload()`);
await sleep(2000);

// Three frames, FIFO, 1x speed (800 ms, so a flight lasts 600 ms).
await apply('1 2 3 1 4 5');
while ((await ev(`document.querySelectorAll('#frames .card').length`)) > 3) await click('[data-action="frames-dec"]');
while ((await ev(`document.querySelectorAll('#frames .card').length`)) < 3) await click('[data-action="frames-inc"]');
await click('[data-action="policy"][data-v="fifo"]');
await speed(800);
await reset();

// Step 1: a free slot, so one page flies in and its card waits hidden.
await next();
await sleep(60);
check('free-slot miss: one page flies in', (await flying()) === 1 && (await part('flight-in')) === 1, `${await flying()}`);
check('free-slot miss: the real card waits hidden', (await hiddenCards()) === 1, `${await hiddenCards()}`);
await sleep(800);
check('free-slot miss: the layer is empty after', (await layerKids()) === 0 && (await hiddenCards()) === 0);

// Steps 2 and 3 fill the rest; step 4 is the hit on page 1.
await next(2);
await sleep(900);
await next();
await sleep(60);
check('hit: the request chip glides to the card', (await flying()) === 1 && (await part('flight-chip')) === 1, `${await flying()}`);
check('hit: the card stays visible', (await hiddenCards()) === 0);
await sleep(800);
check('hit: the line is gone after', (await layerKids()) === 0);

// Step 5: page 4 pushes out page 1 (FIFO), so two pages fly.
await next();
await sleep(60);
check(
  'miss with a victim: old card, lifted chip and new page',
  (await part('flight-out')) === 1 && (await part('flight-chip')) === 1 && (await part('flight-in')) === 1,
  `${await flying()}`,
);
check('miss with a victim: the new card waits hidden', (await hiddenCards()) === 1, `${await hiddenCards()}`);
await shot('flight-miss');

// A redraw of the same step (switching the wording) must not end the flight.
await click('[data-action="explain"][data-v="tech"]');
check('a redraw keeps the flight going', (await flying()) === 3, `${await flying()}`);
check('a redraw keeps the new card hidden', (await hiddenCards()) === 1, `${await hiddenCards()}`);
await sleep(800);
check('miss with a victim: all landed after', (await layerKids()) === 0 && (await hiddenCards()) === 0);
check('miss with a victim: the page is on the swap disk', await ev(`!!document.querySelector('#swap .swapped')`));

// Jumps and resets do not fly.
await reset();
await sleep(60);
check('reset: nothing flies', (await layerKids()) === 0);
await ev(`document.querySelector('#timeline .chip[data-step="5"]').click()`);
await sleep(60);
check('jump by chip: nothing flies', (await layerKids()) === 0);
await reset();
await next();
await sleep(900);
await click('[data-action="policy"][data-v="lru"]');
await sleep(60);
check('policy change: nothing flies', (await layerKids()) === 0);
await click('[data-action="policy"][data-v="fifo"]');
await reset();

// The page lands on its card: same place and size just before the swap, and the card then has no effect of its own running.
await reset();
await next(4);
await sleep(900);
await next();
await sleep(100);
await ev(`document.getAnimations().filter((a) => a.effect.target?.closest?.('#flightLayer')).forEach((a) => { a.pause(); a.currentTime = 598; })`);
const land = await ev(`const f = document.querySelector('#flightLayer .flight-in')?.getBoundingClientRect(); const c = [...document.querySelectorAll('#frames .card')].find((e) => getComputedStyle(e).visibility === 'hidden')?.getBoundingClientRect(); f && c ? [Math.abs(f.left - c.left), Math.abs(f.top - c.top), Math.abs(f.width - c.width), Math.abs(f.height - c.height)] : null`);
check('the page lands on its card (within 12 px)', land !== null && land.every((d) => d <= 12), JSON.stringify(land));
await ev(`document.getAnimations().forEach((a) => a.play())`);
await sleep(300);
check('the landed card has no effect of its own running', await ev(`[...document.querySelectorAll('#frames .card')].every((c) => c.getAnimations().length === 0)`));

// Every playback speed: all three parts fly, and everything has landed soon after the flight's own length.
for (const [ms, wait] of [[1600, 1100], [800, 900], [400, 700], [200, 500]]) {
  await reset();
  await speed(ms);
  await next(4);
  await sleep(1700);
  await next();
  await sleep(40);
  check(`${ms} ms steps: three parts fly`, (await flying()) === 3, `${await flying()}`);
  await sleep(wait);
  check(`${ms} ms steps: all landed`, (await layerKids()) === 0 && (await hiddenCards()) === 0);
}
await speed(800);

// The page stays smooth while it flies: no frame takes more than 40 ms.
await reset();
await next(4);
await sleep(900);
const gap = await ev(`new Promise((done) => { let last = performance.now(); let worst = 0; const end = last + 900; const tick = (t) => { worst = Math.max(worst, t - last); last = t; if (t < end) requestAnimationFrame(tick); else done(Math.round(worst)); }; requestAnimationFrame(tick); document.querySelector('.playback [data-action="next"]').click(); })`);
check('smooth: worst frame gap while flying is 40 ms or less', gap <= 40, `${gap} ms`);

// Rapid Next leaves at most one step's flights, then nothing.
let most = 0;
await next(6);
for (let i = 0; i < 14; i++) {
  most = Math.max(most, await layerKids());
  await sleep(100);
}
check('rapid Next: at most one step in the air', most <= 3, `${most}`);
check('rapid Next: nothing stays behind', (await layerKids()) === 0 && (await hiddenCards()) === 0);

// Autoplay at 4x finishes each flight before the next step.
await reset();
await speed(200);
await click('#playBtn');
await sleep(2200);
check('4x autoplay: nothing stays behind', (await layerKids()) === 0 && (await hiddenCards()) === 0);
check('4x autoplay: ran to the end', await ev(`document.getElementById('stepLbl').textContent.includes('6 / 6')`));
await speed(800);

// Reduced motion: no flights at all.
await reset();
await motion('reduce');
await next(5);
await sleep(60);
check('reduced motion: nothing flies', (await layerKids()) === 0);
await motion('no-preference');

// Phone width.
await reset();
await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
await next(4);
await sleep(900);
await next();
await sleep(60);
check('320 px: three parts fly', (await flying()) === 3, `${await flying()}`);
check('320 px: nothing sticks out sideways', await noOverflow());
await sleep(800);
check('320 px: all landed after', (await layerKids()) === 0 && (await hiddenCards()) === 0);
await send('Emulation.clearDeviceMetricsOverride');

// Predict mode: nothing flies before the answer, the flight plays after it.
await reset();
await click('#predictBtn');
await sleep(100);
check('predict: nothing flies before the answer', (await layerKids()) === 0);
await click('[data-action="guess"][data-v="miss"]');
await sleep(60);
check('predict: the flight plays after the answer', (await flying()) === 1, `${await flying()}`);

check('no console errors', errors.length === 0, errors.join(' | '));
console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`${results.length - failed}/${results.length} passed`);
close();
process.exit(failed ? 1 : 0);
