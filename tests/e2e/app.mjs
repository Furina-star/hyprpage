// Headless Brave (CDP) end-to-end check of hyprpage; needs `npm run preview` on :4173. Usage: node tests/e2e/app.mjs <screenshot dir>
import { readdirSync } from 'node:fs';
import { URL_, launch, sleep } from './harness.mjs';

const OUT = process.argv[2] ?? '/tmp';
const { send, ev, shot, errors, requests, close } = await launch(OUT);

const results = [];
const check = (name, ok, info = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : info}`.trim());

// Page helpers.
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).textContent.trim()`);
const view = (v) => click(`[data-action="view"][data-v="${v}"]`);
const key = (k) => ev(`document.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(k)}}))`);
const preset = (v) => ev(`const s = document.getElementById('preset'); s.value = '${v}'; s.dispatchEvent(new Event('change'))`);
const apply = (refs) =>
  ev(`document.getElementById('refs').value = ${JSON.stringify(refs)}; document.querySelector('[data-action="apply"]').click()`);
const borders = () =>
  ev(`[...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); return ['Top','Right','Bottom','Left'].some(d => parseFloat(s['border' + d + 'Width']) > 0); }).map(e => e.tagName + '.' + e.className).slice(0, 5)`);
const noOverflow = () => ev('document.documentElement.scrollWidth <= window.innerWidth + 1');

await send('Runtime.enable');
await send('Page.enable');
// Checks run without motion; the opening has its own section near the end.
const motion = (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
await motion('reduce');
// Watch the network from the first load on.
await send('Network.enable');
await send('Page.navigate', { url: URL_ });
await sleep(1500);
await ev(`localStorage.clear(); localStorage.setItem('hyprpage.theme','dark'); localStorage.setItem('hyprpage.switcher','on'); location.reload()`);
await sleep(1500);

// First visit: three doors, then tips that point at the real controls.
const reload = async () => {
  await ev('location.reload()');
  await sleep(1500);
};
const onScreen = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})?.offsetParent`);
const guideShown = () => onScreen('#guide');
const guideText = () => ev(`document.getElementById('guideText')?.textContent ?? 'no #guideText'`);
const guideClick = (a) => ev(`document.querySelector('[data-action="${a}"]')?.click()`);
const door = (v) => ev(`document.querySelector('[data-action="door"][data-v="${v}"]').click()`);
const filled = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).classList.contains('guide-target')`);
const fills = () => ev(`document.querySelectorAll('.guide-target').length`);
const stored = (k) => ev(`localStorage.getItem('hyprpage.${k}')`);
const fresh_ = async () => {
  await ev(`localStorage.clear(); localStorage.setItem('hyprpage.theme','dark'); localStorage.setItem('hyprpage.switcher','on')`);
  await reload();
};
check('fresh storage shows the doors, not the guide', (await onScreen('#doors')) && !(await guideShown()));
const doorBorders = await borders();
check('doors have no borders', doorBorders.length === 0, doorBorders.join(' '));
await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
check('doors fit 320 px', await noOverflow());
await send('Emulation.clearDeviceMetricsOverride');
await shot('doors');

// Door A: new to this.
await door('new');
check('door new hides the doors and opens tip 1 on the setup row', !(await onScreen('#doors')) && (await guideShown()) && (await guideText()) === '1. Pick a workload and how many memory slots.' && (await filled('.top .setup')) && (await fills()) === 1, await guideText());
check('door new stores plain, hints on, seen', (await stored('help')) === 'new' && (await stored('guideSeen')) === '1' && (await onScreen('#purpose')));
await shot('guide');
check('the setup tip is one even blue band, not patches', await ev(`(() => { const c = getComputedStyle(document.querySelector('.top .setup')); const [r, , bl] = c.backgroundColor.match(/[\\d.]+/g).map(Number); return bl > r && c.boxShadow.includes(c.backgroundColor) && c.boxShadow.includes('5px'); })()`), await ev(`getComputedStyle(document.querySelector('.top .setup')).boxShadow`));
await guideClick('guide-next');
check('tip 2 fills the Next button', (await guideText()) === '2. Press Next ▶ to handle one request.' && (await filled('#view-simulate [data-action="next"]')) && !(await filled('.top .setup')) && (await fills()) === 1, await guideText());
await guideClick('guide-next');
check('tip 3 fills the sentence', (await guideText()) === '3. Read this sentence: it says what happened and why.' && (await filled('#say')) && (await fills()) === 1, await guideText());
await guideClick('guide-next');
check('Done hides the guide and clears the fill', !(await guideShown()) && (await fills()) === 0 && (await stored('guideSeen')) === '1');
await reload();
check('after a door a reload shows neither doors nor guide', !(await onScreen('#doors')) && !(await guideShown()));
await guideClick('guide-open');
check('? reopens the tips at tip 1', (await guideShown()) && (await guideText()).startsWith('1.') && (await filled('.top .setup')));
await key('Escape');
check('Escape closes the guide and clears the fill', !(await guideShown()) && (await fills()) === 0);

// Door B: knows the algorithm.
await fresh_();
await door('algo');
check('door algo is technical, hints off, one tip on edit', (await text('#explain')).includes('READY') && !(await onScreen('#purpose')) && (await stored('hints')) === 'off' && (await guideText()) === 'Edit sets the list. Analyze, Table and Lab hold the results. Press ? to see this again.' && (await filled('[data-action="edit"]')) && (await text('#guideNext')) === 'Done', await guideText());
await guideClick('guide-next');
check('the one tip ends the tour', !(await guideShown()) && (await fills()) === 0);
await reload();
check('door algo survives a reload with no doors', !(await onScreen('#doors')) && !(await guideShown()) && (await stored('help')) === 'algo');
await guideClick('guide-open');
check('? reopens the algorithm tip', (await guideText()).startsWith('Edit sets the list'));
await guideClick('guide-close');

// Door C: just open it.
await fresh_();
await door('skip');
check('door skip opens no guide and changes no setting', !(await onScreen('#doors')) && !(await guideShown()) && (await stored('explain')) === null && (await stored('hints')) === null && (await stored('guideSeen')) === '1' && (await stored('help')) === 'skip');
await reload();
check('door skip survives a reload', !(await onScreen('#doors')) && !(await guideShown()));
await guideClick('guide-open');
check('? after skip shows the new-visitor tips', (await guideText()).startsWith('1. Pick a workload'));

// Escape on the doors answers "Just open it".
await fresh_();
await key('Escape');
check('Escape on the doors acts as Just open it', !(await onScreen('#doors')) && !(await guideShown()) && (await stored('help')) === 'skip');

// Escape with a hint showing closes only the hint; the doors wait for the next Escape.
await fresh_();
await click('#timeline [data-step="4"]');
await ev(`document.querySelector('#explain .term').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
check('a hint is showing over the doors', (await onScreen('#termTip')) && (await onScreen('#doors')));
await key('Escape');
check('Escape closes the hint and keeps the doors', !(await onScreen('#termTip')) && (await onScreen('#doors')) && (await stored('help')) === null);
await key('Escape');
check('a second Escape answers the doors', !(await onScreen('#doors')) && (await stored('help')) === 'skip');

// A returning visitor with only the old guide flag sees nothing, and nothing is written for them.
await ev(`localStorage.clear(); localStorage.setItem('hyprpage.guideSeen', '1')`);
await reload();
check('returning visitor gets no doors and no guide', !(await onScreen('#doors')) && !(await guideShown()) && (await stored('help')) === null);

// A junk stored level counts as none: the doors show and work.
await ev(`localStorage.clear(); localStorage.setItem('hyprpage.help', 'zzz')`);
await reload();
check('junk help level shows the doors', await onScreen('#doors'));
await door('new');
check('a door works after junk', (await stored('help')) === 'new' && (await guideShown()));
await ev(`localStorage.clear(); localStorage.setItem('hyprpage.theme','dark'); localStorage.setItem('hyprpage.switcher','on'); localStorage.setItem('hyprpage.guideSeen', '1')`);
await reload();

// Storage that throws must not stop the app from loading (only on the `?blocked` URL).
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `if (location.search === '?blocked') Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });`,
});
const open = async (url) => {
  await send('Page.navigate', { url });
  await sleep(1500);
};
await open(`${URL_}?blocked`);
check('loads with storage blocked', (await ev(`document.getElementById('explain')?.textContent ?? ''`)).includes('12 requests'));
check('blocked storage still shows the doors', await onScreen('#doors'));
await door('algo');
check('a door applies for the visit with storage blocked', !(await onScreen('#doors')) && (await text('#explain')).includes('READY') && !(await onScreen('#purpose')));
await open(URL_);
await ev(`localStorage.setItem('hyprpage.guideSeen', '1')`);
await reload();

// First-screen layers: purpose box, legend, term hints, plain vocabulary, app map.
const fs_purpose = await text('#purpose');
check('purpose box explains a page fault', (await onScreen('#purpose')) && fs_purpose.includes('page fault') && fs_purpose.includes('kick out'), fs_purpose);
check('app map hidden while hints are on', !(await onScreen('#where')));
check('setup row says slots, with memory slots on hover', (await text('#framesLbl')) === 'slots' && (await ev(`document.getElementById('framesLbl').title`)) === 'memory slots', await text('#framesLbl'));
const fs_legend = await text('#legend');
check('legend uses plain labels', fs_legend.includes('just loaded') && fs_legend.includes('about to be kicked out') && fs_legend.includes('stays'), fs_legend);
// The legend dots sit inline beside their words and are small squares, not Settings' palette swatches.
await ev(`document.querySelector('.drawers > details:nth-child(3)').open = true`);
await sleep(300);
const fs_dots = await ev(`[...document.querySelectorAll('#legend > span')].map((s) => {
  const dot = s.firstElementChild.getBoundingClientRect();
  const row = s.getBoundingClientRect();
  return dot.width <= 12 && row.height < 24 && dot.top >= row.top - 2 && dot.bottom <= row.bottom + 2;
}).join()`);
check('legend dots are small and level with their words', fs_dots === 'true,true,true,true', fs_dots);
await ev(`document.querySelector('.drawers > details:nth-child(3)').open = false`);
check('plain card head says slot 0', (await text('.card .card-head')).startsWith('slot 0'), await text('.card .card-head'));
await click('#timeline [data-step="4"]');
check('plain step sentence has a hint term', (await ev(`document.querySelectorAll('#explain .term').length`)) > 0);
await ev(`document.querySelector('#explain .term').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
const fs_tip = await text('#termTip');
check('hovering a term shows its definition', (await onScreen('#termTip')) && fs_tip.length > 10, fs_tip);
await key('Escape');
check('Escape hides the hint', !(await onScreen('#termTip')));
// Headless pages have no window focus, so send the event focus would send.
await ev(`document.querySelector('#explain .term').dispatchEvent(new FocusEvent('focusin', { bubbles: true }))`);
check('focusing a term shows its definition', (await onScreen('#termTip')) && (await text('#termTip')).length > 10);
await ev(`document.querySelector('#explain .term').dispatchEvent(new FocusEvent('focusout', { bubbles: true }))`);
check('blur hides the hint', !(await onScreen('#termTip')));
await click('[data-action="explain"][data-v="tech"]');
check('technical row label says frames', (await text('#framesLbl')) === 'frames', await text('#framesLbl'));
check('technical card head says F0', (await text('.card .card-head')).startsWith('F0'), await text('.card .card-head'));
check('technical legend says victim', (await text('#legend')).includes('victim') && !(await text('#legend')).includes('kicked'), await text('#legend'));
await click('[data-action="explain"][data-v="plain"]');
await click('[data-action="predict"]');
check('predict legend leaves out the victim', !(await text('#legend')).includes('kicked'), await text('#legend'));
await click('[data-action="predict"]');
check('layers add no borders', (await borders()).length === 0, (await borders()).join(' '));
await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
check('layers fit 320 px', await noOverflow());
await send('Emulation.clearDeviceMetricsOverride');
await ev(`localStorage.setItem('hyprpage.hints', 'off')`);
await reload();
check('hints off: no purpose box, no terms', !(await onScreen('#purpose')) && (await ev(`document.querySelectorAll('.term').length`)) === 0);
check('Just open it with hints off: no app map', !(await onScreen('#where')));
await ev(`localStorage.removeItem('hyprpage.hints')`);
await reload();

// Vocabulary: the static tabs write the plain word with the technical term beside it.
const vocab = async (v, pairs) => {
  await view(v);
  // Text in a closed drawer or a tooltip still counts as written.
  const t = await ev(`(() => { const r = document.getElementById('view-${v}'); return (r.textContent + ' ' + [...r.querySelectorAll('[title], [aria-label]')].map((e) => e.title + ' ' + (e.getAttribute('aria-label') ?? '')).join(' ')).replace(/\\s+/g, ' '); })()`);
  const missing = pairs.filter((p) => !t.includes(p));
  check(`${v} writes the pairs ${pairs.join(' / ')}`, missing.length === 0, `missing ${missing.join()} in ${t.slice(0, 300)}`);
};
await vocab('analyze', ['memory slot (frame)']);
await vocab('table', ['memory slot (frame)']);
await vocab('lab', ['miss (page fault)', 'memory slot (frame)']);
const aboutWords = await ev(`document.getElementById('tab-app').textContent.replace(/\\s+/g, ' ')`);
const aboutGaps = ['miss (page fault)', 'memory slot (frame)', 'kicked out (victim)', 'requests (reference string)', 'Help level', 'Term hints'].filter((p) => !aboutWords.includes(p));
check('About states the vocabulary and the help settings', aboutGaps.length === 0, `missing ${aboutGaps.join()}`);
await view('simulate');
const plainSim = await ev(`document.getElementById('view-simulate').innerText`);
check('plain Simulate shows no evict, victim or VRAM', !/evict|victim|VRAM/i.test(plainSim), plainSim.match(/.{0,20}(evict|victim|VRAM).{0,20}/is)?.[0]);

// Settings: Help level and Term hints preset the same switches the layers read.
await click('[data-action="settings"]');
await click('[data-action="settings-tab"][data-v="sim"]');
const terms = () => ev(`document.querySelectorAll('.term').length`);
const marked = (a) => ev(`[...new Set([...document.querySelectorAll('[data-action="${a}"].on')].map((b) => b.dataset.v))].join()`);
// A visitor who has seen the guide before starts at "Just open it", so no door ambushes them.
check('a returning visitor starts at Just open it', (await marked('help-set')) === 'skip', await marked('help-set'));
await click('[data-action="help-set"][data-v="algo"]');
check('Know the algorithm: technical, no hints, no purpose box', (await text('#explain')).includes('READY') && !(await onScreen('#purpose')) && (await terms()) === 0 && (await marked('explain')) === 'tech' && (await marked('hints')) === 'off');
check('Know the algorithm is marked', (await marked('help-set')) === 'algo');
check('Know the algorithm: app map shows', (await onScreen('#where')) && (await text('#where')).includes('Where things are'));
await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
check('app map fits 320 px', await noOverflow());
await send('Emulation.clearDeviceMetricsOverride');
await click('[data-action="help-set"][data-v="new"]');
check('New to this: plain, hints, purpose box', (await onScreen('#purpose')) && (await marked('explain')) === 'plain' && (await marked('hints')) === 'on' && (await terms()) > 0);
await click('[data-action="hints"][data-v="off"]');
check('Term hints off removes every term and the purpose box', (await terms()) === 0 && !(await onScreen('#purpose')) && !(await onScreen('#where')));
await click('[data-action="help-set"][data-v="skip"]');
check('Just open it keeps the current switches', (await marked('hints')) === 'off' && (await marked('explain')) === 'plain' && (await marked('help-set')) === 'skip');
await reload();
check('help level and hints survive a reload', (await terms()) === 0 && (await ev(`localStorage.getItem('hyprpage.help')`)) === 'skip' && (await ev(`localStorage.getItem('hyprpage.hints')`)) === 'off');
await click('[data-action="settings"]');
await click('[data-action="settings-tab"][data-v="sim"]');
await click('[data-action="help-set"][data-v="new"]');
await click('[data-action="settings-close"]');
check('settings close with hints back on', (await terms()) > 0 && (await onScreen('#purpose')));
await ev(`localStorage.removeItem('hyprpage.help')`);

// Step 0: one view, an instruction, no totals.
check('only one view visible', (await ev(`document.querySelectorAll('[id^="view-"]:not([hidden])').length`)) === 1);
const intro = await text('#explain');
check('step 0 says what to do', intro === '12 requests, 3 memory slots, FIFO. Press Next ▶ to see the first decision.', intro);
check('no totals in simulate', !(await ev(`document.getElementById('view-simulate').textContent`)).includes('final'));

// Analyze holds the final numbers.
await view('analyze');
check('only analyze visible', (await ev(`document.querySelector('[id^="view-"]:not([hidden])').id`)) === 'view-analyze');
check('analyze scope label', (await text('#analyzeScope')) === 'FIFO · final, after all 12 requests', await text('#analyzeScope'));
const totals = [await text('#kHits'), await text('#kMiss')];
check('analyze final totals', totals.join() === '2,10', totals.join());

// OPT is a baseline row: shown, compared against, never selectable.
const opt = await ev(`document.querySelector('#score .orow')?.textContent ?? 'no .orow'`);
check('opt baseline row', opt === 'OPT 7M/5H · theoretical best', opt);
const over = await ev(`[...document.querySelectorAll('#score .srow')].map(r => r.querySelector('.sover')?.textContent ?? '?').join(', ')`);
check('extra misses over OPT', over === '+3 over OPT, +2 over OPT, +1 over OPT, +3 over OPT', over);
await ev(`document.querySelector('#score .orow')?.click()`);
check('opt cannot be selected', (await ev(`!!document.querySelector('#score .orow:not(button):not([data-action])')`)) && (await text('#tabs .tab.active')) === '1:FIFO*');
const score = await ev(`[...document.querySelectorAll('.srow')].map(r => r.querySelector('.sname').textContent + ' ' + r.querySelector('.scount').textContent)`);
check('class-notes totals', JSON.stringify(score) === JSON.stringify(['FIFO 10M/2H', 'LRU 9M/3H', 'LFU 8M/4H', 'MFU 10M/2H']), JSON.stringify(score));

// Step through all 12 on each policy and read the running counts.
await view('simulate');
for (const [i, p, h, m] of [[1, 'FIFO', 2, 10], [2, 'LRU', 3, 9], [3, 'LFU', 4, 8], [4, 'MFU', 2, 10]]) {
  await click(`#tabs .tab:nth-child(${i})`);
  await click('[data-action="reset"]');
  for (let k = 0; k < 12; k++) await click('[data-action="next"]');
  const so = await text('#sofar');
  check(`${p} running counts at step 12`, so === `so far: ${h} hits · ${m} misses`, so);
}

// Timeline replaces the slider.
await click('#tabs .tab:nth-child(3)');
await click('#timeline [data-step="4"]');
check('timeline click jumps', (await text('#stepLbl')) === 'step 4 / 12', await text('#stepLbl'));
const chips = await ev(`[...document.querySelectorAll('#timeline [data-step]')].map(c => (c.classList.contains('hit') ? 'h' : c.classList.contains('miss') ? 'm' : '-') + (c.classList.contains('now') ? '!' : '')).join('')`);
check('timeline tints only past steps', chips === 'mmmm!--------', chips);
await click('[data-action="explain"][data-v="tech"]');
const tech = await text('#explain');
check('LFU tie-break explain at step 4', tech.includes('tied with p=0,p=1 -> FIFO tie-break'), tech.slice(0, 120));
await click('[data-action="explain"][data-v="plain"]');

// Next-up hint and eviction candidate (FIFO).
const next = () => ev(`document.getElementById('nextUp')?.textContent.trim() ?? 'no #nextUp'`);
await click('#tabs .tab:nth-child(1)');
await click('[data-action="reset"]');
check('next-up at step 0', (await next()) === 'Next: thunar (7), not loaded.', await next());
await click('#timeline [data-step="4"]');
check('next-up names a loaded page', (await next()) === 'Next: kitty (0), already loaded.', await next());
const victims = await ev(`[...document.querySelectorAll('.card.victim')].map(c => c.dataset.slot + ':' + c.querySelector('.tag.victim')?.textContent).join()`);
check('next eviction candidate marked', victims === '1:next to be kicked out', victims);
// A card with two tags (a hit that is also next to go) must not push its page below its neighbours.
await send('Emulation.setDeviceMetricsOverride', { width: 1060, height: 900, deviceScaleFactor: 1, mobile: false });
const unevenCards = [];
for (let n = 1; n <= 12; n++) {
  await click(`#timeline [data-step="${n}"]`);
  const tops = await ev(`[...document.querySelectorAll('#frames .card')].map((c) => Math.round(c.querySelector('.card-id').getBoundingClientRect().top - c.getBoundingClientRect().top))`);
  if (new Set(tops).size > 1) unevenCards.push(n + ':' + tops.join('/'));
}
await send('Emulation.clearDeviceMetricsOverride');
await click('#timeline [data-step="4"]');
check('cards keep their page level when a tag wraps', unevenCards.length === 0, unevenCards.join(' '));
// The slot's name stays on one line even when a long tag shares the head in a narrow card.
await send('Emulation.setDeviceMetricsOverride', { width: 660, height: 900, deviceScaleFactor: 1, mobile: false });
const wrappedNames = await ev(`[...document.querySelectorAll('#frames .slot-name')].filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().height > 20; }).length`);
const tagEdges = await ev(`[...document.querySelectorAll('#frames .card')].filter((c) => c.querySelector('.tag')).map((c) => Math.round(c.getBoundingClientRect().right - 8 - [...c.querySelectorAll('.tag')].at(-1).getBoundingClientRect().right))`);
await send('Emulation.clearDeviceMetricsOverride');
check('a slot name never wraps beside a tag', wrappedNames === 0, String(wrappedNames));
check('status marks end at the card edge', tagEdges.length >= 2 && tagEdges.every((d) => Math.abs(d) <= 2), tagEdges.join(' '));
const markInfo = await ev(`[...document.querySelectorAll('#frames .tag')].map((t) => (t.querySelector('svg.mark-icon') ? 'icon' : 'none') + ':' + (t.title === t.textContent) + ':' + Math.round(t.getBoundingClientRect().width)).join()`);
check('each status is an icon with its words in the tooltip and hidden text', markInfo.length > 0 && markInfo.split(',').every((m) => m === 'icon:true:16'), markInfo);

