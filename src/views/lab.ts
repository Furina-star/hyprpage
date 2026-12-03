// Lab view: the worked example, run controls, the main-algorithm headline, three result displays and the Belady box.

import { EXAMPLE_FRAMES, EXAMPLE_REFS, LAB_FRAMES, LAB_NAMES, averages, bestCells, lab, labHeadline, labOrder, progress, startLab, stopLab } from '../core/lab';
import type { LabTotals, LabWorker, ListKind } from '../core/lab';
import { upper } from '../core/presets';
import { state } from '../core/state';
import type { PolicyId, Simulation } from '../core/types';
import { simulate } from '../pkg/hyprpage_engine.js';
import { $, keepFocus, markOn, setText } from './dom';

const ABOUT: Record<ListKind, string> = {
  reused: 'Reused pages: a program keeps coming back to 3 pages for a while (80% of requests), then moves on to others, like real programs do.',
  equal: 'Equally likely: every request picks any of the 8 pages, so what happened before says nothing about what comes next.',
};
const INTRO =
  'Press Run to try every algorithm on 100,000 lists of each type. A list is 32 requests for pages 0 to 7. Each row of the results is a number of memory slots, each column is an algorithm, and each number is the average page faults per list: lower is better. OPT is a yardstick that knows the future, so no real algorithm can beat it. Your own references are not used.';
// What each algorithm throws out when memory is full, in one line.
const RULE: Record<PolicyId, string> = {
  fifo: 'FIFO throws out the oldest page loaded.',
  lru: 'LRU throws out the page that was used longest ago.',
  lfu: 'LFU throws out the page used the fewest times.',
  mfu: 'MFU throws out the page used the most times.',
};
const FAILED = 'The Lab could not start its background worker. The other views work as before.';

const count = (n: number) => n.toLocaleString('en-US');
const colour = (i: number) => `p-${LAB_NAMES[i].toLowerCase()}`;

// Markup already on screen, so an unchanged part is left alone (and keeps focus and clicks).
const drawn = new Map<string, string>();
function put(id: string, html: string): void {
  if (drawn.get(id) === html) return;
  drawn.set(id, html);
  keepFocus($(id), () => ($(id).innerHTML = html));
}

// Memoised worked example per algorithm: the engine plays 7 0 1 2 0 3 in 3 slots once.
const demos = new Map<PolicyId, Simulation>();
function demo(policy: PolicyId): Simulation {
  let sim = demos.get(policy);
  if (!sim) {
    sim = simulate(policy, EXAMPLE_FRAMES, Uint32Array.from(EXAMPLE_REFS)) as Simulation;
    demos.set(policy, sim);
  }
  return sim;
}

// Requests across, then each frame and the result: what memory holds after every request.
function demoTable(sim: Simulation): string {
  const cells = (row: (s: Simulation['steps'][number]) => string) => sim.steps.map(row).join('');
  const req = `<tr><th scope="row">request</th>${cells((s) => `<td class="req">${s.page_ref}</td>`)}</tr>`;
  const frames = Array.from({ length: EXAMPLE_FRAMES }, (_, f) => {
    const slots = cells((s) => {
      const page = s.frames[f]?.page_id;
      const filled = !s.is_hit && s.hit_or_loaded_slot === f;
      return `<td class="slot${filled ? ' new' : ''}">${page ?? '–'}</td>`;
    });
    return `<tr><th scope="row">slot ${f + 1}</th>${slots}</tr>`;
  }).join('');
  const result = `<tr><th scope="row">result</th>${cells((s) => `<td class="res ${s.is_hit ? 'hit' : 'miss'}">${s.is_hit ? 'hit' : 'fault'}</td>`)}</tr>`;
  return `<table class="lab-demo" aria-label="Worked example: six requests, three memory slots"><tbody>${req}${frames}${result}</tbody></table>`;
}

// The card: the example for the main algorithm, and what its rule did here.
function renderDemo(): void {
  const main = state.defaultPolicy;
  const sim = demo(main);
  put('labDemo', demoTable(sim));
  const hits = sim.hits;
  setText($('labDemoCaption'), `${RULE[main]} Here that gives ${sim.misses} faults and ${hits} ${hits === 1 ? 'hit' : 'hits'} (a filled slot is where a fault loaded its page).`);
}

