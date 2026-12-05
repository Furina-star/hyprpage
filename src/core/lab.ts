// The Lab's state and its background run on a pool of workers; no DOM access, the workers are handed in.

import { orderedPolicies } from './presets.ts';
import type { PolicyId } from './types';

// The list types a run counts: pages used again lately, no pattern, a few hot pages among one-off ones, and a loop.
export const LIST_KINDS = ['reused', 'equal', 'hot', 'loop'] as const;
export type ListKind = (typeof LIST_KINDS)[number];
export const KIND_NAMES: Record<ListKind, string> = {
  reused: 'Reused pages',
  equal: 'Equally likely',
  hot: 'Hot pages + one-off scans',
  loop: 'Looping scan',
};
export type LabShow = 'table' | 'bars' | 'lines';
export type LabStatus = 'idle' | 'running' | 'stopped' | 'done' | 'failed';

// Names and shape of what the engine returns (see engine/src/lab.rs).
export interface LabExample {
  refs: number[];
  from: number;
  to: number;
  faults_from: number;
  faults_to: number;
}

export interface LabTotals {
  lists: number;
  target: number;
  faults: number[][];
  belady: number;
  example: LabExample | null;
  // Position of the example's list in the run, so slices counted on different workers keep the same one.
  example_at: number | null;
}

// One list played by every algorithm: its requests and, per algorithm, which of them hit (see `lab_trace`).
export interface LabTrace {
  refs: number[];
  hits: boolean[][];
}
// Running totals after one batch of lists.
export interface LabPoint {
  lists: number;
  faults: number[][];
}
// A slice of a run: lists `from` up to `to` of one type, counted by whichever worker is free.
export interface LabJob {
  kind: ListKind;
  from: number;
  to: number;
  target: number;
}
export type LabMessage = { ready: true } | { kind: ListKind; totals: LabTotals } | { error: string };