await click('[data-action="labels"][data-v="raw"]');
check('next-up in raw mode', (await next()) === 'Next: page 0, already loaded.', await next());
await click('[data-action="labels"][data-v="apps"]');
await click('#timeline [data-step="5"]');
check('next-up names a missing page', (await next()) === 'Next: vesktop (3), not loaded.', await next());
await click('#timeline [data-step="12"]');
check('next-up at the end', (await next()) === 'Run complete. Open Analyze for the results.', await next());
await click('#tabs .tab:nth-child(3)');
await click('#timeline [data-step="4"]');

// Predict mode: nothing about the next step may show before it is answered.
const visible = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})?.offsetParent`);
const maybeClick = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.click()`);
const guess = (v) => maybeClick(`[data-action="guess"][data-v="${v}"]`);
const picks = () => ev(`document.querySelectorAll('[data-action="victim"]').length`);
const score_ = () => ev(`document.getElementById('predictScore')?.textContent ?? 'no #predictScore'`);
await click('#tabs .tab:nth-child(1)');
await click('[data-action="reset"]');
await maybeClick('[data-action="predict"]');
await key('ArrowRight');
await key('l');
await key(' ');
await click('#timeline [data-step="5"]');
check('predict blocks skipping ahead', (await text('#stepLbl')) === 'step 0 / 12', await text('#stepLbl'));
const leaks = [];
for (const sel of ['#dock', '#nextUp', '#queue', '#playBtn', '#speed', '[data-action="next"]'])
  if (await visible(sel)) leaks.push(sel);
const keysHint = await text('.keys');
check('predict hides what gives the answer', leaks.length === 0, leaks.join());
check('predict key hints drop Space', !(await ev(`document.querySelector('.keys').innerText`)).includes('Space'), keysHint);
await guess('miss');
check('predict first guess scores', (await score_()) === 'score 1 / 1', await score_());
check('predict says right', (await text('#explain')).startsWith('Right.'), await text('#explain'));
await guess('miss');
await guess('miss');
await guess('miss');
check('predict asks for a victim when full', (await picks()) === 3 && (await text('#stepLbl')) === 'step 3 / 12', `${await picks()}`);
await shot('predict-victim');
await click('[data-action="explain"][data-v="tech"]');
check('predict hides next_evict in technical text', !(await text('#explain')).includes('next_evict'), await text('#explain'));
await click('[data-action="explain"][data-v="plain"]');
await maybeClick('[data-action="victim"][data-v="1"]');
check('predict wrong frame scores wrong', (await score_()) === 'score 3 / 4', await score_());
check('predict says wrong', (await text('#explain')).startsWith('Wrong.'), await text('#explain'));
await shot('predict-wrong');
await click('[data-action="prev"]');
const askedAgain = await visible('#guessBtns');
await maybeClick('[data-action="next"]');
check('predict going back does not ask again', (await score_()) === 'score 3 / 4' && (await text('#stepLbl')) === 'step 4 / 12' && !askedAgain, await score_());
await click('#dock [data-v="5"]');
check('predict ignores the dock', (await text('#stepLbl')) === 'step 4 / 12', await text('#stepLbl'));
await guess('miss');
const pendingP = await picks();
await click('#tabs .tab:nth-child(2)');
check('policy change drops the pending victim and score', pendingP === 3 && (await picks()) === 0 && (await score_()) === 'score 0 / 0' && (await text('#stepLbl')) === 'step 0 / 12', `${pendingP} ${await score_()} ${await text('#stepLbl')}`);
for (let k = 0; k < 4; k++) await guess('miss');
const pendingF = await picks();
await click('[data-action="frames-inc"]');
check('frame change drops the pending victim and score', pendingF === 3 && (await picks()) === 0 && (await score_()) === 'score 0 / 0', `${pendingF} ${await score_()}`);
await click('[data-action="frames-dec"]');
for (let k = 0; k < 4; k++) await guess('miss');
const pendingR = await picks();
await apply('7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 3, 3');
check('refs change drops the pending victim and score', pendingR === 3 && (await picks()) === 0 && (await score_()) === 'score 0 / 0', `${pendingR} ${await score_()}`);
await maybeClick('[data-action="predict"]');
check('predict off restores controls', (await visible('#dock')) && (await visible('#nextUp')) && (await visible('[data-action="next"]')) && !(await visible('#predictScore')));

// Turning Predict off and on must not ask an answered step again.
await click('[data-action="reset"]');
await maybeClick('[data-action="predict"]');
await guess('hit');
await click('[data-action="prev"]');
await maybeClick('[data-action="predict"]');
await maybeClick('[data-action="predict"]');
check('predict re-enable keeps answered steps answered', !(await visible('#guessBtns')) && (await visible('[data-action="next"]')));

// A finished quiz says so instead of leaving a dead Next button.
await maybeClick('[data-action="next"]');
for (let k = 0; k < 11; k++) {
  await guess('miss');
  await maybeClick('[data-action="victim"][data-v="0"]');
}
const done = await text('#predictPrompt');
check('predict end says run complete', (await visible('#predictPrompt')) && done.startsWith('Run complete. Score ') && done.includes('/ 12. Press Reset'), done);
check('predict end hides Next', !(await visible('[data-action="next"]')) && !(await visible('#guessBtns')));
await shot('predict-complete');
await click('[data-action="reset"]');
await maybeClick('[data-action="predict"]');
await click('#tabs .tab:nth-child(3)');
await click('#timeline [data-step="4"]');

// Matrix follows and drives the cursor.
await view('table');
check('matrix active column = cursor', (await text('.matrix th.active')) === '4');
await click('.matrix th[data-col="7"]');
check('matrix column click moves highlight', (await text('.matrix th.active')) === '7');
await view('simulate');
check('matrix column click jumps', (await text('#stepLbl')) === 'step 7 / 12', await text('#stepLbl'));
check('timeline survives step', await ev(`const n = document.querySelector('#timeline [data-step="1"]'); document.querySelector('[data-action="next"]').click(); n === document.querySelector('#timeline [data-step="1"]')`));
await click('[data-action="prev"]');
await click('[data-action="explain"][data-v="tech"]');
await shot('dark-simulate-tech');
await click('[data-action="explain"][data-v="plain"]');

// Dock appends a request and jumps to it.
await click('#dock [data-v="5"]');
const dock = [await ev(`document.getElementById('refs').value`), await text('#stepLbl'), await text('#transfer')];
check('dock appends + steps', dock[0].endsWith('3, 5') && dock[1] === 'step 13 / 13' && dock[2].includes('5'), JSON.stringify(dock));

// Per-policy running faults stay reachable.
const live = await text('#liveAll');
check('running faults per policy', ['FIFO', 'LRU', 'LFU', 'MFU'].every((p) => live.includes(p)), live);

// Labels toggle.
const apps = await text('.card .card-app');
await click('[data-action="labels"][data-v="raw"]');
const raw = await text('.card .card-app');
check('labels toggle', /[a-z]{3,}/.test(apps) && raw.startsWith('page '), `${apps} | ${raw}`);
await click('[data-action="labels"][data-v="apps"]');

// Belady preset and scanner.
await preset('belady');
await click('#tabs .tab:nth-child(1)');
await view('analyze');
await click('[data-action="belady"]');
const bel = await text('#belady');
check('belady scanner 3->4', bel.includes('3→4 (9→10)'), bel.slice(0, 80));
// Cards that share a row share their top and bottom edge, also after a drawer grows one of them.
const unevenRows = () =>
  ev(`[...document.querySelectorAll('.duo, .kpis, .frames')].filter((g) => g.offsetParent).flatMap((g) => {
    const rows = new Map();
    for (const c of g.children) { const r = c.getBoundingClientRect(); if (r.width) { const k = Math.round(r.top); rows.set(k, [...(rows.get(k) ?? []), r]); } }
    return [...rows.values()].filter((r) => r.length > 1 && r.some((x) => Math.abs(x.bottom - r[0].bottom) > 1)).map(() => g.className);
  }).join()`);
check('cards in a row end on the same edge with the scan open', (await unevenRows()) === '', await unevenRows());
await click('[data-action="frames-inc"]');
check('belady fifo 4 frames = 10', (await text('.srow .scount')) === '10M/2H');
await ev(`const i = document.getElementById('tpf'); i.value = '0'; i.dispatchEvent(new Event('input'))`);
check('EAT input updates', (await text('#kEat')) === '33.3 ns', await text('#kEat'));
await ev(`const i = document.getElementById('tpf'); i.value = '8'; i.dispatchEvent(new Event('input'))`);

// Exports.
await view('table');
await ev(`window.__copied = ''; navigator.clipboard.writeText = async (t) => { window.__copied = t; }; const o = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then(t => window.__csv = t); return o(b); }; 1`);
await click('[data-action="copy-md"]');
await click('[data-action="csv"]');
await sleep(300);
const md = await ev('window.__copied');
const csv = await ev('window.__csv');
check('markdown export', md.includes('| Step | Ref | F0 | F1 | F2 | F3 |') && md.includes('**Misses:** 10'), md.split('\n')[2]);
check('csv export', csv.startsWith('Step,Ref,F0,F1,F2,F3,Status') && csv.trim().split('\n').length === 13, csv.split('\n')[1]);

// Trace tabs.
await click('[data-action="trace"][data-v="exam"]');
check('exam table rows', (await ev(`document.querySelectorAll('.exam tbody tr').length`)) === 12);
await click('[data-action="trace"][data-v="audit"]');
check('audit log lines', (await ev(`document.querySelectorAll('.log-line[data-col]').length`)) === 12);
await click('[data-action="trace"][data-v="matrix"]');

// Keyboard and pin.
await view('simulate');
await key('2');
await key('l');
await key('l');
const keys = `${await text('#tabs .tab.active')} ${await text('#stepLbl')}`;
check('keys 2 + l l', keys === '2:LRU step 2 / 12', keys);
await click('[data-action="pin"]');
check('pin default', (await ev(`localStorage.getItem('hyprpage.default') + ' ' + document.querySelector('#tabs .tab.active').textContent`)) === 'lru 2:LRU*');
await ev(`localStorage.removeItem('hyprpage.default')`);

// Reference editor and errors.
const editorHidden = () => ev(`document.getElementById('editor')?.hidden ?? 'missing'`);
check('editor closed by default', (await editorHidden()) === true);
await ev(`document.querySelector('[data-action="edit"]')?.click()`);
check('edit opens the editor', (await editorHidden()) === false);
await ev(`document.querySelector('[data-action="edit"]')?.click()`);
await apply('1, x');
check('bad input error visible', await ev(`document.getElementById('refsError').offsetParent !== null`));

// A used page up to 15 gets an app; one above is named plainly. Both are said under the top rows.
const fieldCount = () => ev(`document.querySelectorAll('#appsEditor .field').length`);
const noteShown = () => ev(`!!document.getElementById('refsNote')?.offsetParent`);
await apply('0 1 2 3');
check('no note while every page has an app', (await noteShown()) === false);
await apply('0 1 8');
check('a used page gets an app', (await noteShown()) && (await text('#refsNote')) === 'Added an app for page 8.' && (await fieldCount()) === 9, `${await text('#refsNote')} ${await fieldCount()}`);
await apply('0 1 16');
check('a page above 15 stays without an app', (await text('#refsNote')).endsWith('Page 16 has no app. Apps cover pages 0 to 15, so it runs as a plain page.'), await text('#refsNote'));
for (let k = 0; k < 3; k++) await click('[data-action="next"]');
const shownText = await ev('document.body.innerText');
check('no made-up app name anywhere', !shownText.includes('app-16') && !shownText.includes('page 16 (page 16)') && !shownText.includes('16:page'));
check('the note stays after the editor closes', (await editorHidden()) === true && (await noteShown()));

// The status bar times the whole solve from JavaScript: with a clock that ticks 10 ms per reading,
// one pair of readings around it gives exactly 10 ms, and any extra reading inside would show.
await ev(`window.__now = performance.now; let t = 0; performance.now = () => (t += 10)`);
await click('[data-action="frames-inc"]');
const timed = await text('#solveTime');
await ev(`performance.now = window.__now`);
await click('[data-action="frames-dec"]');
check('solve time covers handing the results back', timed.endsWith('solve 10.00 ms'));


// Every view in both themes: screenshots and no borders.
await preset('class');
await click('#tabs .tab:nth-child(1)');
for (let k = 0; k < 4; k++) await click('[data-action="next"]');
for (const theme of ['dark', 'light']) {
  for (const v of ['simulate', 'analyze', 'table', 'lab']) {
    await view(v);
    const b = await borders();
    check(`${theme} ${v}: no borders`, b.length === 0, b.join(' '));
    await shot(`${theme}-${v}`);
  }
  await key('t');
  if (theme === 'dark') check('theme light', (await ev('document.documentElement.dataset.theme')) === 'light');
}

// 64 requests on a phone-width screen.
await view('simulate');
await apply(Array.from({ length: 64 }, (_, i) => i % 8).join(' '));
await click('#dock [data-v="1"]');
check('dock at 64 shows error', (await ev(`document.getElementById('refsError').offsetParent !== null`)) && (await text('#refsError')).includes('max 64'));
await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
await sleep(200);
for (const v of ['simulate', 'analyze', 'table', 'lab']) {
  await view(v);
  check(`64 refs ${v}: no page overflow`, await noOverflow());
  await shot(`narrow-${v}`);
}
await view('simulate');
check('64 refs: timeline scrolls itself', await ev(`const t = document.getElementById('timeline'); t.scrollWidth > t.clientWidth`));

// Follow-up checks; each block starts from a fresh load.
await send('Emulation.clearDeviceMetricsOverride');
const press = (sel) => ev(`const b = document.querySelector(${JSON.stringify(sel)}); b.focus(); b.click()`);
const attr = (sel, a) => ev(`document.querySelector(${JSON.stringify(sel)}).getAttribute('${a}')`);
const phone = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });

// Space on a focused button presses it instead of starting playback.
await reload();
const stolen = await ev(`const b = document.querySelector('[data-action="predict"]'); b.focus(); !b.dispatchEvent(new KeyboardEvent('keydown', {key: ' ', bubbles: true, cancelable: true}))`);
check('Space is left to the focused button', !stolen && (await text('#playBtn')) === '▶ Play');

// Keyboard focus survives rebuilds and follows the Predict question.
await reload();
const focused = () => ev(`const a = document.activeElement; (a.dataset.action ?? a.tagName) + ':' + (a.dataset.v ?? '') + (a.closest('#score') ? '@score' : '')`);
await press('#tabs [data-v="lru"]');
check('focus stays on the policy tab', (await focused()) === 'policy:lru', await focused());
await view('analyze');
await press('#score [data-v="lfu"]');
check('focus stays on the scoreboard row', (await focused()) === 'policy:lfu@score', await focused());
await view('simulate');
await press('[data-action="predict"]');
for (let k = 0; k < 4; k++) await press('[data-action="guess"][data-v="miss"]');
check('a pending miss focuses the first victim', (await focused()) === 'victim:0', await focused());
await press('[data-action="victim"][data-v="1"]');
check('after the pick focus returns to Hit', (await focused()) === 'guess:hit', await focused());
for (let k = 0; k < 8; k++) await press('[data-action="guess"][data-v="hit"]');
await sleep(200);
check('a finished run leaves focus on Reset', (await focused()) === 'reset:', await focused());

// At 64 requests the message is reachable and gives working advice.
await reload();
await phone(390, 664);
await apply(Array.from({ length: 64 }, (_, i) => i % 8).join(' '));
await ev(`const b = document.querySelector('#dock [data-v="1"]'); b.scrollIntoView(); b.click()`);
await sleep(200);
const full = await text('#refsError');
check('64 error says what to do', full === 'refs: max 64 references. Use "edit" to shorten the list.', full);
check('64 error scrolls into view', await ev(`const r = document.getElementById('refsError').getBoundingClientRect(); r.top >= 0 && r.bottom <= innerHeight`));
await send('Emulation.clearDeviceMetricsOverride');

// Stepping left keeps the current matrix column clear of the sticky row header.
await reload();
await phone(420, 900);
await view('table');
for (let k = 0; k < 12; k++) await key('l');
const covered = [];
for (let k = 11; k >= 1; k--) {
  await key('h');
  const px = await ev(`Math.round(document.querySelector('.matrix .rh').getBoundingClientRect().right - document.querySelector('.matrix th.active').getBoundingClientRect().left)`);
  if (px > 1) covered.push(`${k}:${px}px`);
}
check('matrix column never slides under the row header', covered.length === 0, covered.join());
await send('Emulation.clearDeviceMetricsOverride');

// Analyze holds final numbers, so a step must not rebuild it.
await reload();
await view('analyze');
check('stepping does not rebuild Analyze', await ev(`const n = document.querySelector('#score .srow'); document.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight'})); n === document.querySelector('#score .srow')`));

// State is exposed to assistive tech and does not rely on colour.
await reload();
const pressedViews = [await attr('[data-action="view"][data-v="simulate"]', 'aria-pressed'), await attr('[data-action="view"][data-v="table"]', 'aria-pressed')];
check('view tabs expose the pressed one', pressedViews.join() === 'true,false', pressedViews.join());
check('policy tab exposes pressed', (await attr('#tabs .tab.active', 'aria-pressed')) === 'true');
check('edit exposes collapsed', (await attr('[data-action="edit"]', 'aria-expanded')) === 'false');
await click('[data-action="edit"]');
check('edit exposes expanded', (await attr('[data-action="edit"]', 'aria-expanded')) === 'true');
await click('[data-action="next"]');
const chip = [await attr('#timeline [data-step="1"]', 'aria-label'), await attr('#timeline [data-step="1"]', 'aria-current'), await attr('#timeline [data-step="2"]', 'aria-label')];
check('timeline names the result', String(chip[0]).endsWith(', miss') && chip[1] === 'step' && !String(chip[2]).includes(', '), JSON.stringify(chip));
const mark = await ev(`getComputedStyle(document.querySelector('#timeline [data-step="1"]'), '::after').content`);
check('timeline marks a miss without colour', mark === '"M"', mark);
check('predict exposes off', (await attr('#predictBtn', 'aria-pressed')) === 'false');
await click('#predictBtn');
check('predict exposes on', (await attr('#predictBtn', 'aria-pressed')) === 'true');
check('predict prompt is announced', (await attr('#predictPrompt', 'aria-live')) === 'polite');
await shot('chips');

// The victim question still names the incoming page.
await reload();
await click('#predictBtn');
for (let k = 0; k < 4; k++) await click('[data-action="guess"][data-v="miss"]');
const ask = await text('#predictPrompt');
check('victim question names the page', ask === 'Which slot will be kicked out for firefox (2)? Pick its card.', ask);

// When every policy ties, none is singled out as lowest.
await reload();
await apply('1 2 3');
await view('analyze');
const marks = await ev(`[...document.querySelectorAll('#score .srow')].map(r => r.classList.contains('best') + ' ' + r.querySelector('.sbest').textContent).join()`);
check('a full tie marks no policy lowest', marks === Array(4).fill('false all tied').join(), marks);

// A matrix click cannot reveal an unanswered step either.
await reload();
await click('#predictBtn');
await click('[data-action="guess"][data-v="miss"]');
await click('[data-action="guess"][data-v="miss"]');
await view('table');
await click('.matrix th[data-col="7"]');
await view('simulate');
check('matrix click cannot skip ahead in Predict', (await text('#stepLbl')) === 'step 2 / 12', await text('#stepLbl'));

// The window shell: tab bar, repository link, margins and small screens.
const screen = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
const gradients = () =>
  ev(`const hit = [...document.querySelectorAll('*')].flatMap(e => [null, '::before', '::after'].filter(p => getComputedStyle(e, p).backgroundImage.includes('gradient')).map(p => e.tagName + (p ?? ''))); hit.concat([...document.querySelectorAll('linearGradient, radialGradient')].map(e => e.tagName)).slice(0, 5)`);
