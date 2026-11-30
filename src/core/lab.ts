// The Lab's state and its background run; no DOM access, the worker is handed in.

export type ListKind = 'reused' | 'equal';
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
}

export type LabMessage = { kind: ListKind; totals: LabTotals } | { error: string };

// The part of a Worker the Lab uses.
export interface LabWorker {
  onmessage: ((e: { data: LabMessage }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  terminate(): void;
}

// Rows and columns of the totals.
export const LAB_FRAMES = [2, 3, 4, 5, 6];
export const LAB_NAMES = ['FIFO', 'LRU', 'LFU', 'MFU', 'OPT'];
const TARGET = 100_000;

export const lab = {
  kind: 'reused' as ListKind,
  show: 'table' as LabShow,
  status: 'idle' as LabStatus,
  totals: { reused: null, equal: null } as Record<ListKind, LabTotals | null>,
  ms: 0,
};

let worker: LabWorker | null = null;

// Average faults per list, by frame count and policy.
export const averages = (t: LabTotals): number[][] => t.faults.map((row) => row.map((f) => f / t.lists));

// Policies within 0.2% of the best of the four are marked, so ties show; OPT is only a yardstick.
export function bestCells(row: number[]): boolean[] {
  const best = Math.min(...row.slice(0, 4));
  return row.map((v, i) => i < 4 && v <= best * 1.002);
}

// Lists finished for both types.
export function progress(): { lists: number; target: number } {
  const { reused, equal } = lab.totals;
  return { lists: Math.min(reused?.lists ?? 0, equal?.lists ?? 0), target: reused?.target ?? equal?.target ?? TARGET };
}

// End the run and free the worker; the totals stay.
function finish(status: LabStatus): void {
  worker?.terminate();
  worker = null;
  lab.status = status;
}

// Clear the totals and start a fresh run; `update` is called after every change.
export function startLab(make: () => LabWorker, update: () => void, now: () => number = () => performance.now()): void {
  finish('running');
  lab.totals = { reused: null, equal: null };
  lab.ms = 0;
  const started = now();
  try {
    const mine = make();
    worker = mine;
    // Messages already queued by a stopped worker are ignored.
    mine.onmessage = ({ data }) => {
      if (worker !== mine) return;
      if ('error' in data) finish('failed');
      else {
        lab.totals[data.kind] = data.totals;
        const done = progress();
        if (done.lists === done.target) {
          lab.ms = now() - started;
          finish('done');
        }
      }
      update();
    };
    mine.onerror = () => {
      if (worker !== mine) return;
      finish('failed');
      update();
    };
  } catch {
    finish('failed');
  }
  update();
}

// Stop on request, keeping what was counted.
export function stopLab(): void {
  if (lab.status === 'running') finish('stopped');
}