// The main algorithm's number at the current frame count, the others in one dim line.
function headline(avg: number[][]): string {
  const row = avg[LAB_FRAMES.indexOf(state.frames)];
  const rec = { fifo: row[0], lru: row[1], lfu: row[2], mfu: row[3], opt: row[4] };
  const main = state.defaultPolicy;
  const h = labHeadline(main, rec);
  const others = h.others.map((o) => `${o.policy.toUpperCase()} ${o.value.toFixed(2)}`).join(' · ');
  return (
    `<p class="lab-big"><b>${upper(main)} (main)</b>: <b>${h.main.toFixed(2)}</b> page faults per list of 32 requests with ${state.frames} memory slots</p>` +
    `<p class="lab-hint muted">${others} (OPT knows the future)</p>`
  );
}

// Frames down, algorithms across with the main one first.
function table(avg: number[][]): string {
  const order = labOrder(state.defaultPolicy);
  const head = order.map((i, n) => `<th scope="col"${n === 0 ? ' class="main"' : ''}>${LAB_NAMES[i]}</th>`).join('');
  const body = avg
    .map((row, r) => {
      const best = bestCells(row);
      const cells = order.map((i) => `<td${best[i] ? ' class="best"' : ''}>${row[i].toFixed(2)}</td>`).join('');
      return `<tr><th scope="row">${LAB_FRAMES[r]}</th>${cells}</tr>`;
    })
    .join('');
  return (
    `<h3>average page faults per list of 32 requests</h3>` +
    `<table class="lab-table"><thead><tr><th scope="col">slots</th>${head}</tr></thead><tbody>${body}</tbody></table>` +
    `<p class="lab-hint muted">Filled: the best of the four, and any within 0.2% of it. OPT knows the future, so no real algorithm can beat it.</p>`
  );
}

// The five averages at one frame count, drawn from zero.
function bars(avg: number[][]): string {
  const row = avg[LAB_FRAMES.indexOf(state.frames)];
  const max = Math.max(...row);
  const lines = labOrder(state.defaultPolicy)
    .map(
      (i) =>
        `<div class="lab-bar ${colour(i)}"><span>${LAB_NAMES[i]}</span>` +
        `<span class="lab-track"><span class="lab-fill" style="width:${((row[i] / max) * 100).toFixed(2)}%"></span></span>` +
        `<span>${row[i].toFixed(2)}</span></div>`,
    )
    .join('');
  return `<h3>average page faults per list with ${state.frames} memory slots</h3>${lines}`;
}

// Faults against frame count, one line per policy.
function lines(avg: number[][]): string {
  const top = Math.ceil(Math.max(...avg.flat()) / 5) * 5;
  const x = (i: number) => 34 + i * 76;
  const y = (v: number) => 170 - (v / top) * 160;
  const grid = [0, top / 2, top]
    .map((v) => `<path class="lab-grid" d="M28 ${y(v)}H350"/><text x="22" y="${y(v) + 3}" text-anchor="end">${v}</text>`)
    .join('');
  const ticks = LAB_FRAMES.map((f, i) => `<text x="${x(i)}" y="186" text-anchor="middle">${f}</text>`).join('');
  const series = LAB_NAMES.map(
    (_, p) => `<polyline class="${colour(p)}" points="${avg.map((row, i) => `${x(i)},${y(row[p]).toFixed(1)}`).join(' ')}"/>`,
  ).join('');
  const order = labOrder(state.defaultPolicy);
  const legend = order
    .map(
      (i, n) =>
        `<span class="${colour(i)}"><svg viewBox="0 0 18 4" aria-hidden="true"><path d="M0 2H18"/></svg>${LAB_NAMES[i]}${n === 0 ? ' (main)' : ''}</span>`,
    )
    .join('');
  return (
    `<h3>average page faults per list of 32 requests</h3>` +
    `<svg class="lab-chart" viewBox="0 0 360 202" role="img" aria-label="Average faults against memory slot count; the table shows the numbers">` +
    `${grid}${ticks}<text x="186" y="199" text-anchor="middle">memory slots</text>${series}</svg>` +
    `<div class="lab-legend">${legend}</div>` +
    `<p class="lab-hint muted">Where lines overlap, the algorithms tie.</p>`
  );
}