await reload();
check('view tabs sit in the tab bar', (await ev(`document.querySelectorAll('#status [data-action="view"]').length`)) === 4);
const repo = await ev(`const a = document.querySelector('a.repo'); a ? [a.href, a.target, a.rel] : []`);
check('repo link', repo[0] === 'https://github.com/Furina-star/hyprpage' && repo[1] === '_blank' && repo[2].includes('noopener'), JSON.stringify(repo));
await screen(1280, 900);
await sleep(200);
check('window leaves a margin on desktop', await ev(`const r = document.querySelector('.win')?.getBoundingClientRect(); !!r && r.left > 0 && r.bottom < innerHeight`));
// A 1280px laptop keeps the setup controls on one line, with and without a scrollbar.
await screen(1280, 800);
for (const v of ['simulate', 'analyze']) {
  await view(v);
  await sleep(200);
  const mid = (qs) => ev(`${JSON.stringify(qs)}.map(q => { const r = document.querySelector(q).getBoundingClientRect(); return Math.round(r.top + r.height / 2); })`);
  const bar = await mid(['.top .title', v === 'simulate' ? '#preset' : '#setupSummary', v === 'simulate' ? '[data-action="edit"]' : '[data-action="guide-open"]', v === 'simulate' ? '#predictBtn' : '[data-action="guide-open"]']);
  check(`top bar is one line (${v})`, Math.max(...bar) - Math.min(...bar) <= 2, bar.join());
  const tabs = await mid(['#tabs', '#pinBtn']);
  check(`policy tabs and pin are one line (${v})`, Math.max(...tabs) - Math.min(...tabs) <= 2, tabs.join());
}
await screen(1366, 600);
await view('analyze');
await sleep(200);
check('short screen keeps the tab bar', await ev(`const app = document.querySelector('.app'); !!app && document.getElementById('status').getBoundingClientRect().bottom <= innerHeight && document.documentElement.scrollHeight <= innerHeight && app.scrollHeight > app.clientHeight`));
await shot('short');
await screen(1920, 1080);
await view('simulate');
await sleep(200);
check('very large screen: no page scroll', await ev('document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth'));
await shot('large');
await phone(420, 900);
await view('analyze');
await sleep(200);
const atTop = await ev(`window.scrollTo(0, 0); document.getElementById('status').getBoundingClientRect().bottom <= innerHeight + 1`);
const atEnd = await ev(`window.scrollTo(0, document.body.scrollHeight); document.getElementById('status').getBoundingClientRect().bottom <= innerHeight + 1`);
const edge = await ev(`document.querySelector('.win')?.getBoundingClientRect().left`);
check('phone fills the screen', edge === 0 && atTop && atEnd && (await noOverflow()), `${edge} ${atTop} ${atEnd}`);
await shot('phone-shell');
await send('Emulation.clearDeviceMetricsOverride');
await view('simulate');
for (const theme of ['dark', 'light']) {
  const g = await gradients();
  check(`${theme}: no gradients`, g.length === 0, g.join(' '));
  // Square window floating on a halo: accent blue in the dark theme, black in the light one.
  const [radius, shadow] = await ev(`const s = getComputedStyle(document.querySelector('.win')); [s.borderRadius, s.boxShadow]`);
  check(`${theme}: window has square corners`, radius === '0px', radius);
  const halo = theme === 'dark' ? /^color\(srgb 0\.47\d* 0\.63\d* 0\.96\d* \/ [\d.]+\) 0px 0px 22px/ : /^rgba\(0, 0, 0, [\d.]+\) 0px 0px 22px/;
  check(`${theme}: window halo colour`, halo.test(shadow), shadow);
  await key('t');
}

// A short window makes the content scroll, with the app's own 10px scrollbar.
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 500, deviceScaleFactor: 1, mobile: false });
await sleep(300);
const gutter = await ev(`const a = document.querySelector('.app'); [a.scrollHeight > a.clientHeight, a.offsetWidth - a.clientWidth, getComputedStyle(a).scrollbarWidth]`);
check('content scrollbar is the styled 10px bar', gutter.join() === 'true,10,auto', gutter.join());
await shot('scrollbar');
await send('Emulation.clearDeviceMetricsOverride');

// App icons are drawn SVG, so no font fallback can shift them off the label.
await click('.chip[data-step="3"]');
const icons = await ev(`[...document.querySelectorAll('.dock-app')].map(b => { const s = b.querySelector('.glyph svg'); if (!s) return 'missing'; const a = s.getBoundingClientRect(), c = b.getBoundingClientRect(); return Math.abs(a.top + a.bottom - c.top - c.bottom) <= 3 && a.width >= 12 && a.width === a.height ? s.innerHTML : 'off'; })`);
check('every app has its own centred icon', icons.length === 8 && new Set(icons).size === 8 && !icons.some((i) => i === 'missing' || i === 'off'), icons.map((i) => i.slice(0, 7)).join());
const cards = await ev(`[...document.querySelectorAll('.card:not(.empty)')].map(e => [!!e.querySelector('.card-id svg'), e.querySelector('.card-app').textContent.trim()])`);
check('frames show the app icon and name', cards.length > 0 && cards.every(([svg, name]) => svg && /^[a-z]+$/.test(name)), cards.join(' '));

// Fastfetch pane: shown on wide screens and counting only the steps taken.
const paneWidth = () => ev(`document.getElementById('pane')?.getBoundingClientRect().width ?? -1`);
const paneText = () => ev(`document.getElementById('pane')?.textContent ?? ''`);
const paneHas = async (...parts) => {
  const t = await paneText();
  return [parts.every((p) => t.includes(p)), t];
};
await reload();
await screen(1280, 900);
await sleep(200);
check('pane shows at 1280', (await paneWidth()) > 0);
await screen(1000, 900);
await sleep(200);
check('pane hides at 1000', (await paneWidth()) === 0, String(await paneWidth()));
await send('Emulation.clearDeviceMetricsOverride');
check('pane starts at Arch with no counts', ...(await paneHas('fastfetch', 'guest@hyprpage', 'Arch Linux', 'Step0 / 12')));
check('pane has no Hits or Faults rows', !(await ev(`document.getElementById('pane').textContent`)).match(/Hits|Faults/));
for (let k = 0; k < 4; k++) await click('[data-action="next"]');
check('pane follows the steps', ...(await paneHas('Step4 / 12')));
await shot('pane');
await reload();
await click('#predictBtn');
await click('[data-action="guess"][data-v="miss"]');
await click('[data-action="guess"][data-v="miss"]');
check('pane cannot run ahead in Predict', ...(await paneHas('Step2 / 12')));
await view('analyze');
check('pane cannot run ahead on Analyze', ...(await paneHas('Step2 / 12')));

// Wallpapers: ridges by default, each selectable, photographs fetched only when chosen.
const wallpaper = () =>
  ev(`const el = document.querySelector('.wallpaper'); const art = [...(el?.querySelectorAll('svg') ?? [])].filter(s => getComputedStyle(s).display !== 'none').map(s => s.getAttribute('class')); [document.documentElement.dataset.wallpaper ?? '', art.join(), el ? getComputedStyle(el, '::before').backgroundImage : '']`);
const photosFetched = () => ev(`performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('.jpg'))`);
await reload();
const first = await wallpaper();
check('ridges by default', first[0] === 'ridges' && first[1] === 'wp-ridges', JSON.stringify(first));
check('photos load only when chosen', (await photosFetched()).length === 0, JSON.stringify(await photosFetched()));
await screen(1280, 900);
for (const name of ['ridges', 'frames', 'tiles', 'stars', 'contours', 'wave', 'rain', 'redfuji', 'snow', 'wheat', 'andes']) {
  await ev(`localStorage.setItem('hyprpage.wallpaper', '${name}')`);
  await reload();
  await sleep(300);
  const [id, art, image] = await wallpaper();
  const drawn = ['ridges', 'frames', 'tiles', 'stars', 'contours'].includes(name);
  check(`wallpaper ${name} applies`, id === name && (drawn ? art === `wp-${name}` : art === '' && image.includes(name)), `${id} ${art} ${image}`);
  await shot(`wp-${name}-dark`);
  await key('t');
  await shot(`wp-${name}-light`);
  await key('t');
}
await ev(`localStorage.removeItem('hyprpage.wallpaper')`);
await send('Emulation.clearDeviceMetricsOverride');

// Settings dialog: modal, each choice applies at once and is remembered.
const dialogOpen = () => ev(`document.querySelector('dialog#settings')?.open === true`);
const openDialog = () => maybeClick('[data-action="settings"]');
const choose = (id, v) => ev(`const s = document.getElementById('${id}'); if (s) { s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); }`);
const escape = async () => {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(100);
};
const root = (name) => ev(`document.documentElement.dataset.${name} ?? ''`);
await ev('localStorage.clear(); localStorage.setItem("hyprpage.guideSeen", "1"); localStorage.setItem("hyprpage.theme", "dark"); localStorage.setItem("hyprpage.switcher", "on")');
await reload();
await screen(1280, 900);
check('theme and labels left the header', await ev(`!document.getElementById('themeBtn') && !document.querySelector('header [data-action="labels"]')`));
await openDialog();
check('settings opens modal', await ev(`document.querySelector('dialog#settings')?.matches(':modal') === true`));
for (const theme of ['dark', 'light']) {
  await maybeClick(`[data-action="theme-set"][data-v="${theme}"]`);
  check(`theme ${theme} applies at once`, (await root('theme')) === theme, await root('theme'));
  const b = await borders();
  check(`${theme}: dialog has no borders`, (await dialogOpen()) && b.length === 0, b.join(' '));
  const corner = await ev(`getComputedStyle(document.querySelector('.prefs-dialog')).borderRadius`);
  check(`${theme}: dialog has square corners`, corner === '0px', corner);
  await shot(`settings-${theme}`);
}
await escape();
check('Escape shuts settings', !(await dialogOpen()));
await openDialog();
await maybeClick('[data-action="settings-close"]');
check('Close shuts settings', !(await dialogOpen()));
const saved = [
  ['theme', () => root('theme'), 'light'],
  ['labels', () => ev(`document.querySelector('[data-action="labels"].on')?.dataset.v ?? ''`), 'raw'],
  ['explanation', () => ev(`document.querySelector('.say [data-action="explain"].on')?.dataset.v ?? ''`), 'tech'],
  ['wallpaper', () => root('wallpaper'), 'frames'],
  ['distro', async () => ((await paneText()).includes('Fedora') ? 'fedora' : 'other'), 'fedora'],
  ['speed', () => ev(`document.getElementById('speed').value`), '300'],
  ['default policy', () => ev(`document.querySelector('#tabs').textContent.includes('LFU*') ? 'lfu' : 'other'`), 'lfu'],
];
await openDialog();
await maybeClick('dialog [data-action="labels"][data-v="raw"]');
await maybeClick('dialog [data-action="explain"][data-v="tech"]');
await maybeClick('[data-action="wallpaper"][data-v="frames"]');
await choose('distroSel', 'fedora');
await choose('setSpeed', '300');
await choose('defaultSel', 'lfu');
for (const [name, read, want] of saved) check(`${name} applies at once`, (await read()) === want, await read());
check('a new default keeps the current policy', (await text('#tabs .tab.active')) === '1:FIFO', await text('#tabs .tab.active'));
await shot('settings-chosen');
await reload();
for (const [name, read, want] of saved) check(`${name} survives a reload`, (await read()) === want, await read());
await openDialog();
const shownValues = await ev(`['distroSel', 'setSpeed', 'defaultSel'].map(i => document.getElementById(i)?.value).join()`);
check('dialog shows the saved choices', shownValues === 'fedora,300,lfu', shownValues);
check('the saved wallpaper is marked', await ev(`!!document.querySelector('[data-action="wallpaper"][data-v="frames"].on')`));

// Reset forgets everything without reloading.
await ev('window.marker = 1');
await maybeClick('[data-action="prefs-reset"]');
const left = await ev(`Object.keys(localStorage).filter(k => k.startsWith('hyprpage.')).join()`);
check('reset restores defaults without reload', (await ev('window.marker === 1')) && (await root('wallpaper')) === 'ridges' && left === '', `${await root('wallpaper')} ${left}`);
await maybeClick('[data-action="guide-again"]');
check('guide-again closes settings and opens the guide', !(await dialogOpen()) && (await guideShown()));
await key('Escape');

// While the dialog is open the app's shortcuts do nothing.
await reload();
await openDialog();
const snapshot = async () => [await text('#stepLbl'), await text('#tabs .tab.active'), await root('theme')].join();
const before = await snapshot();
for (const k of ['2', 'l', 't']) await key(k);
check('shortcuts are inert while open', (await dialogOpen()) && (await snapshot()) === before, `${before} -> ${await snapshot()}`);
await maybeClick('[data-action="settings-close"]');
await key('l');
check('shortcuts work after closing', (await text('#stepLbl')) === 'step 1 / 12', await text('#stepLbl'));
await click('[data-action="play"]');
await openDialog();
check('opening pauses playback', (await dialogOpen()) && (await text('#playBtn')) === '▶ Play', await text('#playBtn'));
await escape();
await send('Emulation.clearDeviceMetricsOverride');

// About pages: static text and safe external links.
const panel = (id) => ev(`[document.getElementById('${id}').textContent.replace(/\\s+/g, ' '), [...document.querySelectorAll('#${id} a')].map(a => a.href)]`);
const REPO = 'https://github.com/Furina-star/hyprpage';
await reload();
await openDialog();
await click('[data-action="settings-tab"][data-v="app"]');
const [aboutText, aboutLinks] = await panel('tab-app');
const aboutMissing = ['FIFO', 'OPT', 'Rust', 'WebAssembly', '(1 - p) * ma + p * t_pf', 'MIT', '0.5.0', 'trademarks', 'nothing is sent'].filter((w) => !aboutText.includes(w));
check('about app', aboutMissing.length === 0 && aboutLinks.includes(REPO), `missing ${aboutMissing.join()} ${aboutLinks.join()}`);
check('about tab is the selected one', (await ev(`[...document.querySelectorAll('dialog [role="tab"]')].map(t => t.getAttribute('aria-selected')).join()`)) === 'false,false,false,true,false');
await shot('about-app');
const credited = ['van Gogh', 'Kanagawa', 'Copyright (c) 2023 Steph Ango', 'folke/tokyonight.nvim', 'Heart of the Andes', 'CC0 (The Met)'].filter((w) => !aboutText.includes(w));
check('about app credits palettes and pictures', credited.length === 0, `missing ${credited.join()}`);
const creditCounts = await ev(`[document.querySelectorAll('#creditPalettes a').length, document.querySelectorAll('#creditArt a').length].join()`);
check('every credit is a link', creditCounts === '12,6', creditCounts);
await click('[data-action="settings-tab"][data-v="us"]');
const [usText, usLinks] = await panel('tab-us');
const team = ['Furina-star', 'RoK-Kyu', 'hannndesu-bot', 'gorg_ciela', 'deyapei'];
const usMissing = ['About Us', 'team of five', 'No GitHub account', ...team].filter((w) => !usText.includes(w));
const usProfiles = ['Furina-star', 'RoK-Kyu', 'hannndesu-bot'].map((u) => `https://github.com/${u}`);
check('about us', usMissing.length === 0 && usProfiles.every((l) => usLinks.includes(l)) && usLinks.includes(REPO), `missing ${usMissing.join()} ${usLinks.join()}`);
check('about us lists five people, two without a link', (await ev(`document.querySelectorAll('#tab-us .team li').length + ',' + document.querySelectorAll('#tab-us .team li a').length`)) === '5,3');
await sleep(600);
check('about us avatars are bundled and loaded', (await ev(`[...document.querySelectorAll('#tab-us img')].every((i) => i.naturalWidth > 0 && new URL(i.src).origin === location.origin)`)) === true);
await shot('about-us');
const unsafe = await ev(`const all = [...document.querySelectorAll('dialog a[href^="http"]')]; all.length ? all.filter(a => a.target !== '_blank' || !a.rel.includes('noopener')).map(a => a.href) : ['no links']`);
check('external links are safe', unsafe.length === 0, unsafe.join(' '));
await phone(420, 700);
await click('[data-action="settings-tab"][data-v="app"]');
await sleep(200);
const small = await ev(`const body = document.querySelector('.dlg-body'); const c = document.querySelector('[data-action="settings-close"]')?.getBoundingClientRect(); [!!body && body.scrollHeight > body.clientHeight && body.scrollWidth <= body.clientWidth, !!c && c.width > 0 && c.right <= innerWidth && c.bottom <= innerHeight]`);
check('phone dialog scrolls', small[0] && small[1] && (await noOverflow()), JSON.stringify(small));
await shot('phone-about');
await maybeClick('[data-action="settings-close"]');
await send('Emulation.clearDeviceMetricsOverride');

