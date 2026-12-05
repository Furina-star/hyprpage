// Lab view: the worked example, run controls, the main-algorithm headline, three result displays and the Belady box.

import {
  KIND_NAMES,
  LAB_FRAMES,
  LIST_KINDS,
  LAB_NAMES,
  REQUESTS_PER_LIST,
  averages,
  bestCells,
  coresFor,
  compact,
  estimateSeconds,
  lab,
  labBoard,
  labBoardSaid,
  labFrames,
  labHeadline,
  labOrder,
  labPhase,
  labReadout,
  labTiles,
  progress,
  raceSeries,
  speed,
  startLab,
  stopLab,
} from '../core/lab';
import type { LabTotals, LabWorker, ListKind } from '../core/lab';
import { upper } from '../core/presets';
import { state } from '../core/state';
import { renderTrace } from './labtrace';
import { $, keepFocus, markOn, setText } from './dom';

const ABOUT: Record<ListKind, string> = {
  reused: 'Reused pages: a program keeps coming back to 3 pages for a while (80% of requests), then moves on to others, like real programs do.',
  equal: 'Equally likely: every request picks any of the 8 pages, so what happened before says nothing about what comes next.',
  hot: 'Hot pages + one-off scans: 3 pages are asked for all the time (60% of requests), and the other pages pass through once each, like a program that scans a big file while it works.',
  loop: 'Looping scan: the pages are asked for in order, 0 1 2 3 and round again, around a loop longer than memory, sometimes with a page asked twice. FIFO and LRU always throw out the page needed next.',
};
const INTRO =
  'Press Run to try every algorithm on lists of each type; pick how many above. A list is 32 requests for pages 0 to 7. Each row of the results is a number of memory slots, each column is an algorithm, and each number is the average page faults per list: lower is better. OPT is a yardstick that knows the future, so no real algorithm can beat it. Your own references are not used.';
const FAILED = 'The Lab could not start its background worker. The other views work as before.';

const count = (n: number) => n.toLocaleString('en-US');
// A duration in words: 8 s, 2 min 5 s, 1 h 3 min.
function span(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
}
// Workers a run uses on this computer.
const workersHere = (): number => coresFor(navigator.hardwareConcurrency);
const colour = (i: number) => `p-${LAB_NAMES[i].toLowerCase()}`;

// Markup already on screen, so an unchanged part is left alone (and keeps focus and clicks).
const drawn = new Map<string, string>();
function put(id: string, html: string): void {
  if (drawn.get(id) === html) return;
  drawn.set(id, html);
  keepFocus($(id), () => ($(id).innerHTML = html));
}

// The main algorithm's number at the current frame count, the others in one dim line.
function headline(avg: number[][]): string {
  const row = avg[LAB_FRAMES.indexOf(labFrames(state.frames))];
  const rec = { fifo: row[0], lru: row[1], lfu: row[2], mfu: row[3], opt: row[4] };
  const main = state.defaultPolicy;
  const h = labHeadline(main, rec);
  const others = h.others.map((o) => `${o.policy.toUpperCase()} ${o.value.toFixed(2)}`).join(' · ');
  return (
    `<p class="lab-big"><b>${upper(main)} (main)</b>: <b>${h.main.toFixed(2)}</b> page faults per list of 32 requests with ${labFrames(state.frames)} memory slots</p>` +
    `<p class="lab-hint muted">${others} (OPT knows the future)</p>`
  );
}