// The part of a Worker the Lab uses.
export interface LabWorker {
  onmessage: ((e: { data: LabMessage }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  postMessage(job: LabJob): void;
  terminate(): void;
}

// Rows and columns of the totals.
export const LAB_FRAMES = [2, 3, 4, 5, 6];

// The Lab counts 2 to 6 slots; a larger Simulate setting shows its last column.
export const labFrames = (frames: number): number => Math.max(LAB_FRAMES[0], Math.min(LAB_FRAMES[LAB_FRAMES.length - 1], frames));
export const LAB_NAMES = ['FIFO', 'LRU', 'LFU', 'MFU', 'OPT'];

// How many lists a run may have; the default keeps the numbers of earlier visits.
export const LAB_SIZES = [10_000, 100_000, 1_000_000, 10_000_000, 100_000_000];
export const DEFAULT_SIZE = 100_000;
// Page requests one list costs: 32 requests, each played by 5 algorithms at 5 frame counts.
export const REQUESTS_PER_LIST = 32 * 5 * 5;

// Memory slots in the traced list of the Lab's explanation.
export const TRACE_FRAMES = 3;

// The first lists are counted one batch at a time (1, 1, 2, 4, ... up to RAMP), in order, so the race starts with single
// lists and its early points are the same every time. The rest is cut into chunks any free worker takes.
const RAMP = 1024;
export const chunkFor = (size: number): number => Math.min(25_000, Math.max(500, Math.round(size / 200)));
// Workers to start: every core but one, which keeps the page smooth.
export const coresFor = (logical: number | undefined): number => Math.max(1, Math.min(16, (logical ?? 4) - 1));

export interface Job extends LabJob {
  // Counted alone: nothing else runs before it ends, and nothing starts until it does.
  serial: boolean;
}

// Every job of a run, the list types alternating.
export function* labJobs(size: number): Generator<Job> {
  const ramp = Math.min(RAMP, size);
  for (let from = 0; from < ramp; from += Math.max(1, from)) {
    const to = Math.min(ramp, from + Math.max(1, from));
    for (const kind of LIST_KINDS) yield { kind, from, to, target: size, serial: true };
  }
  const chunk = chunkFor(size);
  for (let from = ramp; from < size; from += chunk) {
    const to = Math.min(size, from + chunk);
    for (const kind of LIST_KINDS) yield { kind, from, to, target: size, serial: false };
  }
}

// Add one counted slice to the totals so far. The kept example is the largest rise and, on a tie, the earliest list,
// as in the engine, so the result does not depend on how the run was cut up or in which order the slices came back.
export function mergeTotals(sum: LabTotals | null, add: LabTotals): LabTotals {
  if (!sum) return add;
  const rise = (t: LabTotals): number => (t.example ? t.example.faults_to - t.example.faults_from : 0);
  const take = rise(add) > rise(sum) || (rise(add) === rise(sum) && rise(add) > 0 && (add.example_at ?? Infinity) < (sum.example_at ?? Infinity));
  return {
    lists: sum.lists + add.lists,
    target: sum.target,
    faults: sum.faults.map((row, i) => row.map((f, j) => f + add.faults[i][j])),
    belady: sum.belady + add.belady,
    example: take ? add.example : sum.example,
    example_at: take ? add.example_at : sum.example_at,
  };
}

// One value per list type.
const byKind = <T>(make: () => T): Record<ListKind, T> => Object.fromEntries(LIST_KINDS.map((k) => [k, make()])) as Record<ListKind, T>;

export const lab = {
  kind: 'reused' as ListKind,
  show: 'table' as LabShow,
  status: 'idle' as LabStatus,
  totals: byKind<LabTotals | null>(() => null),
  // Lists per type of the next run (the picker) and of the run on screen.
  size: DEFAULT_SIZE,
  runSize: DEFAULT_SIZE,
  // Workers in the run, when it began and how long it took (set when it ends).
  cores: 1,
  began: 0,
  ms: 0,
  // Lists per second one worker managed in the last finished run; the guess until there is one.
  rate: 200_000,
  // Totals after every batch, for the race of the averages.
  history: byKind<LabPoint[]>(() => []),
};

let workers: LabWorker[] = [];
let clock: () => number = () => performance.now();

// Average faults per list, by frame count and policy.
export const averages = (t: LabTotals): number[][] => t.faults.map((row) => row.map((f) => f / t.lists));

// Faults per algorithm for one traced list.
export const faultCounts = (hits: boolean[][]): number[] => hits.map((row) => row.filter((h) => !h).length);
// The real algorithms with the fewest faults; OPT is only a yardstick.
export function fewestFaults(counts: number[]): number[] {
  const least = Math.min(...counts.slice(0, 4));
  return [0, 1, 2, 3].filter((i) => counts[i] === least);
}
// One line per algorithm: the average faults per list after each batch, at one frame count.
export function raceSeries(history: LabPoint[], frameIndex: number): { lists: number; avg: number }[][] {
  return LAB_NAMES.map((_, col) => history.map((p) => ({ lists: p.lists, avg: p.faults[frameIndex][col] / p.lists })));
}
// Policies within 0.2% of the best of the four are marked, so ties show; OPT is only a yardstick.
export function bestCells(row: number[]): boolean[] {
  const best = Math.min(...row.slice(0, 4));
  return row.map((v, i) => i < 4 && v <= best * 1.002);
}

// Column order of the five series: the main algorithm first, the rest as usual, OPT last.
export function labOrder(main: PolicyId): number[] {
  const first = LAB_NAMES.indexOf(main.toUpperCase());
  return [first, ...[0, 1, 2, 3].filter((i) => i !== first), 4];
}

// The main algorithm's average at one frame count, then the others and OPT in a fixed order.
export function labHeadline(
  main: PolicyId,
  averages: Record<PolicyId | 'opt', number>,
): { main: number; others: { policy: PolicyId | 'opt'; value: number }[] } {
  const others = [...orderedPolicies(main).slice(1), 'opt' as const].map((policy) => ({ policy, value: averages[policy] }));
  return { main: averages[main], others };
}

// Lists finished for every type.
export function progress(): { lists: number; target: number } {
  const all = LIST_KINDS.map((k) => lab.totals[k]);
  return { lists: Math.min(...all.map((t) => t?.lists ?? 0)), target: all.find((t) => t)?.target ?? lab.runSize };
}

// Lists done in all types together.
const listsDone = (): number => LIST_KINDS.reduce((n, k) => n + (lab.totals[k]?.lists ?? 0), 0);

// Lists per second over the whole run so far, all types together, and the page requests that makes.
export function speed(): { lists: number; requests: number } {
  const seconds = (lab.status === 'running' ? clock() - lab.began : lab.ms) / 1000;
  const lists = seconds > 0 ? listsDone() / seconds : 0;
  return { lists, requests: lists * REQUESTS_PER_LIST };
}

// A count in short form: 950, 12.4k, 2.4M, 1.9B.
export function compact(n: number): string {
  const [unit, mark] = n >= 1e9 ? [1e9, 'B'] : n >= 1e6 ? [1e6, 'M'] : n >= 1e3 ? [1e3, 'k'] : [1, ''];
  const v = n / unit;
  return `${v >= 100 || !mark ? Math.round(v) : +v.toFixed(1)}${mark}`;
}

// How the order of the algorithms stands: still moving, settled (the best ones were the same at the last four points
// of the race) or final (the run is over).
export type LabPhase = 'moving' | 'settled' | 'final';
export function labPhase(status: LabStatus, history: LabPoint[], frameIndex: number): LabPhase {
  if (status === 'done') return 'final';
  const last = history.slice(-4);
  if (last.length < 4 || last[3].lists < 1000) return 'moving';
  const best = (p: LabPoint): string => bestCells(p.faults[frameIndex]).join();
  return last.every((p) => best(p) === best(last[0])) ? 'settled' : 'moving';
}

// The four real algorithms from fewest faults to most; equal numbers keep their usual order.
export const ranked = (row: number[]): number[] => [0, 1, 2, 3].sort((a, b) => row[a] - row[b] || a - b);

// Why an algorithm does well, one line each.
const WHY = [
  'FIFO sends out the page that has waited longest, whether or not it is still in use.',
  'LRU keeps the pages used lately, and a page used lately tends to be asked for again soon.',
  'LFU keeps the pages used most often, which helps when a few pages are asked for again and again.',
  'MFU sends out the pages used most often, betting they are done, which rarely holds for real programs.',
];

// Three plain sentences about one row of averages: who leads, how much it matters and why.
export function labReadout(main: PolicyId, row: number[], kind: ListKind): { who: string; much: string; why: string } {
  const order = ranked(row);
  const best = order[0];
  const mine = LAB_NAMES.indexOf(main.toUpperCase());
  const f = (i: number): string => row[i].toFixed(2);
  const level = bestCells(row)[mine];
  const who =
    best === mine
      ? `${LAB_NAMES[mine]} (your main) leads with ${f(mine)} faults per list.`
      : level
        ? `${LAB_NAMES[mine]} (your main) is level with ${LAB_NAMES[best]}, the leader, at ${f(best)} faults per list.`
        : `${LAB_NAMES[best]} leads with ${f(best)} faults per list. ${LAB_NAMES[mine]} (your main) has ${f(mine)}.`;
  const rival = best === mine ? order[1] : mine;
  const gap = ((row[rival] - row[best]) / row[rival]) * 100;
  const against = best === mine ? LAB_NAMES[rival] : `${LAB_NAMES[mine]} (your main)`;
  const much =
    (level && best !== mine ? 'Next to nothing between them. ' : gap < 0.5 ? `Only ${gap.toFixed(1)}% fewer faults than ${against}: too close to call. ` : `About ${gap.toFixed(1)}% fewer faults than ${against}. `) +
    `OPT, which sees the future, gets ${f(4)}, and no real algorithm can reach that.`;
  const spread = (row[order[3]] - row[best]) / row[best];
  const why =
    kind === 'equal' && spread < 0.02
      ? 'Every page is equally likely, so nothing in the past hints at what comes next, and all four land close together.'
      : kind === 'hot' && best === 2
        ? 'A few pages are asked for again and again while the rest pass through once. LFU counts uses, so the busy pages stay and the one-off pages only push each other out.'
        : kind === 'loop' && best === 2
          ? 'The loop is longer than memory, so by the time a page comes round again FIFO and LRU have already sent it out, and they fault on almost every request. LFU keeps the pages it has used most.'
          : WHY[best];
  return { who, much, why };
}

export interface Tile {
  label: string;
  value: string;
  hint: string;
  // Algorithm column whose colour the value takes, if any.
  col?: number;
}

// Six numbers to read at a glance beside the race: the best algorithm, the main one, its gap to OPT, whether the order
// has settled, and how fast Rust is going.
export function labTiles(main: PolicyId, row: number[], phase: LabPhase, rate: { lists: number; requests: number }, cores: number): Tile[] {
  const best = ranked(row)[0];
  const mine = LAB_NAMES.indexOf(main.toUpperCase());
  const gap = ((row[mine] - row[4]) / row[4]) * 100;
  const words = { moving: 'still moving', settled: 'settled', final: 'final' }[phase];
  const hints = {
    moving: 'the leader may still change',
    settled: 'the leader has held for a while',
    final: 'the run is over',
  }[phase];
  return [
    { label: 'best so far', value: `${LAB_NAMES[best]} ${row[best].toFixed(2)}`, hint: 'faults per list', col: best },
    { label: `your main (${LAB_NAMES[mine]})`, value: row[mine].toFixed(2), hint: 'faults per list', col: mine },
    { label: 'gap to OPT', value: `${gap >= 0 ? '+' : ''}${gap.toFixed(0)}%`, hint: `${LAB_NAMES[mine]} against the future-seer` },
    { label: 'order', value: words, hint: hints },
    { label: 'speed', value: `${compact(rate.lists)} lists/s`, hint: `${compact(rate.requests)} page requests/s` },
    { label: 'Rust workers', value: String(cores), hint: cores === 1 ? 'one thread' : 'threads working together' },
  ];
}

// Seconds a run of `size` lists of each type should take, from the speed of the last finished run on this computer.
export function estimateSeconds(size: number, cores: number): number {
  return (LIST_KINDS.length * size) / (lab.rate * cores);
}

// End the run and free the workers; the totals stay.
function finish(status: LabStatus): void {
  workers.forEach((w) => w.terminate());
  workers = [];
  if (lab.status === 'running') lab.ms = clock() - lab.began;
  lab.status = status;
  // A whole run longer than a second says how fast one worker is.
  if (status === 'done' && lab.ms > 1000) lab.rate = listsDone() / (lab.ms / 1000) / lab.cores;
}

// Add a point to the race when the run has grown a tenth since the last one, and at the end.
function record(kind: ListKind, t: LabTotals): void {
  const points = lab.history[kind];
  const last = points[points.length - 1];
  if (!last || t.lists >= last.lists * 1.12 || t.lists === t.target) points.push({ lists: t.lists, faults: t.faults });
}

// Clear the totals and start a fresh run on `cores` workers; `update` is called after every change.
export function startLab(make: () => LabWorker, update: () => void, now: () => number = () => performance.now(), cores = 1, size = lab.size): void {
  finish('running');
  clock = now;
  lab.totals = byKind<LabTotals | null>(() => null);
  lab.history = byKind<LabPoint[]>(() => []);
  lab.runSize = size;
  lab.cores = cores;
  lab.ms = 0;
  lab.began = now();
  try {
    const jobs = labJobs(size);
    let next = jobs.next();
    let flying = 0;
    let alone = false;
    const idle: LabWorker[] = [];
    // Hand out jobs: a serial one only when nothing else is running, and nothing else while it runs.
    const deal = (): void => {
      while (idle.length && !next.done && !alone) {
        const { serial, ...job } = next.value;
        if (serial && flying) return;
        flying++;
        alone = serial;
        idle.pop()!.postMessage(job);
        next = jobs.next();
      }
    };
    const mine = Array.from({ length: cores }, make);
    workers = mine;
    for (const w of mine) {
      // Messages already queued by a stopped run's workers are ignored.
      w.onmessage = ({ data }) => {
        if (workers !== mine || lab.status !== 'running') return;
        if ('error' in data) finish('failed');
        else if ('totals' in data) {
          flying--;
          alone = false;
          lab.totals[data.kind] = mergeTotals(lab.totals[data.kind], data.totals);
          record(data.kind, lab.totals[data.kind]!);
          idle.push(w);
          deal();
          if (next.done && !flying) finish('done');
        } else {
          idle.push(w);
          deal();
        }
        update();
      };
      w.onerror = () => {
        if (workers !== mine || lab.status !== 'running') return;
        finish('failed');
        update();
      };
    }
  } catch {
    finish('failed');
  }
  update();
}

// Stop on request, keeping what was counted.
export function stopLab(): void {
  if (lab.status === 'running') finish('stopped');
}

// One row of the "who wins where" board: a list type's averages at one frame count, and the algorithms that lead it.
export interface BoardRow {
  kind: ListKind;
  name: string;
  row: number[] | null;
  // Real algorithms within 0.2% of the best; all four means no algorithm stands out.
  winners: number[];
}

// A row per list type, in run order; a type with no result yet has no numbers.
export function labBoard(totals: Record<ListKind, LabTotals | null>, frameIndex: number): BoardRow[] {
  return LIST_KINDS.map((kind) => {
    const t = totals[kind];
    const row = t && t.lists > 0 ? averages(t)[frameIndex] : null;
    return { kind, name: KIND_NAMES[kind], row, winners: row ? [0, 1, 2, 3].filter((i) => bestCells(row)[i]) : [] };
  });
}

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
// "a", "a and b", "a, b and c".
const andList = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

// Who wins where, in words, once two list types have results; honest about FIFO.
export function labBoardSaid(board: BoardRow[]): string {
  const done = board.filter((r) => r.row);
  if (done.length < 2) return '';
  const lead = (r: BoardRow): number | null => (r.winners.length === 1 ? r.winners[0] : null);
  const parts: string[] = [];
  for (const p of [0, 1, 2, 3]) {
    const mine = done.filter((r) => lead(r) === p).map((r) => r.name.toLowerCase());
    if (mine.length) parts.push(`${LAB_NAMES[p]} leads on ${andList(mine)}`);
  }
  const level = (r: BoardRow): boolean => r.winners.length > 1;
  const ties = done.filter(level).map((r) => (r.winners.length === 4 ? `${sentence(r.name)} is a tie` : `${andList(r.winners.map((i) => LAB_NAMES[i]))} are level on ${r.name.toLowerCase()}`));
  const out: string[] = [];
  if (parts.length > 1) out.push('No policy wins everywhere.');
  if (parts.length) out.push(`${parts.join('; ')}.`);
  out.push(...ties.map((t) => `${t}.`));
  if (!done.some((r) => r.winners.includes(0) && r.winners.length < 4)) {
    out.push('FIFO never wins on faults here, but it is the cheapest to run: it keeps no history, only the order pages came in.');
  }
  return out.join(' ');
}