// The content scrolls inside the window, so the scroll keys have to reach it.
const tap = async (name, code) => {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code });
  await sleep(100);
};
const pageDown = async () => {
  await tap('PageDown', 34);
  await sleep(400);
};
// A real pointer click, which the app tells apart from a keyboard one.
const mouse = async (sel) => {
  const [x, y] = await ev(`const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); [r.x + r.width / 2, r.y + r.height / 2]`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  await sleep(200);
};
const scrolled = () => ev(`const a = document.querySelector('.app'); a.scrollTop`);
const toTop = () => ev(`document.querySelector('.app').scrollTop = 0`);
await screen(1366, 500);
await reload();
await pageDown();
check('PageDown scrolls on load', (await scrolled()) > 0);
check('no focus ring on the content', (await ev(`getComputedStyle(document.querySelector('.app')).outlineStyle`)) === 'none');
await mouse('.tabbar [data-v="analyze"]');
await toTop();
await pageDown();
check('PageDown scrolls after a mouse view switch', (await scrolled()) > 0);
await mouse('.tabbar [data-action="settings"]');
await escape();
await toTop();
await pageDown();
check('PageDown scrolls after closing Settings', (await scrolled()) > 0);
await press('.tabbar [data-v="table"]');
check('keyboard view switch keeps focus on the tab', await ev(`document.activeElement.dataset.v === 'table'`));
await send('Emulation.clearDeviceMetricsOverride');

// Dialog tabs move with the arrow keys, and only the chosen one is in the tab order.
const fresh = async () => {
  // These checks use the policy tabs, so the switcher is on; its own section turns it off.
  await ev(`localStorage.clear(); localStorage.setItem('hyprpage.guideSeen', '1'); localStorage.setItem('hyprpage.switcher', 'on')`);
  await reload();
};
const focusedId = () => ev('document.activeElement.id');

// Settings is a side menu on wide screens and a row on phones; choices are shown as grids.
await fresh();
await press('.tabbar [data-action="settings"]');
check('settings opens on Appearance', await ev(`document.getElementById('tab-look')?.hidden === false`));
const choices = await ev(`[document.querySelectorAll('#palettes .btn').length, document.querySelectorAll('[data-action="wallpaper"]').length].join()`);
check('grids offer every choice', choices === '11,11', choices);
await maybeClick('[data-action="wallpaper"][data-v="wave"]');
const credit = () => ev(`document.getElementById('wallCredit')?.textContent ?? 'missing'`);
check('picture shows its credit', (await credit()).includes('Hokusai'), await credit());
await maybeClick('[data-action="wallpaper"][data-v="ridges"]');
check('drawn wallpaper shows its name only', (await credit()) === 'Flat ridges', await credit());
await phone(360, 700);
await sleep(200);
const row = await ev(`const m = document.querySelector('.dlg-menu')?.getBoundingClientRect(); const b = document.querySelector('.dlg-body'); [!!m && m.bottom <= b.getBoundingClientRect().top + 1, b.scrollWidth <= b.clientWidth]`);
check('phone menu is a row above the page', row[0] && row[1] && (await noOverflow()), JSON.stringify(row));
const menuCut = await ev(`const m = document.querySelector('.dlg-menu'); const box = m.getBoundingClientRect(); [...m.children].filter((b) => { const r = b.getBoundingClientRect(); return r.left < box.left || r.right > box.right || r.bottom > box.bottom; }).map((b) => b.textContent).join()`);
check('phone menu shows every page', menuCut === '', menuCut);
await shot('phone-settings');
await send('Emulation.clearDeviceMetricsOverride');

await fresh();
await screen(1280, 900);
await press('.tabbar [data-action="settings"]');
await ev(`document.getElementById('tabbtn-look')?.focus()`);
const walk = [];
const [down, up, home, end] = [['ArrowDown', 40], ['ArrowUp', 38], ['Home', 36], ['End', 35]];
for (const [name, code] of [down, down, down, down, down, up, home, end]) {
  await tap(name, code);
  walk.push((await focusedId()).replace('tabbtn-', ''));
}
check('arrow keys move through the settings menu', walk.join() === 'sim,system,app,us,look,us,look,us', walk.join());
check('the focused tab is shown', await ev(`!document.getElementById('tab-us').hidden && document.getElementById('tabbtn-us').getAttribute('aria-selected') === 'true'`));
const stops = await ev(`[...document.querySelectorAll('[role="tab"]')].map(t => t.tabIndex).join()`);
check('one tab stop in the tab list', stops === '-1,-1,-1,-1,0', stops);
await escape();
await press('.tabbar [data-action="settings"]');
await press('[data-action="guide-again"]');
check('keyboard "Show again" focuses the guide', (await focusedId()) === 'guideNext', await focusedId());

// The setup sits beside the title, and Predict and the tour stay flush right at every width.
for (const width of [701, 1100, 1200, 1280]) {
  await screen(width, 800);
  await fresh();
  const [beside, right] = await ev(`const bar = document.querySelector('.top .bar').getBoundingClientRect(); const end = document.querySelector('.bar-end').getBoundingClientRect(); [document.querySelector('.top .setup').getBoundingClientRect().left >= document.querySelector('.top .title').getBoundingClientRect().left, Math.round(bar.right - end.right)]`);
  check(`setup follows the title and the tour is flush right (${width})`, beside && right <= 2, `${beside} ${right}`);
}

// Key hints are shown whole or not at all, even with a long solve time.
const clipped = [];
for (let width = 701; width <= 1301; width += 20) {
  await screen(width, 800);
  await ev(`document.getElementById('solveTime').textContent = 'engine: rust-wasm · solve 88.88 ms'`);
  if (await ev(`const k = document.querySelector('.tabbar .keys'); !!k.offsetParent && k.scrollWidth > k.clientWidth`)) clipped.push(width);
}
check('key hints are never cut off', clipped.length === 0, clipped.join());
const hintAt = async (width) => {
  await screen(width, 800);
  return ev(`document.querySelector('.tabbar .keys').innerText`);
};
const [narrowHint, wideHint] = [await hintAt(1200), await hintAt(1280)];
check('palette and settings keys are hinted from 1280px', narrowHint.includes('t theme') && !narrowHint.includes('colours') && wideHint.includes('s settings'), `${narrowHint} | ${wideHint}`);
check('key hints show on a wide window', await ev(`!!document.querySelector('.tabbar .keys').offsetParent`));

await phone(420, 900);
await sleep(200);
const bar = await ev(`[Math.round(document.getElementById('status').getBoundingClientRect().height), !document.getElementById('solveTime').offsetParent]`);
check('phone tab bar is one row', bar[0] <= 40 && bar[1], bar.join());
await send('Emulation.clearDeviceMetricsOverride');

// Settings still change and reset when storage throws.
await screen(1280, 900);
const errorsBefore = errors.length;
await open(`${URL_}?blocked`);
await press('.tabbar [data-action="settings"]');
await maybeClick('[data-action="wallpaper"][data-v="frames"]');
const changed = await root('wallpaper');
await press('[data-action="prefs-reset"]');
check('storage blocked: change and reset work', changed === 'frames' && (await root('wallpaper')) === 'ridges' && errors.length === errorsBefore, `${changed} ${errors.slice(errorsBefore).join(' | ')}`);

// An unfamiliar user agent shows Tux; Random shows one of the offered distros.
await open(URL_);
await fresh();
const agent = await ev('navigator.userAgent');
await send('Emulation.setUserAgentOverride', { userAgent: 'SomethingElse/1.0', platform: 'Unknown' });
await press('.tabbar [data-action="settings"]');
const osRow = () => ev(`document.querySelector('#pane dd').textContent`);
await choose('distroSel', 'match');
check('unfamiliar user agent shows Tux', (await osRow()) === 'Linux', await osRow());
await choose('distroSel', 'random');
check('Random shows an offered distro', ['Arch Linux', 'Debian', 'Ubuntu', 'Fedora', 'Linux Mint', 'NixOS'].includes(await osRow()), await osRow());
await escape();
await send('Emulation.setUserAgentOverride', { userAgent: agent });

// Nothing but the focused control draws an outline.
const outlines = () =>
  ev(`[...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); return e !== document.activeElement && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; }).map(e => e.tagName + '.' + e.className).slice(0, 5)`);
for (const theme of ['dark', 'light']) {
  await ev(`localStorage.setItem('hyprpage.theme', '${theme}')`);
  await reload();
  const closed = await outlines();
  await press('.tabbar [data-action="settings"]');
  const found = closed.concat(await outlines());
  check(`${theme}: no outlines`, found.length === 0, found.join(' '));
  await escape();
}

// ?default= beats the stored choice; a value it does not know is ignored.
await fresh();
await ev(`localStorage.setItem('hyprpage.default', 'lru')`);
await open(`${URL_}?default=mfu`);
check('?default= beats the stored policy', (await text('#tabs .tab.active')).includes('MFU'), await text('#tabs .tab.active'));
await open(`${URL_}?default=nope`);
check('unknown ?default= is ignored', (await text('#tabs .tab.active')).includes('LRU'), await text('#tabs .tab.active'));
await send('Emulation.clearDeviceMetricsOverride');

// Rows scrolled under the exam header never show through it.
await fresh();
await phone(1280, 700);
await preset('class');
await key('ArrowRight');
await view('table');
await click('[data-action="trace"][data-v="exam"]');
const through = await ev(`(async () => {
  const box = document.querySelector('.scroll-y');
  box.scrollIntoView();
  const seen = [];
  for (const top of [60, 130, 220]) {
    box.scrollTop = top;
    await new Promise((r) => requestAnimationFrame(r));
    for (const th of box.querySelectorAll('thead th')) {
      const r = th.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit?.closest('tbody')) seen.push(top + ':' + th.textContent);
    }
  }
  return seen.length;
})()`);
check('rows never show through the exam header', through === 0, `${through} points`);
// Hit testing ignores shadows, so the cover over the cell gaps is read from the style.
const cover = await ev(`getComputedStyle(document.querySelector('.exam thead th')).boxShadow`);
check('the exam header covers the cell gaps', cover !== 'none', cover);
await send('Emulation.clearDeviceMetricsOverride');

// A scrollbar coming or going never moves the layout. Not `mobile`, so scrollbars take room.
const narrow = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
const widthOf = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().width`);
for (const [screen, width, short, tall] of [['desktop', 1280, 600, 2400], ['narrow window', 600, 700, 5000]]) {
  await fresh();
  await narrow(width, tall);
  const roomy = await widthOf('#view-simulate');
  await narrow(width, short);
  await sleep(100);
  const tight = await widthOf('#view-simulate');
  check(`${screen}: a page scrollbar does not change the width`, roomy === tight, `${roomy} then ${tight}`);
}
// The same holds inside the settings dialog, the tables and the timeline.
await fresh();
await phone(1280, 700);
await click('.tabbar [data-action="settings"]');
const pages = [];
for (const tab of await ev(`[...document.querySelectorAll('[role="tab"]')].map((t) => t.id)`)) {
  await click(`#${tab}`);
  pages.push(await widthOf('[role="tabpanel"]:not([hidden])'));
}
check('settings pages keep one width', pages.length > 1 && new Set(pages).size === 1, pages.join());
await click('[data-action="settings-close"]');
await view('table');
await click('[data-action="trace"][data-v="audit"]');
const lineWidth = () => widthOf('.audit .log-line');
await apply('1 2');
const fewLines = await lineWidth();
await apply(Array.from({ length: 64 }, (_, i) => i % 8).join(' '));
check('a long audit log keeps its width', fewLines === (await lineWidth()), `${fewLines} then ${await lineWidth()}`);
await view('simulate');
const rowHeight = () => ev(`document.querySelector('.timeline').getBoundingClientRect().height`);
const longRow = await rowHeight();
await apply('1 2');
check('a short timeline keeps its height', longRow === (await rowHeight()), `${longRow} then ${await rowHeight()}`);
await send('Emulation.clearDeviceMetricsOverride');

// App picker: names follow the choice everywhere, results never change.
await fresh();
const hidden = (sel) => ev(`!document.querySelector(${JSON.stringify(sel)})?.offsetParent`);
const textOr = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent.trim() ?? 'missing'`);
const picked = () => ev(`[...document.querySelectorAll('#appsEditor select')].map((s) => Number(s.value)).join()`);
const dockNames = () => ev(`[...document.querySelectorAll('#dock .dock-app')].map((b) => b.title.replace(/.*\\((.*)\\)/, '$1')).join()`);
const DEFAULT_NAMES = 'kitty,nvim,firefox,vesktop,spotify,obs,btop,thunar';
check('apps panel starts hidden', await hidden('#appsEditor'));
await ev(`document.querySelector('[data-action="edit"]')?.click()`);
check('edit shows the apps', !(await hidden('#appsEditor')));
const shape = await ev(`[...document.querySelectorAll('#appsEditor select')].map((s) => s.options.length).join()`);
check('8 pages with 16 apps each', shape === Array(8).fill(16).join(), shape);
await apply('0 1 2 3');
await ev(`document.querySelector('[data-action="edit"]')?.click()`);
for (let i = 0; i < 4; i++) await key('ArrowRight');
const appsBefore = await textOr('#sofar');
await ev(`document.getElementById('app-0')?.focus()`);
await choose('app-0', '9');
const renamed = [
  (await dockNames()).split(',')[0],
  await ev(`document.querySelector('#timeline .chip').title`),
  await textOr('#swap'),
];
check('new name in dock, timeline and swap', renamed[0] === 'chromium' && renamed[1].endsWith('0:chromium') && renamed[2].includes('0:chromium'), renamed.join(' | '));
check('results do not change', (await textOr('#sofar')) === appsBefore, await textOr('#sofar'));
check('focus stays on the drop-down', (await ev('document.activeElement.id')) === 'app-0');
await view('table');
check('table shows the new name', (await textOr('#view-table')).includes('chromium'));
await view('simulate');
await key('ArrowLeft');
check('frame card shows the new name', (await textOr('#frames')).includes('chromium'), await textOr('#frames'));
await choose('app-0', '1');
check('picking a used app swaps', (await picked()) === '1,9,2,3,4,5,6,7', await picked());
await reload();
check('choice survives a reload', (await dockNames()).startsWith('nvim,chromium,firefox'), await dockNames());
await ev(`document.querySelector('[data-action="edit"]')?.click()`);
await ev(`document.querySelector('[data-action="shuffle-apps"]')?.click()`);
const shuffled = await picked();
check('shuffle gives eight new distinct apps', shuffled !== '1,9,2,3,4,5,6,7' && new Set(shuffled.split(',')).size === 8, shuffled);
await ev(`document.querySelector('[data-action="reset-apps"]')?.click()`);
check('reset apps restores the names', (await dockNames()) === DEFAULT_NAMES, await dockNames());
await click('[data-action="labels"][data-v="raw"]');
await key('ArrowRight');
const namesShown = await ev(`document.querySelector('#frames').textContent + [...document.querySelectorAll('#timeline .chip')].map((c) => c.title).join() + document.getElementById('swap').textContent`);
check('raw labels show no app names', !DEFAULT_NAMES.split(',').some((n) => namesShown.includes(n)), namesShown);
await phone(390, 800);
check('panel does not scroll sideways on a phone', (await noOverflow()) && !(await hidden('#appsEditor')));
await send('Emulation.clearDeviceMetricsOverride');
await choose('app-0', '15');
await ev(`document.querySelector('[data-action="prefs-reset"]').click()`);
check('reset preferences restores the apps', (await dockNames()) === DEFAULT_NAMES, await dockNames());
await ev(`localStorage.setItem('hyprpage.apps', '0,0,0')`);
await reload();
check('a corrupt stored choice gives the defaults', (await dockNames()) === DEFAULT_NAMES, await dockNames());

// Pages are added and removed at the end, between 2 and 16.
await fresh();
await click('[data-action="edit"]');
const pageCount = () => ev(`[document.querySelectorAll('#appsEditor select').length, document.querySelectorAll('#dock .dock-app').length].join()`);
const pageButton = (a) => ev(`document.querySelector('[data-action="${a}-page"]')?.click()`);
const disabled = (a) => ev(`document.querySelector('[data-action="${a}-page"]')?.getAttribute('aria-disabled') ?? 'missing'`);
await ev(`document.querySelector('[data-action="add-page"]')?.focus()`);
await pageButton('add');
check('+ page adds a drop-down and a dock app', (await pageCount()) === '9,9' && (await dockNames()).endsWith('vscode'), `${await pageCount()} ${await dockNames()}`);
check('focus stays on + page', (await ev('document.activeElement.dataset.action')) === 'add-page');
for (let i = 0; i < 10; i++) await pageButton('add');
check('pages stop at 16', (await pageCount()) === '16,16' && (await disabled('add')) === 'true', `${await pageCount()} ${await disabled('add')}`);
await phone(390, 800);
check('16 pages do not scroll sideways on a phone', await noOverflow());
await send('Emulation.clearDeviceMetricsOverride');
for (let i = 0; i < 20; i++) await pageButton('remove');
check('pages stop at 2', (await pageCount()) === '2,2' && (await disabled('remove')) === 'true' && (await disabled('add')) === 'false', `${await pageCount()} ${await disabled('remove')}`);
await reload();
// Class Notes uses page 7, so loading it shows eight apps and leaves the stored two alone.
const storedApps = () => ev(`localStorage.getItem('hyprpage.apps')?.split(',').length`);
check('the stored page count survives a reload', (await storedApps()) === 2 && (await pageCount()) === '8,8', `${await storedApps()} ${await pageCount()}`);
await click('[data-action="edit"]');
for (let i = 0; i < 6; i++) await pageButton('remove');
await click('[data-action="random-refs"]');
const two = await ev(`document.getElementById('refs').value`);
check('random list uses the current pages', two.split(', ').every((n) => Number(n) < 2), two);
await apply('0 1 5');
check('applying adds the missing apps', (await pageCount()) === '6,6' && (await textOr('#refsNote')) === 'Added apps for pages 2 to 5.', `${await pageCount()} ${await textOr('#refsNote')}`);
await pageButton('remove');
const shortNote = await textOr('#refsNote');
check('the note names the new range', shortNote === 'Page 5 has no app. Apps cover pages 0 to 4, so it runs as a plain page.', shortNote);
await apply('0 1 5');
check('applying an unchanged list keeps a removed page removed', (await pageCount()) === '5,5', await pageCount());
await click('[data-action="reset-apps"]');
check('reset apps brings back eight pages', (await pageCount()) === '8,8' && (await dockNames()) === DEFAULT_NAMES, await pageCount());
check('and the note follows', await hidden('#refsNote'), await textOr('#refsNote'));

// One panel edits references and apps; Apply closes it only when the list is accepted.
await fresh();
const clickIf = (a) => ev(`document.querySelector('[data-action="${a}"]')?.click()`);
const typed = () => ev(`document.getElementById('refs').value`);
const typeRefs = (v) => ev(`document.getElementById('refs').value = ${JSON.stringify(v)}`);
const focusedAction = () => ev(`document.activeElement.dataset.action ?? document.activeElement.tagName`);
// A real key press, so a button that gains focus during it would also react.
const pressEnter = async () => {
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...enter, text: '\r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
  await sleep(100);
};
const buttons = await ev(`['edit', 'edit-refs', 'edit-apps'].map((a) => document.querySelectorAll('[data-action="' + a + '"]').length).join()`);
check('there is one edit button', buttons === '1,0,0', buttons);
await clickIf('edit');
check('it shows references, apps and random list together', !(await hidden('#refs')) && !(await hidden('#app-0')) && !(await hidden('#editor [data-action="random-refs"]')));
check('the dock only opens apps', (await ev(`document.querySelectorAll('#dockRow select, #dockRow [data-action]:not(.dock-app)').length`)) === 0);
for (let i = 0; i < 3; i++) await key('ArrowRight');
const original = await typed();
await typeRefs('1, x');
await clickIf('apply');
check('a bad list keeps the editor open', (await editorHidden()) === false && !(await hidden('#refsError')));
await typeRefs(original);
await clickIf('apply');
check('Apply on an unchanged list closes and keeps the step', (await editorHidden()) === true && (await text('#stepLbl')) === 'step 3 / 12' && (await hidden('#refsError')), await text('#stepLbl'));
check('focus returns to edit', (await focusedAction()) === 'edit', await focusedAction());
await clickIf('edit');
await typeRefs('3 3 1');
await clickIf('add-page');
check('typed text survives an app change', (await typed()) === '3 3 1', await typed());
await clickIf('apply');
check('Apply on a changed list closes and restarts', (await editorHidden()) === true && (await text('#stepLbl')) === 'step 0 / 3', await text('#stepLbl'));
await clickIf('edit');
const beforeRoll = await typed();
await clickIf('random-refs');
check('random list keeps the editor open', (await editorHidden()) === false && (await typed()) !== beforeRoll, await typed());
await ev(`document.getElementById('refs').focus()`);
await typeRefs('2 1');
await pressEnter();
check('Enter applies and the editor stays closed', (await editorHidden()) === true && (await text('#stepLbl')) === 'step 0 / 2' && (await focusedAction()) === 'edit', `${await editorHidden()} ${await text('#stepLbl')} ${await focusedAction()}`);
await clickIf('edit');
await typeRefs('5 5');
await clickIf('edit');
check('pressing edit again closes without applying', (await editorHidden()) === true && (await text('#stepLbl')) === 'step 0 / 2', await text('#stepLbl'));
await clickIf('edit');
await view('table');
const offSim = await hidden('#editor');
await view('simulate');
check('the editor hides off Simulate and returns with it', offSim && !(await hidden('#editor')), `${offSim}`);
const fieldsBefore = await ev(`document.querySelectorAll('#appsEditor select').length`);
await clickIf('add-page');
const fieldsAfter = await ev(`document.querySelectorAll('#appsEditor select').length`);
check('pages added in the editor update the drop-downs', !(await hidden('#app-0')) && fieldsAfter === fieldsBefore + 1, `${fieldsBefore} to ${fieldsAfter}`);
await view('simulate');

// Random list: a fresh run from pages 0 to 7, frame count kept.
await fresh();
await click('[data-action="frames-inc"]');
await key('ArrowRight');
await ev(`document.querySelector('[data-action="random-refs"]')?.click()`);
const list = async () => (await ev(`document.getElementById('refs').value`)).split(', ').map(Number);
const rolled = await list();
check('random list has 12 requests from pages 0-7', rolled.length === 12 && rolled.every((n) => n >= 0 && n <= 7), rolled.join());
check('random list keeps frames and restarts', (await text('#framesVal')) === '4' && (await text('#stepLbl')) === 'step 0 / 12', await text('#stepLbl'));
check('workload shows Custom', (await ev(`document.getElementById('preset').value`)) === 'custom');
await click('#predictBtn');
await click('[data-action="guess"][data-v="miss"]');
await ev(`document.querySelector('[data-action="random-refs"]')?.click()`);
check('random list starts a new quiz', (await text('#predictScore')) === 'score 0 / 0' && (await text('#stepLbl')).startsWith('step 0 /') && (await ev(`document.querySelectorAll('#timeline .hit, #timeline .miss').length`)) === 0, `${await text('#predictScore')} ${await text('#stepLbl')}`);
await click('#predictBtn');

// Colours: a palette, then fine-tuned roles; both themes and reloads keep them.
await fresh();
await ev(`localStorage.setItem('hyprpage.theme', 'dark')`);
await reload();
await screen(1280, 900);
const token = (name) => ev(`getComputedStyle(document.documentElement).getPropertyValue('${name}').trim()`);
const tokens = async (...names) => (await Promise.all(names.map(token))).join();
const pick = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.click()`);
const swatch = (role, accent) => `[data-action="tune"][data-role="${role}"][data-v="${accent}"]`;
const chosen = () => ev(`[...document.querySelectorAll('[data-action="tune"][aria-pressed="true"]')].map((b) => b.dataset.v).join()`);
const TOKYO = '#1a1b26,#7aa2f7,#7dcfff,#9ece6a,#f7768e';
const colours = () => tokens('--bg', '--blue', '--cyan', '--green', '--red');
check('default colours are Tokyo Night', (await colours()) === TOKYO, await colours());
const farBefore = await token('--wp-far');
await pick('.tabbar [data-action="settings"]');
const offered = await ev(`[document.querySelectorAll('[data-action="palette"]').length, document.querySelectorAll('[data-action="tune"]').length].join()`);
check('11 palettes and 4 rows of 8 swatches', offered === '11,32', offered);
check('default swatches are marked', (await chosen()) === 'blue,cyan,green,red', await chosen());
await pick('[data-action="palette"][data-v="nord"]');
check('a palette recolours at once', (await colours()) === '#2e3440,#88c0d0,#81a1c1,#a3be8c,#c87a81', await colours());
check('its swatches are marked', (await chosen()) === 'cyan,blue,green,red', await chosen());
check('drawn wallpaper follows the palette', (await token('--wp-far')) !== farBefore, await token('--wp-far'));
const unfold = () => ev(`const d = document.querySelector('#tab-look details'); if (d) d.open = true; !!d`);
check('swatches are folded away', await ev(`document.querySelector('#tab-look details')?.open === false`));
await unfold();
await press(swatch('primary', 'orange'));
check('fine-tuning changes one role', (await colours()) === '#2e3440,#d08770,#81a1c1,#a3be8c,#c87a81', await colours());
check('focus stays on the swatch', (await ev('`${document.activeElement.dataset.role} ${document.activeElement.dataset.v}`')) === 'primary orange');
await shot('colours-nord');
await pick('[data-action="theme-set"][data-v="light"]');
check('the theme switch keeps palette and tuning', (await token('--bg')) === '#eceff4' && (await token('--blue')) === (await token('--a-orange')), await colours());
const lightBorders = await borders();
check('colour controls draw no borders', lightBorders.length === 0, lightBorders.join(' '));
await shot('colours-nord-light');
await pick('[data-action="theme-set"][data-v="dark"]');
await pick('[data-action="palette"][data-v="tokyo"]');
check('tuning stays with its palette', (await colours()) === TOKYO, await colours());
await pick('[data-action="palette"][data-v="nord"]');
await reload();
check('palette and tuning survive a reload', (await tokens('--bg', '--blue')) === '#2e3440,#d08770', await colours());
await pick('.tabbar [data-action="settings"]');
await phone(390, 800);
await unfold();
const dialogFits = await ev(`const b = document.querySelector('.dlg-body'); b.scrollWidth <= b.clientWidth`);
check('colour rows wrap on a phone', dialogFits && (await noOverflow()));
await screen(1280, 900);
await pick('[data-action="colours-reset"]');
check('reset colours returns to Tokyo Night', (await colours()) === TOKYO && (await ev(`localStorage.getItem('hyprpage.tune')`)) === '{}', await colours());
await pick('[data-action="palette"][data-v="nord"]');
await pick(swatch('miss', 'purple'));
await pick('[data-action="prefs-reset"]');
check('reset preferences clears colours', (await root('palette')) === 'tokyo' && (await token('--red')) !== (await token('--a-purple')), await root('palette'));
await ev(`localStorage.setItem('hyprpage.palette', 'mud'); localStorage.setItem('hyprpage.tune', '{')`);
await reload();
check('corrupt stored colours give the defaults', (await root('palette')) === 'tokyo', await root('palette'));