// Share of lists with the anomaly and the clearest one found.
function belady(t: LabTotals | null): [string, string] {
  if (!t) return ['<p class="muted">With FIFO, adding a memory slot can strangely make things worse. Run shows how often that happens.</p>', ''];
  const share = `<p>With FIFO, one more slot gave more faults on <b>${((t.belady / t.lists) * 100).toFixed(2)}%</b> of lists (${count(t.belady)} of ${count(t.lists)}). More memory should never hurt, which is why this is odd.</p>`;
  const ex = t.example;
  if (!ex) return [share, '<p class="muted">No list has shown it yet.</p>'];
  return [
    share,
    `<p>Largest rise: ${ex.faults_from} faults with ${ex.from} slots, ${ex.faults_to} with ${ex.to}.</p>` +
      `<p class="lab-list">${ex.refs.join(' ')}</p>` +
      `<button class="btn" data-action="lab-load" data-v="${lab.kind}">load into simulator</button>`,
  ];
}

// How far the run is, in words.
function status(): string {
  const { lists, target } = progress();
  const done = `${count(lists)} of ${count(target)} lists of each type`;
  if (lab.status === 'done') return `${done} · ${(lab.ms / 1000).toFixed(1)} s`;
  if (lab.status === 'stopped') return `stopped at ${done}`;
  if (lab.status === 'failed') return `failed after ${done}`;
  return lab.status === 'running' ? done : '';
}

// What was last on screen: the list type, the drawing and whether there were results.
let seen: { kind: ListKind; drawing: string; found: boolean } | undefined;
const rested = (e: Event) => (e.currentTarget as Element).classList.remove('fx');

// Restart the rise on the parts a new choice changed; redraws and progress updates leave them still.
// The first draw rides on the view's own slide.
function enter(found: boolean): void {
  const now = { kind: lab.kind, drawing: lab.show === 'bars' ? `bars ${state.frames}` : lab.show, found };
  const was = seen;
  seen = now;
  if (!was || state.view !== 'lab') return;
  const kind = was.kind !== now.kind;
  const results = kind || was.found !== now.found;
  const ids = [
    ...(results || was.drawing !== now.drawing ? ['labResult'] : []),
    ...(kind ? ['labNote'] : []),
    ...(results ? ['labShare', 'labExample'] : []),
  ];
  for (const id of ids) {
    const el = $(id);
    el.classList.remove('fx');
    // Reading the layout between the two lets the same animation start again.
    void el.offsetWidth;
    el.classList.add('fx');
    // Dropped when done, so showing the view again does not replay it.
    el.addEventListener('animationend', rested);
  }
}

export function renderLab(): void {
  markOn('lab-kind', lab.kind);
  markOn('lab-show', lab.show);
  setText($('labRun'), lab.status === 'running' ? 'Stop' : 'Run');
  setText($('labNote'), ABOUT[lab.kind]);
  const t = lab.totals[lab.kind];
  const { lists, target } = progress();
  $('labProgress').hidden = lab.status === 'idle';
  $('labFill').style.width = `${(lists / target) * 100}%`;
  $('labBar').setAttribute('aria-valuenow', String(lists));
  $('labCount').textContent = status();
  const empty = lab.status === 'failed' ? FAILED : lab.status === 'running' ? 'Starting…' : INTRO;
  renderDemo();
  const avg = t ? averages(t) : null;
  $('labHeadline').hidden = !avg;
  if (avg) put('labHeadline', headline(avg));
  put('labResult', avg ? { table, bars, lines }[lab.show](avg) : `<p>${empty}</p>`);
  const [share, example] = belady(t);
  put('labShare', share);
  put('labExample', example);
  enter(t !== null && t !== undefined);
}

let pending = 0;

// At most one redraw per frame, and only while the Lab is on screen.
function update(): void {
  pending ||= requestAnimationFrame(() => {
    pending = 0;
    if (state.view === 'lab') renderLab();
  });
}

// The Run button: start a fresh run, or stop the one going.
export function toggleLab(): void {
  if (lab.status === 'running') stopLab();
  else
    startLab(
      () => new Worker(new URL('../core/lab.worker.ts', import.meta.url), { type: 'module' }) as unknown as LabWorker,
      update,
    );
  renderLab();
}