// Who wins where: a row per list type at the picked slot count, the leaders marked, and a sentence on the pattern. A
// row's name picks that list type for the race and the results below.
function board(): string {
  const col = LAB_FRAMES.indexOf(labFrames(state.frames));
  const rows = labBoard(lab.totals, col);
  const order = labOrder(state.defaultPolicy).filter((i) => i < 4);
  const head = order.map((i) => `<th scope="col" class="${colour(i)}">${LAB_NAMES[i]}</th>`).join('');
  const body = rows
    .map((r) => {
      const name = `<th scope="row"><button class="link${r.kind === lab.kind ? ' on' : ''}" data-action="lab-kind" data-v="${r.kind}">${KIND_NAMES[r.kind]}</button></th>`;
      if (!r.row) return `${name}${order.map(() => '<td class="muted">–</td>').join('')}<td class="who muted"></td>`;
      const tie = r.winners.length === 4;
      const cells = order.map((i) => `<td${r.winners.includes(i) && !tie ? ' class="best"' : ''}>${r.row![i].toFixed(2)}</td>`).join('');
      const who = tie ? 'tie' : r.winners.map((i) => LAB_NAMES[i]).join(' = ');
      return `${name}${cells}<td class="who ${tie ? 'muted' : colour(r.winners[0])}">${who}</td>`;
    })
    .map((tr) => `<tr>${tr}</tr>`)
    .join('');
  const said = labBoardSaid(rows);
  return (
    `<h3>who wins where, with ${labFrames(state.frames)} memory slots</h3>` +
    `<table class="lab-table lab-board"><thead><tr><th scope="col">list type</th>${head}<th scope="col">winner</th></tr></thead><tbody>${body}</tbody></table>` +
    `<p class="lab-hint muted">Average page faults per list. Filled: the best of the four, and any within 0.2% of it. OPT is left out: it knows the future, so it is not a rival.</p>` +
    (said ? `<p class="lab-say-line">${said}</p>` : '')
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
  const row = avg[LAB_FRAMES.indexOf(labFrames(state.frames))];
  const max = Math.max(...row);
  const lines = labOrder(state.defaultPolicy)
    .map(
      (i) =>
        `<div class="lab-bar ${colour(i)}"><span>${LAB_NAMES[i]}</span>` +
        `<span class="lab-track"><span class="lab-fill" style="width:${((row[i] / max) * 100).toFixed(2)}%"></span></span>` +
        `<span>${row[i].toFixed(2)}</span></div>`,
    )
    .join('');
  return `<h3>average page faults per list with ${labFrames(state.frames)} memory slots</h3>${lines}`;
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

// The averages after every batch of lists, one line per algorithm: rough at first, then settled. The lists axis is logarithmic.
function race(): string {
  const history = lab.history[lab.kind];
  const col = LAB_FRAMES.indexOf(labFrames(state.frames));
  const series = raceSeries(history, col);
  const target = progress().target;
  const decades = Math.max(1, Math.round(Math.log10(target)));
  // The scale follows the settled part, so the first few single lists may run off the top.
  const settled = series.flatMap((line) => line.filter((p) => p.lists >= 16).map((p) => p.avg));
  const top = Math.max(10, Math.ceil(Math.max(...(settled.length ? settled : [0])) / 5) * 5);
  const x = (lists: number) => 34 + (Math.log10(Math.max(1, lists)) / decades) * 296;
  const y = (v: number) => 170 - (Math.min(v, top) / top) * 160;
  const grid = [0, top / 2, top]
    .map((v) => `<path class="lab-grid" d="M28 ${y(v)}H334"/><text x="22" y="${y(v) + 3}" text-anchor="end">${v}</text>`)
    .join('');
  // Every decade, or every second one when there are many, always ending at the target.
  const every = decades > 5 ? 2 : 1;
  const ticks = Array.from({ length: decades + 1 }, (_, d) => d)
    .filter((d) => d % every === 0 || d === decades)
    .map((d) => `<text x="${x(10 ** d)}" y="186" text-anchor="middle">${compact(10 ** d)}</text>`)
    .join('');
  const lines = series
    .map((line, p) => `<polyline class="${colour(p)}" points="${line.map((pt) => `${x(pt.lists).toFixed(1)},${y(pt.avg).toFixed(1)}`).join(' ')}"/>`)
    .join('');
  const legend = labOrder(state.defaultPolicy)
    .map(
      (i, n) =>
        `<span class="${colour(i)}"><svg viewBox="0 0 18 4" aria-hidden="true"><path d="M0 2H18"/></svg>${LAB_NAMES[i]}${n === 0 ? ' (main)' : ''}</span>`,
    )
    .join('');
  const last = history[history.length - 1];
  const t = lab.totals[lab.kind];
  const chart =
    `<div class="lab-plot"><h3>how the averages settled, ${labFrames(state.frames)} memory slots</h3>` +
    `<svg class="lab-chart" viewBox="0 0 360 202" role="img" aria-label="Average faults per list as more lists are run; the lines settle, and the table shows the final numbers">` +
    `${grid}${ticks}<text x="186" y="199" text-anchor="middle">lists run</text>${lines}</svg>` +
    `<div class="lab-legend">${legend}</div>` +
    `<p class="lab-hint muted">After ${count(last?.lists ?? 0)} of ${count(target)} lists. A few lists zigzag and cross; after thousands each line is steady, so the order you see is not luck.</p></div>`;
  return t ? `${said(t, col)}<div class="lab-race">${chart}${tiles(t, col)}</div>` : `<div class="lab-race">${chart}</div>`;
}

// Above the race: what the numbers mean in plain words, three short points side by side.
function said(t: LabTotals, col: number): string {
  const row = averages(t)[col];
  const phase = labPhase(lab.status, lab.history[lab.kind], col);
  const say = labReadout(state.defaultPolicy, row, lab.kind);
  const note = { moving: 'Still running: this can change until the lines go flat.', settled: 'The order has held for the last few points of the race.', final: `Final after ${count(t.lists)} lists.` }[phase];
  return (
    `<div class="lab-say"><h3>what this says</h3><div class="lab-points"><p><b>Who leads:</b> ${say.who}</p><p><b>How much it matters:</b> ${say.much}</p><p><b>Why:</b> ${say.why}</p></div>` +
    `<p class="muted">${note}</p></div>`
  );
}

// Beside the chart: the number tiles.
function tiles(t: LabTotals, col: number): string {
  const row = averages(t)[col];
  const phase = labPhase(lab.status, lab.history[lab.kind], col);
  const cells = labTiles(state.defaultPolicy, row, phase, speed(), lab.cores)
    .map(
      (tile) =>
        `<div class="lab-tile"><span class="muted">${tile.label}</span><b${tile.col === undefined ? '' : ` class="${colour(tile.col)}"`}>${tile.value}</b><small class="muted">${tile.hint}</small></div>`,
    )
    .join('');
  return `<div class="lab-tiles">${cells}</div>`;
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
  if (lab.status === 'done') return `${done} · ${span(lab.ms / 1000)}`;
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
  const now = { kind: lab.kind, drawing: lab.show === 'bars' ? `bars ${labFrames(state.frames)}` : lab.show, found };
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

// The worked list plays only while its drawer is open.
let watching = false;
function watchHow(): void {
  const how = $<HTMLDetailsElement>('labHow');
  if (!watching) {
    watching = true;
    how.addEventListener('toggle', () => renderTrace(how.open));
  }
  renderTrace(how.open);
}
export function renderLab(): void {
  markOn('lab-kind', lab.kind);
  markOn('lab-show', lab.show);
  markOn('lab-size', String(lab.size));
  // The size is fixed while a run is going.
  document.querySelectorAll<HTMLButtonElement>('[data-action="lab-size"]').forEach((b) => (b.disabled = lab.status === 'running'));
  setText($('labSizeNote'), sizeNote());
  setText($('labRun'), lab.status === 'running' ? 'Stop' : 'Run');
  setText($('labNote'), ABOUT[lab.kind]);
  const t = lab.totals[lab.kind];
  const { lists, target } = progress();
  $('labProgress').hidden = lab.status === 'idle';
  $('labFill').style.width = `${(lists / target) * 100}%`;
  $('labBar').setAttribute('aria-valuenow', String(lists));
  $('labBar').setAttribute('aria-valuemax', String(target));
  $('labCount').textContent = status();
  const empty = lab.status === 'failed' ? FAILED : lab.status === 'running' ? 'Starting…' : INTRO;
  const avg = t ? averages(t) : null;
  const anyResult = LIST_KINDS.some((k) => lab.totals[k]);
  $('labBoard').hidden = !anyResult;
  if (anyResult) put('labBoard', board());
  $('labRace').hidden = lab.history[lab.kind].length === 0;
  if (lab.history[lab.kind].length) put('labRace', race());
  $('labHeadline').hidden = !avg;
  if (avg) put('labHeadline', headline(avg));
  put('labResult', avg ? { table, bars, lines }[lab.show](avg) : `<p>${empty}</p>`);
  const [share, example] = belady(t);
  put('labShare', share);
  put('labExample', example);
  enter(t !== null && t !== undefined);
  watchHow();
}

// What the picked size means in time here, before and after a run.
function sizeNote(): string {
  const cores = workersHere();
  const per = `${count(lab.size)} lists of each of ${LIST_KINDS.length} types is ${compact(lab.size * LIST_KINDS.length * REQUESTS_PER_LIST)} page requests`;
  return `${per}: about ${span(estimateSeconds(lab.size, cores))} on ${cores} worker${cores === 1 ? '' : 's'}.`;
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
      undefined,
      workersHere(),
      lab.size,
    );
  renderLab();
}