// Opening text: plain, saved, cleared by reset and cut off on a narrow screen.
const typeTitle = (v) => ev(`const i = document.getElementById('titleInput'); if (i) { i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')) } !!i`);
const titleNow = () => ev(`const t = document.getElementById('titleText'); t ? [t.textContent, t.children.length, document.getElementById('titleInput')?.value].join('|') : 'none'`);
await typeTitle('<b>hi</b>');
check('opening text shows as plain text', (await titleNow()) === '<b>hi</b>|0|<b>hi</b>', await titleNow());
await reload();
check('opening text survives a reload', (await titleNow()) === '<b>hi</b>|0|<b>hi</b>', await titleNow());
await pick('[data-action="prefs-reset"]');
check('reset restores the opening text', (await titleNow()) === 'hyprpage|0|', await titleNow());
await typeTitle('furina ');
check('typing is not rewritten', (await titleNow()) === 'furina|0|furina ', await titleNow());
await typeTitle('   ');
check('blank text gives the default title', (await titleNow()).startsWith('hyprpage|0|'), await titleNow());
await typeTitle('W'.repeat(40));
await phone(360, 800);
const cut = await ev(`const t = document.getElementById('titleText'); !!t && t.scrollWidth > t.clientWidth && getComputedStyle(t).textOverflow === 'ellipsis'`);
check('a long title is cut on a phone', cut && (await noOverflow()), await titleNow());
await shot('phone-title');
await screen(1280, 900);
await pick('[data-action="prefs-reset"]');

// Keys: `c` cycles the palette and `s` opens settings; fields, modifiers and the open dialog are left alone.
const chord = (k, init = {}, sel = 'body') =>
  ev(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new KeyboardEvent('keydown', {key: '${k}', bubbles: true, cancelable: true, ...${JSON.stringify(init)}}))`);
const settingsShown = () => ev(`document.querySelector('dialog#settings').open`);
await screen(1280, 900);
await chord('c');
check('c picks the next palette', (await root('palette')) === 'catppuccin' && (await ev(`localStorage.getItem('hyprpage.palette')`)) === 'catppuccin', await root('palette'));
await chord('C', { shiftKey: true });
check('C does the same', (await root('palette')) === 'gruvbox', await root('palette'));
for (const mod of ['ctrlKey', 'altKey', 'metaKey']) {
  await chord('c', { [mod]: true });
  await chord('s', { [mod]: true });
}
await chord('c', {}, '#preset');
await chord('s', {}, '#preset');
check('c and s skip fields and modifiers', (await root('palette')) === 'gruvbox' && !(await settingsShown()), await root('palette'));
const sHandled = !(await chord('s'));
check('s opens settings on the first tab', sHandled && (await settingsShown()) && (await visible('#palettes')));
await chord('c');
check('c is ignored while settings is open', (await root('palette')) === 'gruvbox', await root('palette'));
await click('[data-action="settings-close"]');
await chord('S', { shiftKey: true });
check('S opens settings too', await settingsShown());
await click('[data-action="settings-close"]');
const hint = await text('.keys');
check('footer names the new keys', hint.includes('c colours') && hint.includes('s settings'), hint);
for (const width of [1280, 1024]) {
  await screen(width, 900);
  const lines = await ev(`const r = document.createRange(); r.selectNodeContents(document.querySelector('.keys')); new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size`);
  check(`footer key hint is one line at ${width}px`, lines <= 1 && (await noOverflow()), `${lines}`);
}
check('settings button names its key', (await attr('.tabbar [data-action="settings"]', 'title')) === 'Settings (s)');
const keyList = await ev(`[...document.querySelectorAll('#settings dt code')].map((c) => c.textContent)`);
check('About lists the new keys', keyList.includes('s') && keyList.includes('c'), keyList.join());
await shot('footer-keys');
await send('Emulation.clearDeviceMetricsOverride');

// The opening: skipped with reduced motion, replayable, cut short by any input, never a trap.
const introState = () => ev(`document.documentElement.dataset.intro ?? ''`);
const animating = () => ev(`document.getAnimations().filter((a) => a.playState === 'running').length`);
const winStyle = (name) => ev(`const w = document.querySelector('.win'); w ? getComputedStyle(w).${name} : 'no .win'`);
await fresh();
check('reduce motion: no intro, nothing hidden', (await introState()) === '' && (await animating()) === 0 && (await winStyle('opacity')) === '1', `${await introState()} ${await animating()}`);
await press('.tabbar [data-action="settings"]');
check('reduce motion hides Replay', await ev(`const b = document.querySelector('[data-action="intro-replay"]'); !!b && !b.offsetParent`));
await escape();
await motion('no-preference');
await maybeClick('[data-action="settings"]');
await maybeClick('[data-action="intro-replay"]');
check('Replay plays the opening', (await introState()) === 'play' && (await animating()) > 0 && !(await dialogOpen()), `${await introState()} ${await animating()}`);
const typing = await ev(`const s = getComputedStyle(document.getElementById('titleText')); [s.animationDuration, s.animationDelay].join('|')`);
check('the title types slowly enough to follow', typing === '0.7s|0.1s', typing);
await key('l');
check('a key finishes it and still works', (await introState()) === '' && (await text('#stepLbl')) === 'step 1 / 12', await text('#stepLbl'));
await escape();
await maybeClick('[data-action="settings"]');
await maybeClick('[data-action="intro-replay"]');
await sleep(1300);
check('it ends by itself', (await introState()) === '' && (await winStyle('transform')) === 'none');
await send('Page.reload');
// The context is gone for a moment while the page reloads, so a failed read just tries again.
let played = false;
for (let i = 0; i < 60 && !played; i++) {
  await sleep(25);
  played = (await introState().catch(() => '')) === 'play';
}
await sleep(1500);
check('it plays on load and finishes', played && (await introState()) === '' && (await winStyle('opacity')) === '1', `${played} ${await introState()}`);
// Elsewhere: a frame pops only when its step changes, and every effect is shorter than a 4x step.
const popping = () => ev(`document.querySelectorAll('#frames .card.fx').length`);
await fresh();
await key('l');
check('a loading frame pops once', (await popping()) === 1, `${await popping()}`);
await key('t');
check('redraws do not replay it', (await popping()) === 0, `${await popping()}`);
const longest = await ev(`Math.max(0, ...[...document.querySelectorAll('.btn, .chip, .say, .card, .view')].flatMap((e) => { const s = getComputedStyle(e); return (s.transitionDuration + ',' + s.animationDuration).split(',').map(parseFloat); }))`);
check('effects are shorter than a 4x step (300 ms)', longest > 0 && longest < 0.3, String(longest));
await key('l');
check('a new step fades in again', (await popping()) === 1, `${await popping()}`);
// Going back redraws at once: no wash, no fade on the sentence or the cards, nothing new on the current chip.
await sleep(500);
await click('[data-action="prev"]');
const back = JSON.parse(await ev(`JSON.stringify({ fx: document.querySelectorAll('#frames .card.fx, #say.fx, #swap.fx').length, running: document.getElementById('view-simulate').getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation && a.effect.target !== document.getElementById('view-simulate')).map((a) => a.animationName).join() })`));
check('Prev plays no animation', back.fx === 0 && back.running === '', JSON.stringify(back));
await click('[data-action="next"]');
check('Next after Prev animates again', (await popping()) === 1, `${await popping()}`);
await click('[data-action="settings"]');
check('the dialog eases in', await ev(`getComputedStyle(document.querySelector('#settings')).animationName !== 'none'`));
// Switching views and settings pages slides the new one in.
const entrance = (id) => ev(`getComputedStyle(document.getElementById('${id}')).animationName`);
await click('[data-action="settings-tab"][data-v="sim"]');
check('a settings page fades in', (await entrance('tab-sim')) === 'fx-fade', await entrance('tab-sim'));
await click('[data-action="settings-tab"][data-v="look"]');
await click('[data-action="settings-close"]');
await view('table');
check('a view fades in', (await entrance('view-table')) === 'fx-fade', await entrance('view-table'));

// Names of the CSS animations running on the first match, '' when there are none.
const moving = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)})?.getAnimations() ?? []).map((a) => a.animationName).filter(Boolean).join()`);
const expectMove = async (name, sel, anim) => check(name, (await moving(sel)) === anim, `${sel} "${await moving(sel)}"`);
for (const style of ['exam', 'audit', 'matrix']) {
  await sleep(250);
  await click(`[data-action="trace"][data-v="${style}"]`);
  await expectMove(`the ${style} trace fades in`, '.trace > *', 'fx-fade');
}
await sleep(250);
await key('l');
await expectMove('stepping the table does not replay it', '.trace > *', '');
await view('simulate');
await fresh();
for (let i = 0; i < 4; i++) await key('l');
await expectMove('the current timeline step fades in', '.chip.now', 'fx-fade');
await expectMove('the step sentence fades in', '#explain > p', 'fx-fade');
await expectMove('the evicted page fades into swap', '#swap .swapped:last-child', 'fx-fade');
await key('t');
await expectMove('a redraw leaves the sentence still', '#explain > p', '');
await expectMove('a redraw leaves swap still', '#swap .swapped:last-child', '');
await key('t');
await click('[data-action="edit"]');
await expectMove('the editor fades in', '#editor', 'fx-fade');
// The note and the error fold open like the panel, so nothing below them jumps.
const folding = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)})?.getAnimations() ?? []).map((a) => a.transitionProperty).filter(Boolean).join()`);
await apply('0 1 9');
check('the note folds open', (await folding('#refsNote')).includes('height'), await folding('#refsNote'));
await apply('x');
check('the error folds open', (await folding('#refsError')).includes('height'), await folding('#refsError'));
await click('[data-action="edit"]');
await ev(`document.getElementById('dockRow').open = true`);
await sleep(400);
await expectMove('dock apps start still', '#dock .dock-app:last-child', '');
await click('[data-action="add-page"]');
await expectMove('a new page fades into the dock', '#dock .dock-app:last-child', 'fx-fade');
await expectMove('and into the editor', '#appsEditor .field:nth-of-type(11)', 'fx-fade');
await click('.live summary');
await expectMove('opened details fade in', '#liveAll', 'fx-fade');
await click('#predictBtn');
await expectMove('the question fades in', '#predictPrompt', 'fx-fade');
await expectMove('the guess buttons fade in', '#guessBtns', 'fx-fade');
await click('#predictBtn');
await view('analyze');
await click('[data-action="belady"]');
check('the anomaly scan folds open', (await folding('#belady')).includes('height'), await folding('#belady'));
await view('simulate');
// Closing the dialog fades it out before it leaves.
await click('[data-action="settings"]');
await sleep(250);
await click('[data-action="settings-close"]');
const shownNow = () => ev(`getComputedStyle(document.querySelector('#settings')).display`);
const closing = await shownNow();
await sleep(400);
check('the dialog fades out', closing !== 'none' && (await shownNow()) === 'none', `${closing} then ${await shownNow()}`);

// Panels also leave with motion: they stay drawn while they fade and fold away.
const effects = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)})?.getAnimations() ?? []).map((a) => a.transitionProperty ?? a.animationName).sort().join()`);
const display = (sel) => ev(`getComputedStyle(document.querySelector(${JSON.stringify(sel)})).display`);
// A fresh page has the editor closed; the key ends the opening animation.
await fresh();
await key('t');
await key('t');
await sleep(250);
for (const [name, sel, open, close] of [
  ['edit panel', '#editor', '[data-action="edit"]', '[data-action="edit"]'],
  ['guide', '#guide', '[data-action="guide-open"]', '[data-action="guide-close"]'],
]) {
  await click(open);
  await sleep(250);
  await click(close);
  const leaving = await effects(sel);
  const during = await display(sel);
  await sleep(400);
  check(`the ${name} closes with motion`, during !== 'none' && ['display', 'height', 'opacity'].every((e) => leaving.includes(e)) && (await display(sel)) === 'none', `${during} "${leaving}" ${await display(sel)}`);
  await click(open);
  const entering = await effects(sel);
  check(`the ${name} opens with motion`, entering.includes('height'), entering);
  await sleep(250);
  await click(close);
  await sleep(250);
}

// A fold moves a little each frame: no single frame may take most of the height.
const heights = (selector, act) =>
  ev(`new Promise((done) => { const out = []; const t0 = performance.now(); const sample = () => { out.push(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().height); performance.now() - t0 < 400 ? requestAnimationFrame(sample) : done(out); }; sample(); ${act}; })`);
const smooth = (name, h, grows) => {
  const full = Math.max(...h);
  const ends = grows ? h[0] < 1 && h.at(-1) >= full - 1 : h[0] >= full - 1 && h.at(-1) < 1;
  const step = Math.max(...h.slice(1).map((v, i) => Math.abs(v - h[i])));
  check(name, full > 0 && ends && step <= full * 0.45, `full ${full} step ${step} ${h.map(Math.round).join()}`);
};
const act = (action) => `document.querySelector('[data-action="${action}"]').click()`;
const applying = (refs) => `document.getElementById('refs').value = '${refs}'; ${act('apply')}`;
await fresh();
await key('t');
await key('t');
await sleep(250);
smooth('edit opens without a jump', await heights('#editor', act('edit')), true);
smooth('edit closes without a jump', await heights('#editor', act('edit')), false);
await heights('#editor', act('edit'));
smooth('Apply closes without a jump', await heights('#editor', act('apply')), false);
smooth('the guide opens without a jump', await heights('#guide', act('guide-open')), true);
smooth('the guide closes without a jump', await heights('#guide', act('guide-close')), false);
await click('[data-action="edit"]');
await sleep(250);
smooth('the note opens without a jump', await heights('#refsNote', applying('0 1 9')), true);
smooth('the note closes without a jump', await heights('#refsNote', `const s = document.getElementById('preset'); s.value = 'class'; s.dispatchEvent(new Event('change'))`), false);
await click('[data-action="edit"]');
await sleep(250);
smooth('the error opens without a jump', await heights('#refsError', applying('x')), true);
smooth('the error closes without a jump', await heights('#refsError', applying('1 2 3')), false);
// A second press while the panel is still moving settles on closed.
await ev(act('edit'));
await sleep(40);
await ev(act('edit'));
await sleep(400);
const settled = await ev(`const e = document.getElementById('editor'); [e.hidden, e.getBoundingClientRect().height]`);
check('a quick double press ends closed', settled[0] === true && settled[1] === 0, JSON.stringify(settled));
// Lanes: IN holds the next request, OUT the swapped pages; on a miss a chip travels out and in, on a hit nothing travels.
await motion('no-preference');
await fresh();
await apply('7 0 1 2 0 3');
for (let i = 0; i < 3; i++) await key('l');
await sleep(1800);
const ghosts = () => ev(`document.querySelectorAll('.lane-ghost').length`);
const arriving = () => ev(`document.querySelectorAll('#frames .card.arriving').length`);
check('trays frame the memory slots', await ev(`const l = document.getElementById('lane'); const a = document.getElementById('trayIn').getBoundingClientRect(), f = document.getElementById('frames').getBoundingClientRect(), o = document.getElementById('trayOut').getBoundingClientRect(); l.contains(document.getElementById('frames')) && a.right <= f.left + 1 && f.right <= o.left + 1`));
check('IN shows the next request', (await text('#trayInBody')).startsWith('2'), await text('#trayInBody'));
check('OUT is empty before a swap', (await text('#trayOutBody')).includes('empty'), await text('#trayOutBody'));
await ev(`window.__fl = new Map(); const tick = () => { document.querySelectorAll('.lane-ghost').forEach((g) => { const l = window.__fl.get(g) || []; window.__fl.set(g, l); const b = g.getBoundingClientRect(); l.push([performance.now(), b.width]); }); requestAnimationFrame(tick); }; tick();`);
await key('l');
await sleep(60);
check('a miss first marks the victim slot', (await ev(`document.querySelectorAll('#frames .card.leaving').length`)) === 1 && (await ghosts()) === 0);
await sleep(400);
check('a miss sends a chip across', (await ghosts()) >= 1 && (await arriving()) === 1, `${await ghosts()} ${await arriving()}`);
check('IN fades the next request in as the page leaves', await ev(`!!document.querySelector('#trayInBody .tray-item.arrive')`));
await sleep(1800);
check('the chip lands and nothing is left over', (await ghosts()) === 0 && (await arriving()) === 0, `${await ghosts()} ${await arriving()}`);
// By 85% of its flight the icon is already close to the mark's size, so it never hovers big over a card or the OUT tray.
const flights = JSON.parse(await ev(`(() => { const r = []; window.__fl.forEach((l) => { const t0 = l[0][0], t1 = l.at(-1)[0]; const at = l.reduce((m, x) => Math.abs((x[0] - t0) / (t1 - t0) - 0.85) < Math.abs((m[0] - t0) / (t1 - t0) - 0.85) ? x : m); r.push([at[1], l.at(-1)[1]]); }); return JSON.stringify(r); })()`));
check('both icons are near their final size by 85% of the flight', flights.length === 2 && flights.every(([w85, end]) => w85 <= end * 1.3), JSON.stringify(flights));
check('OUT now holds the victim', await ev(`!!document.querySelector('#trayOutBody .swapped-item[title="page 7"]')`), await text('#trayOutBody'));
await key('l');
await sleep(60);
check('a hit sends nothing', (await ghosts()) === 0 && (await arriving()) === 0, `${await ghosts()} ${await arriving()}`);
await key('h');
await key('h');
await key('l');
await key('l');
await sleep(60);
check('jumping back and forward again sends nothing stale', (await ghosts()) <= 1, `${await ghosts()}`);
await sleep(1000);
// A page that was swapped out and is asked for again flies back from OUT; IN sends no icon and OUT keeps its place empty.
await fresh();
await apply('1 2 3 4 1');
for (let i = 0; i < 4; i++) await key('l');
await sleep(1800);
const outPages = () => ev(`[...document.querySelectorAll('#trayOutBody .swapped-item')].map((e) => e.dataset.page + (e.classList.contains('gone') ? 'g' : '')).join()`);
check('OUT holds the swapped page before it returns', (await outPages()) === '1', await outPages());
await key('l');
await sleep(500);
const flyBack = JSON.parse(await ev(`(() => { const o = document.querySelector('#trayOutBody .swapped-item[data-page="1"]'); return JSON.stringify({ ghosts: document.querySelectorAll('.lane-ghost').length, gone: !!o?.classList.contains('gone'), out: document.getElementById('trayOutBody').children.length }); })()`));
check('the returning page lifts out of OUT and flies', flyBack.ghosts >= 1 && flyBack.gone, JSON.stringify(flyBack));
check('IN dims its copy while OUT hands the page over', await ev(`!!document.querySelector('#trayInBody .tray-item.served')`));
await sleep(1800);
const backOut = await outPages();
check('the returning page has left OUT and the victim took its place', !backOut.split(',').some((p) => p.startsWith('1')) && backOut.includes('2'), backOut);
check('nothing is left flying after the return', (await ghosts()) === 0 && (await arriving()) === 0, `${await ghosts()} ${await arriving()}`);
// At 4x the whole trip squeezes into the 300 ms step: the page still flies out while the next flies in.
await fresh();
await apply('7 0 1 2 0 3');
await ev(`window.__seen = 0; const tick = () => { window.__seen = Math.max(window.__seen, document.querySelectorAll('.lane-ghost').length); requestAnimationFrame(tick); }; tick(); const s = document.getElementById('speed'); s.value = '300'; s.dispatchEvent(new Event('change'))`);
await click('[data-action="play"]');
await sleep(1700);
await click('[data-action="play"]');
const fastSeen = await ev('window.__seen');
check('4x still flies the page out and the next one in', fastSeen >= 2, String(fastSeen));
await sleep(500);
check('4x leaves nothing flying or half drawn', (await ghosts()) === 0 && (await arriving()) === 0, `${await ghosts()} ${await arriving()}`);
// A hit page that the next miss evicts keeps its card until it lifts off; the replacement only shows once it arrives.
await fresh();
await apply('1 2 3 1 4');
for (let i = 0; i < 4; i++) await key('l');
await sleep(1800);
await key('l');
const shownWhile = [];
for (let i = 0; i < 4; i++) {
  shownWhile.push(await ev(`(() => { const c = document.querySelector('#frames .card.leaving'); return c ? c.querySelector('.card-id .num')?.textContent : 'none'; })()`));
  await sleep(25);
}
check('a marked victim card still shows the page being evicted', shownWhile.every((p) => p === '1'), shownWhile.join());
await sleep(2200);
const landedPage = await ev(`(() => { const c = [...document.querySelectorAll('#frames .card')].find((x) => x.querySelector('.card-id .num')?.textContent === '4'); return c ? c.className : 'none'; })()`);
check('the replacement shows once it has arrived', landedPage !== 'none' && !/leaving|arriving|lifted/.test(landedPage), landedPage);
// Ten slots stay on one tenRow (no scrolling) and OUT keeps every swapped page, with a count.
await fresh();
for (let i = 0; i < 7; i++) await click('[data-action="frames-inc"]');
await apply('1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16');
for (let i = 0; i < 16; i++) await key('l');
await sleep(1800);
const tenRow = JSON.parse(await ev(`JSON.stringify({many: document.getElementById('frames').classList.contains('many'), tops: [...document.querySelectorAll('#frames .card')].map((c) => Math.round(c.getBoundingClientRect().top)), out: document.querySelectorAll('#trayOutBody .swapped-item').length, label: getComputedStyle(document.querySelector('#trayOut .tray-label'), '::after').content, h: document.getElementById('lane').getBoundingClientRect().height})`));
check('ten slots sit on one row', !tenRow.many && tenRow.tops.length === 10 && new Set(tenRow.tops).size === 1 && tenRow.h < 200, JSON.stringify(tenRow));
check('slim cards carry no coloured strip along their top', await ev(`[...document.querySelectorAll('#frames .card')].every((c) => getComputedStyle(c, '::before').content === 'none')`));
check('OUT keeps every swapped page and counts them', tenRow.out === 6 && tenRow.label.includes('6'), JSON.stringify(tenRow));
// Adding a slot never switches the cards to another design: same arrangement, one row, nothing past the card edge.
const looks = [];
for (let n = 10; n >= 2; n--) {
  while ((await text('#framesVal')) !== String(n)) await click('[data-action="frames-dec"]');
  looks.push(
    await ev(`JSON.stringify((() => { const f = document.getElementById('frames'); const cs = [...f.querySelectorAll('.card')]; const c = cs[0]; const r = c.getBoundingClientRect(); const over = cs.some((x) => { const b = x.getBoundingClientRect(); return [...x.querySelectorAll('.slot-name, .tag, .mark-icon, .icon, .num, .card-app')].some((e) => e.getBoundingClientRect().right > b.right + 0.5 || e.getBoundingClientRect().left < b.left - 0.5); }); return { n: ${n}, many: f.classList.contains('many'), id: getComputedStyle(c.querySelector('.card-id')).flexDirection, head: getComputedStyle(c.querySelector('.card-head')).justifyContent, rows: new Set(cs.map((x) => Math.round(x.getBoundingClientRect().top))).size, over }; })())`),
  );
}
const looked = looks.map((l) => JSON.parse(l));
check('2 to 10 slots keep one card design, on one row, inside their cards', looked.every((l) => !l.many && l.id === 'row' && l.head === 'space-between' && l.rows === 1 && !l.over), looks.join(' '));
// Sizes never change with the slot count: the head, the page, and the name keep one size from 2 to 10 slots.
const sizes = [];
for (let n = 2; n <= 10; n++) {
  while ((await text('#framesVal')) !== String(n)) await click('[data-action="frames-inc"]');
  sizes.push(await ev(`JSON.stringify((() => { const c = document.querySelector('#frames .card'); const f = (s) => getComputedStyle(c.querySelector(s)).fontSize; return [f('.card-head'), f('.card-id'), f('.card-app')].join(' '); })())`));
}
check('card text keeps one size from 2 to 10 slots', new Set(sizes).size === 1, [...new Set(sizes)].join(' | '));
// A slot card is as wide as a tray and keeps that width while the row has room, so adding a slot only adds a card.
await fresh();
await apply('1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16');
const cardWidths = [];
const rowHeightSet = new Set();
for (let n = 2; n <= 10; n++) {
  for (let cur = Number(await text('#framesVal')); cur !== n; cur = Number(await text('#framesVal'))) await click(`[data-action="frames-${cur < n ? 'inc' : 'dec'}"]`);
  const g = JSON.parse(await ev(`JSON.stringify((() => { const c = document.querySelector('#frames .card'); return { card: Math.round(c.getBoundingClientRect().width), tray: Math.round(document.getElementById('trayIn').getBoundingClientRect().width), row: Math.round(document.getElementById('lane').getBoundingClientRect().height) }; })())`));
  cardWidths.push(g);
  rowHeightSet.add(g.row);
}
check('slot cards keep the tray width while the row has room, then shrink together', cardWidths.slice(0, 3).every((g) => g.card === g.tray) && cardWidths.every((g) => g.card <= g.tray) && cardWidths[8].card < cardWidths[0].card, JSON.stringify(cardWidths));
check('the card row keeps one height from 2 to 10 slots', rowHeightSet.size === 1, [...rowHeightSet].join(' '));
// IN's icon sits level with a slot's icon, and is the same size.
await fresh();
await apply('7 0 1 2 0 3');
await key('l');
await sleep(1700);
const levelIn = JSON.parse(await ev(`JSON.stringify((() => { const a = document.querySelector('#trayIn .mark').getBoundingClientRect(); const b = document.querySelector('#frames .card:not(.empty) .mark').getBoundingClientRect(); return { dy: Math.round(a.top - b.top), dw: Math.round(a.width - b.width), dh: Math.round(a.height - b.height) }; })())`));
check('IN icon is level with and as big as a slot icon', Math.abs(levelIn.dy) <= 1 && levelIn.dw === 0 && levelIn.dh === 0, JSON.stringify(levelIn));
// On a wide screen the window is zoomed; the icon must still land on the mark of the slot, and OUT's mark, not beside them.
await screen(1920, 900);
await fresh();
await apply('7 0 1 2 0 3');
await ev(`const R = (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }; const tick = () => { document.querySelectorAll('.lane-ghost').forEach((g) => { window.__last = R(g); }); requestAnimationFrame(tick); }; tick();`);
for (const n of [3, 1]) {
  for (let i = 0; i < n; i++) await key('l');
  await sleep(1800);
}
const landed = JSON.parse(await ev(`const R = (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }; JSON.stringify({ghost: window.__last, hand: [...document.querySelectorAll('#frames .card')].map((c) => c.querySelector('.hand')).map((e) => (e ? R(e) : null))})`));
const slotsHand = landed.hand.filter(Boolean);
check('wide screen: the icon lands on its slot mark', slotsHand.some((h) => Math.abs(h[0] - landed.ghost[0]) < 3 && Math.abs(h[1] - landed.ghost[1]) < 3), JSON.stringify(landed));
await screen(1280, 900);
await motion('reduce');
await fresh();
await apply('7 0 1 2 0 3');
for (let i = 0; i < 4; i++) await key('l');
await sleep(60);
check('reduced motion: no chip travels', (await ghosts()) === 0 && (await arriving()) === 0, `${await ghosts()} ${await arriving()}`);
await motion('no-preference');
await motion('reduce');
const still = await heights('#editor', act('edit'));
check('reduced motion opens the editor at once', still[1] > 0 && still[1] === still.at(-1), still.map(Math.round).join());
await click('[data-action="edit"]');
await motion('no-preference');
// The full-list error scrolls into view on a phone even though it grows from nothing.
await phone(390, 664);
await fresh();
await key('t');
await ev(`document.getElementById('refs').value = Array(64).fill(1).join(); document.querySelector('[data-action="apply"]').click()`);
await sleep(300);
await ev(`document.querySelector('#dock .dock-app').scrollIntoView({ block: 'center' })`);
await click('#dock .dock-app');
await sleep(900);
check('the full error is on screen after it unfolds', await ev(`const r = document.getElementById('refsError').getBoundingClientRect(); r.height > 0 && r.top >= 0 && r.bottom <= document.querySelector('.tabbar').getBoundingClientRect().top + 1`), await ev(`const e = document.getElementById('refsError'); const r = e.getBoundingClientRect(); [e.hidden, r.top, r.height, innerHeight, scrollY, e.textContent].join()`));

// The anomaly scan and every collapsible section open and close the same way.
const eased = (name, h) => {
  const change = Math.abs(h.at(-1) - h[0]);
  const step = Math.max(...h.slice(1).map((v, i) => Math.abs(v - h[i])));
  check(name, change > 0 && step <= change * 0.45, `change ${change} step ${step} ${h.map(Math.round).join()}`);
};
await screen(1280, 1100);
await fresh();
await key('t');
const clickIn = (sel) => `document.querySelector('${sel}').click()`;
// The drawers are one grid, so its height is what the opening content grows.
eased('the live comparison opens without a jump', await heights('.drawers', clickIn('.live summary')));
eased('the live comparison closes without a jump', await heights('.drawers', clickIn('.live summary')));
await view('analyze');
await sleep(250);
smooth('the scan opens without a jump', await heights('#belady', act('belady')), true);
smooth('the scan closes without a jump', await heights('#belady', act('belady')), false);
const tlb = '#view-analyze details';
eased('TLB EAT opens without a jump', await heights(tlb, clickIn(`${tlb} summary`)));
eased('TLB EAT closes without a jump', await heights(tlb, clickIn(`${tlb} summary`)));
await click('[data-action="settings"]');
await sleep(300);
const tune = '#tab-look details';
eased('fine-tune opens without a jump', await heights(tune, clickIn(`${tune} summary`)));
eased('fine-tune closes without a jump', await heights(tune, clickIn(`${tune} summary`)));
await click('[data-action="settings-close"]');
await view('simulate');

// Replay starts from the top, even when the app itself is scrolled.
await screen(1280, 700);
await fresh();
await view('analyze');
const appTop = () => ev(`document.querySelector('.app').scrollTop`);
await ev(`document.querySelector('.app').scrollTop = 500`);
const appScrolled = await appTop();
await click('[data-action="settings"]');
await click('[data-action="intro-replay"]');
check('Replay scrolls the app to the top', appScrolled > 0 && (await appTop()) === 0, `${appScrolled} ${await appTop()}`);
await view('simulate');

// Palette and theme changes blend everywhere the eye is, not only on the window.
await click('[data-action="settings"]');
const snapping = await ev(`['body', '.prefs-dialog', '.dlg-head', '.dlg-menu', '.wallpaper rect'].filter((s) => !(parseFloat(getComputedStyle(document.querySelector(s)).transitionDuration) > 0)).join()`);
check('colour changes blend everywhere', snapping === '', snapping);

// Typed as a visitor types it: the limit counts characters, and a full field keeps the caret in place.
const field = () => ev(`const i = document.getElementById('titleInput'); [Array.from(i.value).length, i.value.slice(0, 2), i.selectionStart]`);
await ev(`const i = document.getElementById('titleInput'); i.value = ''; i.focus()`);
await send('Input.insertText', { text: '\u{1F600}'.repeat(50) });
check('opening text takes 40 emoji', (await field())[0] === 40 && (await ev(`Array.from(document.getElementById('titleText').textContent).length`)) === 40, JSON.stringify(await field()));
await ev(`document.getElementById('titleInput').setSelectionRange(0, 0)`);
await send('Input.insertText', { text: 'X' });
const atLimit = await field();
check('typing into a full field keeps the caret', atLimit[0] === 40 && atLimit[1].startsWith('X') && atLimit[2] === 1, JSON.stringify(atLimit));

// A screen reader is not told the picture credit again on every keystroke.
const repeats = await ev(`const seen = new MutationObserver(() => {}); seen.observe(document.getElementById('wallCredit'), { childList: true, characterData: true, subtree: true }); const i = document.getElementById('titleInput'); i.value = 'abc'; i.dispatchEvent(new Event('input')); const n = seen.takeRecords().length; seen.disconnect(); n`);
check('the picture credit is not re-announced', repeats === 0, `${repeats}`);

// Browser shortcuts such as Alt+Left stay the browser's.
const passed = await ev(`const t = document.getElementById('tabbtn-look'); t.focus(); ['altKey', 'ctrlKey', 'metaKey'].every((m) => t.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', [m]: true, bubbles: true, cancelable: true }))) && !document.getElementById('tab-look').hidden`);
check('modified arrows leave the menu alone', passed);
await click('[data-action="settings-close"]');
await send('Emulation.clearDeviceMetricsOverride');
// The Lab: a full run in its worker, the three displays, Stop and loading an example.
const until = async (expr, ms = 60000) => {
  for (let t = 0; t < ms; t += 100) {
    if (await ev(expr)) return true;
    await sleep(100);
  }
  return false;
};
const cells = () => ev(`[...document.querySelectorAll('#labResult tbody tr')].map(r => [...r.querySelectorAll('td')].map(c => c.textContent + (c.classList.contains('best') ? '*' : '')).join(' '))`);
const counted = `parseInt(document.getElementById('labCount').textContent.replace(/\\D*(\\d[\\d,]*).*/, '$1').replace(/,/g, '')) > 0`;
await fresh();
await view('lab');
check('lab tab shows its view', await ev(`!document.getElementById('view-lab').hidden && document.querySelector('[data-action="view"][data-v="lab"]').getAttribute('aria-pressed') === 'true'`));
check('lab says what Run will do', (await text('#labResult')).includes('Press Run') && (await text('#labRun')) === 'Run', await text('#labResult'));
// The explanation card: one real list played by all five algorithms, once its drawer is open.
const demoReq = () => ev(`[...document.querySelectorAll('#labDemo [data-row="req"] i')].map((c) => c.textContent).join(' ')`);
const demoRow = (i) => ev(`[...document.querySelectorAll('#labDemo [data-row="${i}"] i')].map((c) => c.textContent).join('')`);
const demoDone = async () => {
  for (let i = 0; i < 40; i++) {
    if (await ev(`!!document.querySelector('#labDemo .lt-n.best')`)) return true;
    await sleep(150);
  }
  return false;
};
check('lab card asks what a page fault is', (await text('.lab-how > h3')) === 'What is a page fault?', await text('.lab-how > h3'));
check('the worked list waits for its drawer', (await demoReq()) === '');
await ev(`document.getElementById('labHow').open = true`);
check('the worked list finishes with a best row', await demoDone());
const listA = await demoReq();
check('lab card lists 32 requests', listA.split(' ').length === 32, listA);
const labRows = [];
for (let i = 0; i < 5; i++) labRows.push(await demoRow(i));
check('every algorithm answers every request', labRows.every((r) => /^[HM]{32}$/.test(r)), labRows.join(' '));
const missed = labRows.map((r) => [...r].filter((c) => c === 'M').length);
check('each row shows its fault total', JSON.stringify(await ev(`[...document.querySelectorAll('#labDemo .lt-n')].slice(1).map((n) => parseInt(n.textContent))`)) === JSON.stringify(missed), missed.join(' '));
check('OPT never faults more than the others', missed.slice(0, 4).every((n) => missed[4] <= n), missed.join(' '));
check('lab card names the FIFO rule', (await text('#labDemoCaption')).includes('oldest page loaded'), await text('#labDemoCaption'));
check('lab card says what Rust does', (await text('.lab-how')).includes('Rust') && (await text('.lab-how')).includes('320 billion'), await text('.lab-how'));
await click('[data-action="lab-list"]');
check('Next list plays another list', (await demoDone()) && (await demoReq()) !== listA && /List [23] of/.test(await text('#labDemoCaption')), await text('#labDemoCaption'));
await openDialog();
await choose('defaultSel', 'lru');
await escape();
check('a new main algorithm changes the lab card', (await demoDone()) && (await text('#labDemoCaption')).includes('longest ago'), await text('#labDemoCaption'));
await openDialog();
await choose('defaultSel', 'fifo');
await escape();
await ev(`document.getElementById('labHow').open = false`);
check('lab headline waits for a run', await ev(`document.getElementById('labHeadline').hidden`));
check('the race chart waits for a run', await ev(`document.getElementById('labRace').hidden`));
// Counts the entrances of the results: the first ones rise, later progress does not.
await ev(`window.__rose = 0; document.getElementById('labResult').addEventListener('animationstart', () => window.__rose++)`);
// A million lists take a few seconds, long enough to stop in the middle.
check('size picker marks 100k and notes the time', (await ev(`document.querySelector('[data-action="lab-size"].on')?.dataset.v`)) === '100000' && /^100,000 lists of each of 4 types is 320M page requests: about \d+ s on \d+ workers?\.$/.test(await text('#labSizeNote')), await text('#labSizeNote'));
await press('[data-action="lab-size"][data-v="1000000"]');
check('picking a size marks it and updates the note', (await ev(`document.querySelector('[data-action="lab-size"].on')?.dataset.v`)) === '1000000' && (await text('#labSizeNote')).startsWith('1,000,000 lists of each of 4 types is 3.2B page requests'), await text('#labSizeNote'));
await press('#labRun');
check('lab run turns into stop', (await text('#labRun')) === 'Stop');
check('the size is locked while running', await ev(`[...document.querySelectorAll('[data-action="lab-size"]')].every((b) => b.disabled)`));
await until(counted);
await sleep(300);
check('first results rise once, later progress is still', (await ev('window.__rose')) === 1, String(await ev('window.__rose')));
await press('#labRun');
const stopped = await text('#labCount');
await sleep(500);
check('stop keeps partial results', stopped.startsWith('stopped at') && (await text('#labCount')) === stopped && (await cells()).length === 5, stopped);
check('the bar counts to the size of the run', (await ev(`document.getElementById('labBar').getAttribute('aria-valuemax')`)) === '1000000');
check('the size is free again after stop', await ev(`[...document.querySelectorAll('[data-action="lab-size"]')].every((b) => !b.disabled)`));
await press('[data-action="lab-size"][data-v="100000"]');
await press('#labRun');
await view('simulate');
await sleep(500);
await view('lab');
check('lab run finishes after a view switch', await until(`document.getElementById('labCount').textContent.startsWith('100,000 of 100,000')`), await text('#labCount'));
check('finished run reports its time', /· \d+ s$/.test(await text('#labCount')), await text('#labCount'));
// Run, Stop, Run in one tick restarts cleanly: nothing from the first run is added. Frame gaps are timed on the way.
await ev(`window.__gap = 0; let last = performance.now(); const tick = (t) => { window.__gap = Math.max(window.__gap, t - last); last = t; window.__ticking = requestAnimationFrame(tick); }; window.__ticking = requestAnimationFrame(tick); const b = document.getElementById('labRun'); b.click(); b.click(); b.click();`);
check('run, stop, run in one tick runs once', (await text('#labRun')) === 'Stop');
check('the restarted run finishes at exactly the target', await until(`document.getElementById('labCount').textContent.startsWith('100,000 of 100,000')`), await text('#labCount'));
const worstGap = await ev(`cancelAnimationFrame(window.__ticking); Math.round(window.__gap)`);
console.log(`lab run: worst main-thread frame gap ${worstGap} ms`);
check('the page keeps drawing during a lab run', worstGap < 150, `${worstGap} ms`);
let rows = await cells();
check('reused pages: same numbers every visit, best filled', rows[1] === '12.54 11.74* 12.10 13.63 8.94', rows.join(' | '));
check('table fits without scrolling', await ev(`const t = document.querySelector('#labResult table'); t.scrollWidth <= t.parentElement.clientWidth`));
await press('[data-action="lab-kind"][data-v="equal"]');
rows = await cells();
check('equally likely pages: the four policies tie', rows[1] === '20.83* 20.83* 20.83* 20.83* 15.13', rows.join(' | '));
await press('[data-action="lab-kind"][data-v="hot"]');
rows = await cells();
check('hot pages + scans: LFU keeps the busy pages and wins', rows[1] === '23.14 22.41 19.56* 23.88 16.87', rows.join(' | '));
await press('[data-action="lab-kind"][data-v="loop"]');
rows = await cells();
check('looping scan: FIFO and LRU fault on nearly every request, LFU wins at 3 slots, MFU at 6', rows[1] === '24.25 24.25 20.92* 24.13 18.34' && rows[4] === '24.25 24.25 18.42 14.48* 10.69', rows.join(' | '));
await press('[data-action="lab-kind"][data-v="reused"]');
// The board: a row per list type, the leaders marked, and a sentence on the pattern.
const boardRows = () => ev(`[...document.querySelectorAll('#labBoard tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim() + (c.classList.contains('best') ? '*' : '')).join(' ')).join(' | ')`);
check('the board shows who wins each list type at this slot count', (await boardRows()) === 'Reused pages 12.54 11.74* 12.10 13.63 LRU | Equally likely 20.83 20.83 20.83 20.83 tie | Hot pages + one-off scans 23.14 22.41 19.56* 23.88 LFU | Looping scan 24.25 24.25 20.92* 24.13 LFU', await boardRows());
const boardSaid = await text('#labBoard .lab-say-line');
check('the board says in words that no policy wins everywhere and FIFO never wins', boardSaid.startsWith('No policy wins everywhere. LRU leads on reused pages; LFU leads on hot pages + one-off scans and looping scan. Equally likely is a tie.') && boardSaid.includes('FIFO never wins on faults here'), boardSaid);
check('the board leaves OPT out and sits below the race', !(await text('#labBoard thead')).includes('OPT') && (await ev(`document.getElementById('labRace').compareDocumentPosition(document.getElementById('labBoard')) & Node.DOCUMENT_POSITION_FOLLOWING`)) > 0);
await press('#labBoard [data-action="lab-kind"][data-v="loop"]');
check('a board row name picks that list type', (await ev(`document.querySelector('[data-action="lab-kind"].on')?.dataset.v`)) === 'loop' && (await text('#labNote')).startsWith('Looping scan'), await text('#labNote'));
await press('[data-action="lab-kind"][data-v="reused"]');
check('lab headline is the main algorithm at this slot count', !(await ev(`document.getElementById('labHeadline').hidden`)) && (await text('#labHeadline')).startsWith('FIFO (main)') && (await text('#labHeadline')).includes('12.54') && (await text('#labHeadline')).includes('3 memory slots'), await text('#labHeadline'));
const headText = await text('#labHeadline');
check('lab headline lists the others and OPT', ['LRU 11.74', 'LFU 12.10', 'MFU 13.63', 'OPT 8.94'].every((w) => headText.includes(w)), headText);
// The race: one line per algorithm, rough at first and steady at the end; OPT ends lowest on screen's value axis (largest y).
const race = await ev(`const r = document.getElementById('labRace'); const lines = [...r.querySelectorAll('polyline')].map((l) => l.getAttribute('points').split(' ').map((p) => p.split(',').map(Number))); ({ shown: !r.hidden, n: lines.length, pts: lines.map((l) => l.length), lastX: lines.map((l) => l.at(-1)[0]), lastY: lines.map((l) => l.at(-1)[1]), role: r.querySelector('svg')?.getAttribute('role'), legend: r.querySelectorAll('.lab-legend span').length })`);
check('the race chart shows five lines with a legend', race.shown && race.n === 5 && race.legend === 5 && race.role === 'img', JSON.stringify(race));
check('each line has many points and they end together', race.pts.every((n) => n >= 5) && new Set(race.lastX.map(Math.round)).size === 1, JSON.stringify(race));
check('OPT ends lowest, below every real algorithm', race.lastY.slice(0, 4).every((y) => y < race.lastY[4]), JSON.stringify(race.lastY));
// Beside the race: six tiles and the plain-words read-out, filling the panel down to the chart's foot.
const sidePanel = await ev(`(() => { const r = document.getElementById('labRace'); const side = r.querySelector('.lab-side'); const plot = r.querySelector('.lab-plot'); const b = (e) => e.getBoundingClientRect(); return { tiles: [...r.querySelectorAll('.lab-tile')].map((t) => t.querySelector('span').textContent + '=' + t.querySelector('b').textContent), say: r.querySelector('.lab-say')?.textContent ?? '', beside: b(side).left >= b(plot).right - 1, level: Math.abs(b(side).bottom - b(plot).bottom) <= 2, filled: b(r.querySelector('.lab-say')).bottom >= b(side).bottom - 2 }; })()`);
check('the side panel has six tiles: best, main, gap, order, speed, workers', sidePanel.tiles.length === 6 && sidePanel.tiles[0] === 'best so far=LRU 11.74' && sidePanel.tiles[1] === 'your main (FIFO)=12.54' && sidePanel.tiles[2] === 'gap to OPT=+40%' && sidePanel.tiles[3] === 'order=final' && /^speed=[\d.]+[kM] lists\/s$/.test(sidePanel.tiles[4]) && /^Rust workers=\d+$/.test(sidePanel.tiles[5]), JSON.stringify(sidePanel.tiles));
check('the read-out says who leads, how much it matters and why', sidePanel.say.includes('Who leads: LRU leads with 11.74') && sidePanel.say.includes('How much it matters: About 6.4% fewer faults than FIFO (your main)') && sidePanel.say.includes('Why: LRU keeps') && sidePanel.say.includes('Final after 100,000 lists.'), sidePanel.say);
check('the side panel sits beside the chart and ends level with it', sidePanel.beside && sidePanel.level && sidePanel.filled, JSON.stringify(sidePanel));
check('the race chart stays inside its panel', await ev(`const s = document.querySelector('#labRace svg'); s.getBoundingClientRect().right <= s.parentElement.getBoundingClientRect().right + 1`));
const heads = () => ev(`[...document.querySelectorAll('#labResult thead th')].map((t) => t.textContent + (t.classList.contains('main') ? '#' : '')).join()`);
check('first lab column is the main algorithm, marked', (await heads()) === 'slots,FIFO#,LRU,LFU,MFU,OPT', await heads());
await openDialog();
await choose('defaultSel', 'lru');
await escape();
rows = await cells();
check('a new main algorithm leads the lab table and headline', rows[1] === '11.74* 12.54 12.10 13.63 8.94' && (await text('#labHeadline')).startsWith('LRU (main)') && (await text('#labHeadline')).includes('11.74'), `${rows[1]} | ${await text('#labHeadline')}`);
await openDialog();
await choose('defaultSel', 'fifo');
await escape();
check('belady share', (await text('#labShare')).includes('0.13%'), await text('#labShare'));
// Inside the Lab, a new choice rises into place like the Table's styles; a redraw stays still.
const rising = async () => (await Promise.all(['#labResult', '#labNote', '#labShare'].map((id) => ev(`document.querySelector('${id}').getAnimations().map((a) => a.animationName).join()`)))).join('|');
await sleep(250);
await press('[data-action="lab-show"][data-v="bars"]');
check('switching the display fades', (await rising()) === 'fx-fade||', await rising());
await sleep(250);
await press('[data-action="lab-kind"][data-v="equal"]');
check('switching the lists fades', (await rising()) === 'fx-fade|fx-fade|fx-fade', await rising());
await sleep(250);
await key('t');
check('a redraw leaves the Lab still', (await rising()) === '||', await rising());
await key('t');
await view('simulate');
await view('lab');
check('coming back slides the view only', (await rising()) === '||', await rising());
await press('[data-action="lab-kind"][data-v="reused"]');
await press('[data-action="lab-show"][data-v="table"]');
// About the app says what the Lab does and where its lists come from.
const about = await ev(`const h = [...document.querySelectorAll('#tab-app h3')].find((e) => e.textContent === 'The Lab'); let t = ''; for (let e = h?.nextElementSibling; e && e.tagName !== 'H3'; e = e.nextElementSibling) t += e.textContent; t`);
check('About the app explains the Lab', ['100,000', 'seed', '80%', '8%', 'not real program data'].every((w) => about.includes(w)), about);
for (let pass = 0; pass < 2; pass++) {
  const theme = await ev('document.documentElement.dataset.theme');
  for (const show of ['table', 'bars', 'lines']) {
    await press(`[data-action="lab-show"][data-v="${show}"]`);
    const found = (await borders()).concat(await gradients());
    check(`${theme} lab ${show}: no borders or gradients`, found.length === 0, found.join(' '));
    await shot(`lab-${theme}-${show}`);
  }
  await key('t');
}
await press('[data-action="lab-show"][data-v="bars"]');
const widths = await ev(`[...document.querySelectorAll('#labResult .lab-fill')].map(f => f.getBoundingClientRect().width)`);
check('bars are drawn from zero', widths.length === 5 && Math.abs(widths[4] / widths[3] - 8.94 / 13.63) < 0.02, widths.join(' '));
await click('[data-action="frames-inc"]');
check('bars follow the frame count', (await text('#labResult h3')).includes('4 memory slots'), await text('#labResult h3'));
await press('[data-action="lab-show"][data-v="lines"]');
// Chart text scales with the drawing, so measure it as painted.
const labelPx = () => ev(`const s = document.querySelector('#labResult .lab-chart'); parseFloat(getComputedStyle(s.querySelector('text')).fontSize) * s.getBoundingClientRect().width / s.viewBox.baseVal.width`);
let label = await labelPx();
check('chart labels match the page text', label >= 10 && label <= 13.5, `${label}px`);
check('one line per policy, OPT dashed', await ev(`const l = [...document.querySelectorAll('#labResult .lab-chart polyline')]; l.length === 5 && l.every(p => p.points.length === 5) && l.filter(p => getComputedStyle(p).strokeDasharray !== 'none').length === 1`));
await phone(400, 850);
for (const show of ['table', 'bars', 'lines']) {
  await press(`[data-action="lab-show"][data-v="${show}"]`);
  await sleep(200);
  check(`phone lab ${show}: no page overflow`, await noOverflow());
  if (show === 'lines') {
    label = await labelPx();
    check('phone: chart labels stay readable', label >= 10 && label <= 13.5, `${label}px`);
  }
  await shot(`lab-phone-${show}`);
}
await press('[data-action="lab-show"][data-v="table"]');
check('phone: table fits', await ev(`const t = document.querySelector('#labResult table'); t.scrollWidth <= t.parentElement.clientWidth && t.getBoundingClientRect().right <= innerWidth`));
check('phone: four tabs and settings fit', await ev(`[...document.querySelectorAll('#status [data-action="view"], #status [data-action="settings"]')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })`));
// The smallest phone: the explanation card and the headline fit with no sideways scroll.
await phone(320, 640);
await ev(`document.querySelector('.lab-how').open = true`);
await sleep(200);
check('320px: lab card, headline and results fit', (await noOverflow()) && (await ev(`const t = document.querySelector('#labDemo .lab-trace'); !t || (t.scrollWidth <= t.parentElement.clientWidth && t.getBoundingClientRect().right <= innerWidth)`)), String(await ev(`document.documentElement.scrollWidth`)));
await shot('lab-phone-320');
await send('Emulation.clearDeviceMetricsOverride');
// Loading the example works with fewer app pages than it uses.
await click('[data-action="remove-page"]');
await click('[data-action="remove-page"]');
const example = await text('#labExample .lab-list');
await press('[data-action="lab-load"]');
check('example opens in Analyze', await ev(`!document.getElementById('view-analyze').hidden`));
check('example list, frames and FIFO are set', (await ev(`document.getElementById('refs').value`)) === example.split(' ').join(', ') && (await text('#framesVal')) === '4' && (await text('#tabs .tab.active')).includes('FIFO'), example);
check('scanner shows the anomaly', (await text('#belady')).includes('4→5 (12→14)'), (await text('#belady')).slice(0, 120));
check('no made-up app names', !(await ev(`document.body.textContent.includes('undefined')`)));
// On a phone the loaded scanner unfolds from nothing and must end up clear of the tab bar.
await view('lab');
await phone(390, 664);
await press('[data-action="lab-load"]');
await sleep(900);
check('phone: the loaded scanner is on screen', await ev(`const r = document.getElementById('belady').getBoundingClientRect(); r.height > 0 && r.top >= 0 && r.bottom <= document.querySelector('.tabbar').getBoundingClientRect().top + 1`), await ev(`const r = document.getElementById('belady').getBoundingClientRect(); [r.top, r.bottom, document.querySelector('.tabbar').getBoundingClientRect().top].join()`));
await send('Emulation.clearDeviceMetricsOverride');
// A worker that cannot start leaves the rest of the app working.
await fresh();
await ev(`window.Worker = class { constructor() { throw new Error('blocked'); } }`);
await view('lab');
await press('#labRun');
check('blocked worker is reported', await until(`document.getElementById('labResult').textContent.includes('could not start')`, 5000), await text('#labResult'));
// A worker that starts and then fails gives a message and a Run button again, not a stuck Stop.
await fresh();
await ev(`window.Worker = class { constructor() { setTimeout(() => this.onerror?.({}), 50); } terminate() {} }`);
await view('lab');
await press('#labRun');
check('a worker that fails later is reported', await until(`document.getElementById('labResult').textContent.includes('could not start')`, 5000), await text('#labResult'));
check('Run comes back after a worker failure', (await text('#labRun')) === 'Run', await text('#labRun'));
await view('simulate');
await click('[data-action="next"]');
check('other views keep working', (await text('#stepLbl')).startsWith('step 1'));
await fresh();
await send('Network.setBlockedURLs', { urls: ['*.wasm'] });
await open(URL_);
check('an engine error stays readable', await ev(`const f = document.querySelector('.fatal'); !!f && f.offsetParent !== null && getComputedStyle(f).opacity === '1'`));
await send('Network.setBlockedURLs', { urls: ['*.js'] });
await send('Page.navigate', { url: URL_ });
await sleep(500);
check('window waits for the script', (await winStyle('opacity')) === '0', await winStyle('opacity'));
await sleep(3100);
check('window appears even without scripts', (await winStyle('opacity')) === '1', await winStyle('opacity'));
await send('Network.setBlockedURLs', { urls: [] });
await motion('reduce');
await open(URL_);

// Saved workloads: references, frames and apps kept together under a name.
{
  await fresh();
  const menu = () => ev(`document.getElementById('preset').value`);
  const myOptions = () => ev(`[...document.querySelectorAll('#preset optgroup[label="my workloads"] option')].map((o) => o.textContent).join('|')`);
  const typeName = (name) =>
    ev(`const n = document.getElementById('workName'); if (n) { n.value = ${JSON.stringify(name)}; n.dispatchEvent(new Event('input', { bubbles: true })); }`);
  const nameValue = () => ev(`document.getElementById('workName')?.value ?? 'missing'`);
  const typeRefs = (refs) => ev(`document.getElementById('refs').value = ${JSON.stringify(refs)}`);
  const refsNow = () => ev(`document.getElementById('refs').value`);
  const act = (a) => ev(`document.querySelector('[data-action="${a}"]')?.click()`);
  const closed = () => ev(`document.getElementById('editor').hidden`);
  const openPanel = async () => {
    if (await closed()) await act('edit');
  };
  const appCount = () => ev(`document.querySelectorAll('#appsEditor select').length`);
  const pickApp = (page, app) =>
    ev(`const s = document.getElementById('app-${page}'); s.value = '${app}'; s.dispatchEvent(new Event('change', { bubbles: true }))`);
  const deleteButton = () =>
    ev(`const b = document.querySelector('[data-action="delete-workload"]'); b ? b.textContent.trim() + ',' + b.getAttribute('aria-disabled') : 'missing'`);
  const savedCount = () => ev(`JSON.parse(localStorage.getItem('hyprpage.workloads') ?? '[]').length`);

  check('a fresh page has no saved group', (await ev(`[...document.querySelectorAll('#preset optgroup')].map((g) => g.label).join()`)) === 'presets');
  await openPanel();
  await typeRefs('0 1 9');
  await act('frames-inc');
  await typeName('OS homework');
  await act('save-workload');
  check('save closes the panel and selects the entry', (await closed()) && (await menu()) === 'saved:OS homework' && (await myOptions()) === 'OS homework', `${await menu()} ${await myOptions()}`);
  check('focus returns to edit after saving', (await ev('document.activeElement.dataset.action')) === 'edit');
  await reload();
  check('a reload starts on a preset', (await menu()) === 'class', await menu());
  await preset('saved:OS homework');
  check(
    'a saved workload comes back whole',
    (await refsNow()) === '0, 1, 9' && (await text('#framesVal')) === '4' && (await appCount()) === 10 && (await nameValue()) === 'OS homework',
    `${await refsNow()} ${await text('#framesVal')} ${await appCount()} ${await nameValue()}`,
  );
  await preset('class');
  check('a preset brings back the chosen apps', (await refsNow()).startsWith('7, 0, 1') && (await appCount()) === 8 && (await nameValue()) === '', `${await appCount()} ${await nameValue()}`);
  await act('frames-inc');
  check('other frames make a preset Custom', (await menu()) === 'custom', await menu());
  await act('frames-dec');
  check('changing back shows the preset again', (await menu()) === 'class', await menu());

  await preset('saved:OS homework');
  await openPanel();
  await pickApp(0, 5);
  check('another app makes a saved workload Custom and keeps the name', (await menu()) === 'custom' && (await nameValue()) === 'OS homework', `${await menu()} ${await nameValue()}`);
  await act('save-workload');
  check('saving the same name updates the entry', (await menu()) === 'saved:OS homework' && (await savedCount()) === 1, `${await menu()} ${await savedCount()}`);
  await preset('class');
  check('apps changed on a saved workload stay with it', (await ev(`document.getElementById('app-0').value`)) === '0', await ev(`document.getElementById('app-0').value`));

  await openPanel();
  await typeName('   ');
  await act('save-workload');
  check('a blank name is refused', !(await closed()) && (await textOr('#refsError')) === 'give the workload a name' && (await savedCount()) === 1, await textOr('#refsError'));
  await typeName('broken');
  check('typing clears the name error', await hidden('#refsError'), await textOr('#refsError'));
  await typeRefs('x');
  await act('save-workload');
  check('bad references save nothing', !(await closed()) && (await textOr('#refsError')).startsWith('refs:') && (await savedCount()) === 1, await textOr('#refsError'));
  await preset('class');

  await typeName('nobody');
  check('delete is off for an unknown name', (await deleteButton()) === 'delete,true', await deleteButton());
  await preset('saved:OS homework');
  await act('delete-workload');
  check('the first press asks again', (await deleteButton()) === 'confirm delete,false' && (await savedCount()) === 1, await deleteButton());
  await act('edit');
  await act('edit');
  check('closing the panel forgets the confirmation', (await deleteButton()) === 'delete,false', await deleteButton());
  await act('delete-workload');
  await act('delete-workload');
  check(
    'the second press deletes and keeps the screen',
    (await savedCount()) === 0 && (await myOptions()) === '' && (await refsNow()) === '0, 1, 9' && (await menu()) === 'custom',
    `${await savedCount()} ${await refsNow()} ${await menu()}`,
  );

  await typeName('by enter');
  await ev(`document.getElementById('workName')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
  check('Enter in the name field saves', (await closed()) && (await menu()) === 'saved:by enter', await menu());
  await ev(`document.querySelector('[data-action="prefs-reset"]').click()`);
  check('reset preferences keeps saved workloads', (await savedCount()) === 1 && (await myOptions()) === 'by enter', await myOptions());

  const hostile = '"<img src=x onerror=top.__x=1>';
  await openPanel();
  await typeName(hostile);
  await act('save-workload');
  await sleep(200);
  check('a name with markup stays text', (await myOptions()) === `by enter|${hostile}` && (await ev(`window.__x === undefined && !document.querySelector('#preset img')`)), await myOptions());
  await openPanel();
  await typeName('W'.repeat(32));
  await act('save-workload');
  await openPanel();
  await phone(390, 800);
  check('a long name does not scroll the phone sideways', await noOverflow());
  await send('Emulation.clearDeviceMetricsOverride');
  await ev(`Storage.prototype.setItem = () => { throw new Error('full'); }`);
  await typeName('this visit only');
  await act('save-workload');
  check('blocked storage still lists the save', (await myOptions()).endsWith('this visit only') && (await menu()) === 'saved:this visit only', await myOptions());
  const about = await ev(`document.getElementById('tab-app').textContent.replace(/\\s+/g, ' ')`);
  check('About explains saved workloads', about.includes('saved workloads stay on this device') && about.includes('Resetting preferences keeps saved workloads'), about.slice(-400));
  // A reload drops the throwing setItem before anything else writes.
  await reload();
  await fresh();

  // Apps borrowed from a saved workload are never stored as the visitor's own.
  const storedApps = () => ev(`localStorage.getItem('hyprpage.apps')`);
  const borrow = async () => {
    await fresh();
    await openPanel();
    await pickApp(0, 5);
    await typeName('borrowed');
    await act('save-workload');
    await openPanel();
    await ev(`document.querySelector('[data-action="reset-apps"]').click()`);
    await preset('class');
    await preset('saved:borrowed');
    await openPanel();
  };
  await borrow();
  const own = await storedApps();
  await act('delete-workload');
  await act('delete-workload');
  await pickApp(1, 9);
  check('after a delete, borrowed apps are not stored as your own', (await storedApps()) === own, `${own} -> ${await storedApps()}`);
  await borrow();
  await view('lab');
  await act('lab-run');
  await until(`!!document.querySelector('#labExample .lab-list')?.offsetParent`);
  await act('lab-load');
  await openPanel();
  await pickApp(1, 9);
  check('after another list, borrowed apps are not stored as your own', (await storedApps()) === own, `${own} -> ${await storedApps()}`);

  // Choosing the same entry again drops a typed, unsaved name.
  await borrow();
  await typeName('half typed');
  await act('frames-inc');
  await preset('saved:borrowed');
  check('choosing the entry again restores its name', (await nameValue()) === 'borrowed', await nameValue());

  // Another tab's save arrives as a storage event; a frame on the same origin stands in for it.
  await fresh();
  const entry = { name: 'other tab', refs: [0, 1], frames: 3, apps: [0, 1, 2, 3, 4, 5, 6, 7] };
  await ev(`document.body.append(document.createElement('iframe'))`);
  await ev(`document.querySelector('iframe').contentWindow.localStorage.setItem('hyprpage.workloads', ${JSON.stringify(JSON.stringify([entry]))})`);
  await sleep(200);
  check('a save in another tab shows up', (await myOptions()) === 'other tab', await myOptions());
  await openPanel();
  await typeName('this tab');
  await act('save-workload');
  check('saving here keeps the other tab\'s entry', (await savedCount()) === 2, `${await savedCount()}`);
  // Clearing the whole storage elsewhere arrives with no key at all.
  await ev(`document.body.append(document.createElement('iframe'))`);
  await ev(`document.querySelector('iframe').contentWindow.localStorage.clear()`);
  await sleep(200);
  check('a storage clear in another tab empties the list', (await myOptions()) === '', await myOptions());
  await fresh();

  // A held key repeats; toggles act on the first press only.
  const held = (k, repeat) => ev(`document.body.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(k)}, repeat: ${repeat}, bubbles: true, cancelable: true}))`);
  const look = () => ev(`document.documentElement.dataset.theme + ' ' + document.documentElement.dataset.palette`);
  await held(' ', false);
  const taken = !(await held(' ', true));
  check('holding Space keeps playing', (await text('#playBtn')) === '❚❚ Pause', await text('#playBtn'));
  check('a held Space still does not scroll', taken);
  await held(' ', false);
  const before = await look();
  await held('t', true);
  await held('c', true);
  check('holding T or C does not cycle the colours', (await look()) === before, `${before} then ${await look()}`);
  await fresh();

  // A memory access time of 0 leaves nothing to compare the result with.
  await ev(`(() => { const f = document.getElementById('ma'); f.value = '0'; f.dispatchEvent(new Event('input', {bubbles: true})); })()`);
  await ev(`document.querySelector('[data-action="view"][data-v="analyze"]').click()`);
  const compared = await text('#kEatSub');
  check('no slowdown factor against a zero access time', /^p=\d\.\d{3}$/.test(compared), compared);
  await fresh();

  // A redraw that changes no words must not rewrite them, or a screen reader repeats them.
  const rewritten = () =>
    ev(`(async () => {
      const seen = new Set();
      const watch = new MutationObserver((list) => list.forEach((m) => seen.add(m.target.id)));
      for (const id of ['explain', 'predictPrompt', 'predictScore', 'framesVal', 'playBtn', 'solveTime', 'sofarRatio'])
        watch.observe(document.getElementById(id), {childList: true});
      for (let i = 0; i < 2; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 't', bubbles: true}));
      await new Promise((r) => setTimeout(r, 50));
      watch.disconnect();
      return [...seen].join(' ');
    })()`);
  check('an unchanged redraw rewrites no text', (await rewritten()) === '', await rewritten());
  await ev(`document.getElementById('predictBtn').click()`);
  check('an unchanged quiz redraw rewrites no text', (await rewritten()) === '', await rewritten());
  await fresh();
}

// Folding in the narrow header moves the content one way only, with no step back at the end.
await motion('no-preference');
await phone(390, 780);
await fresh();
const bottoms = (act) =>
  ev(`new Promise((done) => { const out = []; const t0 = performance.now(); const sample = () => { out.push(document.querySelector('.top').getBoundingClientRect().bottom + scrollY); performance.now() - t0 < 400 ? requestAnimationFrame(sample) : done(out); }; sample(); ${act}; })`);
const oneWay = (name, y) => {
  const way = Math.sign(y.at(-1) - y[0]);
  const back = y.slice(1).filter((v, i) => (v - y[i]) * way < -0.5);
  // In-between frames prove that something really moved, rather than switching at once.
  check(name, way !== 0 && new Set(y.map(Math.round)).size > 3 && back.length === 0, y.map(Math.round).join());
};
oneWay('phone: the editor opens one way', await bottoms(act('edit')));
oneWay('phone: the editor closes one way', await bottoms(act('edit')));
oneWay('phone: the guide opens one way', await bottoms(act('guide-open')));
oneWay('phone: the guide closes one way', await bottoms(act('guide-close')));
await click('[data-action="edit"]');
await sleep(250);
oneWay('phone: the error opens one way', await bottoms(applying('x')));
oneWay('phone: the error closes one way', await bottoms(applying('1 2 3')));
await send('Emulation.clearDeviceMetricsOverride');

// A box is shown before its text is written, so a screen reader hears it.
const writes = (id, act) =>
  ev(`new Promise((done) => { const log = []; const o = new MutationObserver((l) => l.forEach((m) => log.push(m.type === 'attributes' ? 'shown' : 'text'))); o.observe(document.getElementById('${id}'), {attributes: true, attributeFilter: ['hidden'], childList: true}); ${act}; setTimeout(() => { o.disconnect(); done(log.join()); }, 50); })`);
await fresh();
const errorWrites = await writes('refsError', applying('x'));
check('the error is shown before its text is written', errorWrites === 'shown,text', errorWrites);
await fresh();
const noteWrites = await writes('refsNote', applying('0 1 9'));
check('the note is shown before its text is written', noteWrites === 'shown,text', noteWrites);

// The same sentence on a new step is still written again, to be announced and to rise.
await fresh();
await ev(applying('1 1 1 1'));
await key('ArrowRight');
await key('ArrowRight');
await sleep(300);
const sentence = await text('#explain');
const rewrites = await ev(`new Promise((done) => { let n = 0; const o = new MutationObserver((l) => (n += l.length)); o.observe(document.getElementById('explain'), {childList: true}); document.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true, cancelable: true})); setTimeout(() => { o.disconnect(); done(n); }, 50); })`);
check('a repeated hit is written again', sentence === (await text('#explain')) && rewrites > 0, `${rewrites} ${sentence}`);

// A focus ring reaches past its control, so an open section must not clip at its edge.
const room = await ev(`[...document.querySelectorAll('details')].map((d) => { const was = d.open; d.open = true; const v = getComputedStyle(d, '::details-content').overflowClipMargin; d.open = was; return v; })`);
check('open sections leave room for focus rings', room.length > 0 && room.every((v) => parseFloat(v) >= 3), room.join());

// A second press restarts the feedback, so it is not cut short by the first one.
await fresh();
await ev(`navigator.clipboard.writeText = async () => {}; 1`);
await view('table');
const copyLabel = () => text('[data-action="copy-md"]');
await click('[data-action="copy-md"]');
await sleep(800);
await click('[data-action="copy-md"]');
await sleep(700);
check('a second press keeps its full feedback', (await copyLabel()) === 'Copied ✓', await copyLabel());
await sleep(800);
check('the feedback still ends', (await copyLabel()) === 'Copy Markdown Table', await copyLabel());

// Adding a page from the dock drops a half-made delete and an old save error, as other edits do.
await fresh();
const named = (name) => ev(`const n = document.getElementById('workName'); n.value = '${name}'; n.dispatchEvent(new Event('input', { bubbles: true }))`);
const deleteLabel = () => text('[data-action="delete-workload"]');
await ev(act('edit'));
await named('keep');
await ev(act('save-workload'));
await ev(applying('3 4 5'));
await ev(act('edit'));
await named('keep');
await ev(act('delete-workload'));
const asked = await deleteLabel();
await click('#dock .dock-app');
check('the dock drops a half-made delete', asked === 'confirm delete' && (await deleteLabel()) === 'delete', `${asked} then ${await deleteLabel()}`);
await named('');
await ev(act('save-workload'));
const complained = await ev(`!document.getElementById('refsError').hidden`);
await click('#dock .dock-app');
check('the dock drops an old save error', complained && (await ev(`document.getElementById('refsError').hidden`)), `${complained} ${await text('#refsError')}`);

// Turning the phone with settings open keeps the announced menu direction right.
await send('Emulation.clearDeviceMetricsOverride');
await fresh();
await click('[data-action="settings"]');
const direction = () =>
  ev(`const m = document.querySelector('#settings [role="tablist"]'); [m.getAttribute('aria-orientation'), getComputedStyle(m).flexDirection === 'row' ? 'horizontal' : 'vertical'].join()`);
const turns = [await direction()];
for (const [w, h] of [[390, 780], [1280, 900]]) {
  await phone(w, h);
  await sleep(200);
  turns.push(await direction());
}
check('the settings menu direction follows a turned screen', turns.join('|') === 'vertical,vertical|horizontal,horizontal|vertical,vertical', turns.join('|'));
await click('[data-action="settings-close"]');
await send('Emulation.clearDeviceMetricsOverride');

// Phones: fingers need 40px, iOS zooms into fields under 16px, and nothing may be cut off.
const touch = async (width, height, on = true) => {
  await phone(width, height);
  await send('Emulation.setTouchEmulationEnabled', { enabled: on, maxTouchPoints: on ? 5 : 1 });
};
const misfits = (root) =>
  ev(`const W = document.documentElement.clientWidth, bad = [];
    const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.dataset.action ? '[' + e.dataset.action + ']' : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '');
    const scrolls = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; return false; };
    for (const e of document.querySelectorAll(${JSON.stringify(root)})) {
      for (const c of [e, ...e.querySelectorAll('*')]) {
        const r = c.getBoundingClientRect();
        if (!r.width || !r.height || !c.checkVisibility()) continue;
        if (c.matches('button, select, input, summary')) {
          if (r.height < 39.5 || (c.classList.contains('sq') && r.width < 39.5)) bad.push(name(c) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
          if (c.matches('input, select') && parseFloat(getComputedStyle(c).fontSize) < 16) bad.push(name(c) + ' font ' + getComputedStyle(c).fontSize);
        }
        if (!c.closest('svg') && (r.right > W + 1 || r.left < -1) && !scrolls(c)) bad.push(name(c) + ' cut ' + Math.round(r.left) + '..' + Math.round(r.right));
      }
    }
    [...new Set(bad)]`);
await motion('reduce');
for (const [w, h] of [[320, 700], [390, 780], [844, 390]]) {
  await touch(w, h);
  await fresh();
  const at = `${w}x${h}`;
  check(`${at}: the pointer is coarse`, await ev(`matchMedia('(pointer: coarse)').matches`));
  const bar = await ev(`Math.round(document.querySelector('.tabbar').getBoundingClientRect().height)`);
  check(`${at}: the tab bar is one row`, bar <= 56, `${bar}`);
  // Sideways there is no height to spend on wallpaper around the window.
  if (w > h) {
    const room = await ev(`document.querySelector('.app').clientHeight`);
    check(`${at}: the window takes the whole screen`, room >= 330, `${room}`);
  }
  // The policy tabs take a full row; the pin sits under them.
  if (w <= 700) {
    const rows = await ev(`[document.getElementById('pinBtn'), document.getElementById('tabs')].map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); })`);
    check(`${at}: the pin sits under the policy tabs`, rows[0] > rows[1], rows.join());
  }
  for (const v of ['simulate', 'analyze', 'table', 'lab']) {
    await view(v);
    const bad = await misfits('.top, .view:not([hidden]), .tabbar');
    check(`${at}: ${v} fits fingers and the screen`, bad.length === 0 && (await noOverflow()), `${bad.length} ${bad.slice(0, 8).join('; ')}`);
    await shot(`touch-${w}-${v}`);
    // The last control can be scrolled clear of the tab bar.
    const clear = await ev(`const v = document.querySelector('.view:not([hidden])'); const all = [...v.querySelectorAll('button, select, input, summary')].filter((e) => e.checkVisibility()); const last = all.at(-1);
      if (!last) true; else { last.scrollIntoView({ block: 'center' }); const r = last.getBoundingClientRect(); r.top >= 0 && r.bottom <= document.querySelector('.tabbar').getBoundingClientRect().top + 1 }`);
    check(`${at}: the last ${v} control clears the tab bar`, clear);
    await ev(`window.scrollTo(0, 0); document.querySelector('.app').scrollTop = 0`);
  }
  await view('simulate');
  await click('[data-action="edit"]');
  const inEditor = await misfits('#editor');
  check(`${at}: the editor fits`, inEditor.length === 0 && (await noOverflow()), inEditor.slice(0, 8).join('; '));
  await shot(`touch-${w}-editor`);
  await click('[data-action="edit"]');
  await click('[data-action="settings"]');
  for (const tab of ['look', 'sim', 'system', 'app', 'us']) {
    await click(`[data-action="settings-tab"][data-v="${tab}"]`);
    const bad = await misfits('#settings');
    check(`${at}: settings ${tab} fits`, bad.length === 0 && (await noOverflow()), bad.slice(0, 8).join('; '));
  }
  check(`${at}: the settings close button is on screen`, await ev(`const r = document.querySelector('[data-action="settings-close"]').getBoundingClientRect(); r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth`));
  await shot(`touch-${w}-settings`);
  await click('[data-action="settings-close"]');
}
// Smaller phones on their side use the narrow layout; settings must stay usable there.
for (const [w, h] of [[667, 375], [568, 320]]) {
  await touch(w, h);
  await fresh();
  await click('[data-action="settings"]');
  const lost = [];
  for (const tab of ['look', 'sim', 'system', 'app', 'us']) {
    await click(`[data-action="settings-tab"][data-v="${tab}"]`);
    const ok = await ev(`const all = [...document.querySelectorAll('#settings [role="tabpanel"] :is(button, select, input, summary, a)')].filter((e) => e.checkVisibility()); const last = all.at(-1); let ok = true;
      if (last) { last.scrollIntoView({ block: 'nearest' }); const r = last.getBoundingClientRect(); ok = r.top >= 0 && r.bottom <= innerHeight; }
      const c = document.querySelector('[data-action="settings-close"]').getBoundingClientRect(); ok && c.top >= 0 && c.bottom <= innerHeight`);
    if (!ok) lost.push(tab);
  }
  check(`${w}x${h}: settings controls stay reachable`, lost.length === 0, lost.join());
  await click('[data-action="settings-close"]');
}
await touch(390, 780);
await fresh();
const viewTop = await ev(`Math.round(document.querySelector('.view:not([hidden])').getBoundingClientRect().top)`);
// Title, workload, slots, policy tabs and pin are five touch-sized rows (40px each); the rest is content.
check('a phone shows content within 240px', viewTop <= 240, `${viewTop}`);
check('taps are not delayed by double-tap zoom', await ev(`getComputedStyle(document.querySelector('.btn')).touchAction === 'manipulation'`));
// A tapped button must not stay highlighted, so hover fills only apply where there is a hover.
const loose = await ev(`const bad = []; const walk = (rules, hover) => { for (const r of rules) { if (r.selectorText?.includes(':hover') && !hover && !r.selectorText.includes('::-webkit')) bad.push(r.selectorText); if (r.cssRules) walk(r.cssRules, hover || !!r.conditionText?.includes('hover: hover')); } }; for (const sheet of document.styleSheets) walk(sheet.cssRules, false); bad`);
check('hover styles need a hovering pointer', loose.length === 0, loose.join(' | '));
await touch(1280, 1100, false);
await send('Emulation.clearDeviceMetricsOverride');
await fresh();
check('desktop buttons keep their size', await ev(`document.querySelector('[data-action="edit"]').getBoundingClientRect().height === 28`), await ev(`document.querySelector('[data-action="edit"]').getBoundingClientRect().height`));

// Algorithm switcher: off hides the policy controls, Settings brings them back.
await fresh();
await openDialog();
await maybeClick('[data-action="switcher"][data-v="off"]');
await escape();
const shown = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).getClientRects().length > 0`);
check('switcher off hides the tabs and pin', !(await shown('#tabs')) && !(await shown('#pinBtn')));
check('switcher off hides the 1-4 hint', !(await shown('#policyKey')) && (await ev(`document.querySelector('.keys').innerText`)).startsWith('Space play'), await ev(`document.querySelector('.keys').innerText`));
await key('2');
check('key 2 does nothing with the switcher off', (await text('#tabs .tab.active')) === '1:FIFO*', await text('#tabs .tab.active'));
await view('analyze');
const plainRows = await ev(`[...document.querySelectorAll('#score .srow')].map(r => r.tagName + ':' + r.querySelector('.sname').textContent).join()`);
check('scoreboard lists four plain rows, main first', plainRows === 'DIV:FIFO,DIV:LRU,DIV:LFU,DIV:MFU', plainRows);
check('scoreboard marks the main algorithm', (await ev(`document.querySelectorAll('#score .srow.main').length`)) === 1 && (await text('#scoreTitle')) === 'FIFO (main) against the others', await text('#scoreTitle'));
await openDialog();
await choose('defaultSel', 'lru');
await escape();
const lruFirst = await ev(`[...document.querySelectorAll('#score .srow')].map(r => r.querySelector('.sname').textContent).join()`);
check('a new main algorithm leads the scoreboard', lruFirst === 'LRU,FIFO,LFU,MFU' && (await text('#scoreTitle')) === 'LRU (main) against the others', lruFirst);
await view('simulate');
check('a new main algorithm drives Simulate', (await text('#liveAll')).startsWith('LRU ') && (await text('#tabs .tab.active')) === '2:LRU*', await text('#liveAll'));
await reload();
check('switcher off survives a reload', !(await shown('#tabs')));
await openDialog();
await maybeClick('[data-action="switcher"][data-v="on"]');
await escape();
check('switcher on brings the tabs and pin back', (await shown('#tabs')) && (await shown('#pinBtn')) && (await shown('#policyKey')));
await key('1');
await view('analyze');
const buttonRows = await ev(`document.querySelectorAll('#score button.srow').length`);
check('scoreboard rows are buttons again', buttonRows === 4, String(buttonRows));

// The explanation box keeps one height, so nothing below it moves while a session plays.
const stable = async (label) => {
  await view('simulate');
  await maybeClick('[data-action="guide-close"]');
  for (const mode of ['plain', 'tech']) {
    await click(`[data-action="explain"][data-v="${mode}"]`);
    await click('[data-action="reset"]');
    const seen = new Set();
    for (let k = 0; k < 30; k++) {
      // The step 0 screen carries the one-off intro box, so counting starts at the first request.
      if (k) seen.add(await ev(`const r = (id) => document.getElementById(id).getBoundingClientRect(); (r('say').top + scrollY).toFixed(1) + '/' + r('say').height.toFixed(1) + '/' + (r('frames').top - r('say').top).toFixed(1) + '/' + r('lane').height.toFixed(1)`));
      await click('[data-action="next"]');
      await sleep(40);
    }
    check(`${label} ${mode}: explanation box and cards stay put`, seen.size === 1, [...seen].join(' '));
  }
};
await reload();
await stable('desktop');
await phone(420, 900);
await reload();
await stable('phone');
await send('Emulation.clearDeviceMetricsOverride');
await reload();

// Up to ten memory slots; the Lab counts the largest it knows (six).
await fresh();
await view('simulate');
for (let k = 0; k < 12; k++) await click('[data-action="frames-inc"]');
check('ten memory slots at most', (await text('#framesVal')) === '10' && (await ev(`document.querySelectorAll('#frames .card').length`)) === 10, await text('#framesVal'));
check('slots are numbered 0 to 9 in Technical', await (async () => { await click('[data-action="explain"][data-v="tech"]'); return (await ev(`[...document.querySelectorAll('#frames .card-head')].map(e => e.firstChild.textContent).join()`)) === 'F0,F1,F2,F3,F4,F5,F6,F7,F8,F9'; })(), await ev(`[...document.querySelectorAll('#frames .card-head')].map(e => e.textContent.trim()).join()`));
await view('simulate');
await click('[data-action="explain"][data-v="plain"]');

// Only the font files the page can use are built.
const fonts = readdirSync(new URL('../../dist/assets/', import.meta.url)).filter((f) => /\.woff2?$/.test(f));
check('only the used font files ship', fonts.length === 6 && fonts.every((f) => /^jetbrains-mono-(latin|greek)-(400|600|700)-normal-.*\.woff2$/.test(f)), `${fonts.length} files`);
check('greek letters use the bundled font', await ev(`document.fonts.load('13px "JetBrains Mono"', 'α').then(f => f.length > 0)`));

// The font ships with the app, so nothing is fetched from another host.
check('bundled font loads', await ev(`document.fonts.load('13px "JetBrains Mono"').then(() => document.fonts.ready).then(() => [...document.fonts].some(f => f.family.replace(/"/g, '') === 'JetBrains Mono' && f.status === 'loaded'))`));
// `chrome-extension:` is the browser's own built-in script, not the page.
const own = [new URL(URL_).origin + '/', 'data:', 'blob:', 'chrome-extension:'];
const foreign = requests.filter((u) => !own.some((p) => u.startsWith(p)));
check('no request to another host', requests.length > 0 && foreign.length === 0, `${requests.length} seen ${foreign.slice(0, 3).join(' ')}`);

check('no console errors', errors.length === 0, errors.join(' | '));
console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`${results.length - failed}/${results.length} passed`);
close();
process.exit(failed ? 1 : 0);
