// Unit test: the Lab's averages, tie marking, slice merging, job scheduling on a pool of fake workers, and the side panel's words.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  averages,
  bestCells,
  chunkFor,
  compact,
  coresFor,
  estimateSeconds,
  faultCounts,
  fewestFaults,
  lab,
  labBoard,
  labBoardSaid,
  labFrames,
  labHeadline,
  labJobs,
  labOrder,
  labPhase,
  labReadout,
  labTiles,
  LIST_KINDS,
  mergeTotals,
  progress,
  raceSeries,
  ranked,
  speed,
  startLab,
  stopLab,
} from '../../src/core/lab.ts';
import type { LabJob, LabMessage, LabTotals, LabWorker } from '../../src/core/lab.ts';

// A worker that keeps the jobs it was given; the test answers them.
type Fake = LabWorker & { dead: boolean; pending: LabJob[] };
function fake(): Fake {
  const w = {
    onmessage: null,
    onerror: null,
    dead: false,
    pending: [] as LabJob[],
    postMessage: (job: LabJob) => w.pending.push(job),
    terminate: () => (w.dead = true),
  } as Fake;
  return w;
}
const send = (w: LabWorker, data: LabMessage) => w.onmessage!({ data });
const totals = (lists: number, target = 100): LabTotals => ({ lists, target, faults: [[lists * 2, 0, 0, 0, 0]], belady: 0, example: null, example_at: null });
// Answer the oldest job of a worker with totals as big as its slice.
function answer(w: Fake): void {
  const job = w.pending.shift()!;
  send(w, { kind: job.kind, totals: totals(job.to - job.from, job.target) });
}
// Start a run on a pool and say every worker is ready.
function pool(n: number, size: number, now?: () => number): Fake[] {
  const ws = Array.from({ length: n }, fake);
  let i = 0;
  startLab(() => ws[i++], () => {}, now, n, size);
  ws.forEach((w) => send(w, { ready: true }));
  return ws;
}
// Answer jobs until the run ends or `stop` says to stop.
function drain(ws: Fake[], stop: () => boolean = () => false): void {
  while (lab.status === 'running' && !stop()) {
    const w = ws.find((x) => x.pending.length);
    if (!w) throw new Error('no job in flight but the run is not over');
    answer(w);
  }
}

test('averages divide the sums by the number of lists', () => {
  assert.deepEqual(averages({ ...totals(4), faults: [[10, 8, 8, 12, 6]] }), [[2.5, 2, 2, 3, 1.5]]);
});

test('policies within 0.2% of the best are marked, OPT never', () => {
  assert.deepEqual(bestCells([10.02, 10, 10.021, 11, 8]), [true, true, false, false, false]);
});

test('a run finishes when every slice of every list type is counted', () => {
  let time = 1000;
  const ws = pool(1, 10, () => time);
  assert.equal(lab.status, 'running');
  drain(ws, () => lab.totals.reused?.lists === 10);
  assert.equal(lab.status, 'running');
  assert.deepEqual(progress(), { lists: Math.min(...LIST_KINDS.map((k) => lab.totals[k]?.lists ?? 0)), target: 10 });
  time = 3500;
  drain(ws);
  assert.equal(lab.status, 'done');
  assert.equal(lab.ms, 2500);
  for (const kind of LIST_KINDS) assert.equal(lab.totals[kind]!.lists, 10, kind);
  assert.equal(ws[0].dead, true);
});

test('the first lists are counted one slice at a time, then free workers share the rest', () => {
  const ws = pool(3, 3000);
  assert.equal(ws.flatMap((w) => w.pending).length, 1);
  drain(ws, () => ws.flatMap((w) => w.pending).length >= 3);
  const flying = ws.flatMap((w) => w.pending);
  assert.equal(flying.length, 3);
  assert.ok(flying.every((j) => j.from >= 1024));
  assert.equal(new Set(flying.map((j) => `${j.kind}${j.from}`)).size, 3);
  drain(ws);
  assert.equal(lab.status, 'done');
  assert.equal(progress().lists, 3000);
  for (const kind of LIST_KINDS) assert.equal(lab.totals[kind]!.lists, 3000, kind);
});

test('the jobs cover every list of every type once, in order, the first ones alone', () => {
  for (const size of [1, 10, 1024, 3000, 100_000]) {
    const jobs = [...labJobs(size)];
    for (const kind of LIST_KINDS) {
      const mine = jobs.filter((j) => j.kind === kind);
      assert.equal(mine[0].from, 0);
      assert.equal(mine[mine.length - 1].to, size);
      mine.slice(1).forEach((j, n) => assert.equal(j.from, mine[n].to));
    }
    assert.ok(jobs.every((j) => j.serial === (j.to <= Math.min(1024, size))));
  }
  assert.deepEqual([...labJobs(10)].filter((j) => j.kind === 'reused').map((j) => [j.from, j.to]), [[0, 1], [1, 2], [2, 4], [4, 8], [8, 10]]);
});

test('stop keeps partial results and ignores late messages; run starts again from zero', () => {
  const ws = pool(1, 100);
  drain(ws, () => (lab.totals.reused?.lists ?? 0) >= 3);
  stopLab();
  assert.equal(lab.status, 'stopped');
  assert.equal(ws[0].dead, true);
  send(ws[0], { kind: 'reused', totals: totals(20) });
  assert.equal(lab.totals.reused!.lists, 4);
  startLab(fake, () => {});
  assert.equal(lab.totals.reused, null);
  assert.equal(progress().lists, 0);
  stopLab();
});

test('a worker that cannot start or reports an error fails the run', () => {
  startLab(
    () => {
      throw new Error('blocked');
    },
    () => {},
  );
  assert.equal(lab.status, 'failed');
  for (const fail of [(w: LabWorker) => send(w, { error: 'no wasm' }), (w: LabWorker) => w.onerror!({})]) {
    const w = fake();
    startLab(() => w, () => {});
    fail(w);
    assert.equal(lab.status, 'failed');
    assert.equal(w.dead, true);
  }
});

test('the main algorithm leads the columns and OPT stays last', () => {
  assert.deepEqual(labOrder('fifo'), [0, 1, 2, 3, 4]);
  assert.deepEqual(labOrder('lru'), [1, 0, 2, 3, 4]);
  assert.deepEqual(labOrder('mfu'), [3, 0, 1, 2, 4]);
});

test('the headline is the main algorithm, then the others and OPT', () => {
  const avg = { fifo: 12.5, lru: 11.7, lfu: 12.1, mfu: 13.6, opt: 8.9 };
  assert.deepEqual(labHeadline('fifo', avg), {
    main: 12.5,
    others: [
      { policy: 'lru', value: 11.7 },
      { policy: 'lfu', value: 12.1 },
      { policy: 'mfu', value: 13.6 },
      { policy: 'opt', value: 8.9 },
    ],
  });
  const lru = labHeadline('lru', avg);
  assert.equal(lru.main, 11.7);
  assert.deepEqual(lru.others.map((o) => o.policy), ['fifo', 'lfu', 'mfu', 'opt']);
});

test('chunks grow with the run and every computer gets at least one worker', () => {
  assert.deepEqual([10_000, 1_000_000, 100_000_000].map(chunkFor), [500, 5000, 25_000]);
  assert.deepEqual([undefined, 1, 2, 12, 64].map(coresFor), [3, 1, 1, 11, 16]);
});

test('slices merge into the same totals whatever the order; the example is the largest rise, the earliest on a tie', () => {
  const ex = (rise: number) => ({ refs: [1], from: 3, to: 4, faults_from: 10, faults_to: 10 + rise });
  const part = (lists: number, rise: number, at: number | null): LabTotals => ({
    ...totals(lists, 30),
    faults: [[lists, 1, 0, 0, 0]],
    belady: rise ? 1 : 0,
    example: rise ? ex(rise) : null,
    example_at: rise ? at : null,
  });
  const a = part(10, 2, 25);
  const b = part(10, 2, 4);
  const c = part(10, 3, 29);
  const d = part(10, 0, null);
  const fold = (xs: LabTotals[]) => xs.reduce<LabTotals | null>((sum, x) => mergeTotals(sum, x), null)!;
  for (const order of [[a, b, d], [d, b, a], [b, a, d]]) assert.equal(fold(order).example_at, 4);
  assert.equal(fold([a, c, b, d]).example_at, 29);
  const whole = fold([a, b, c, d]);
  assert.equal(whole.lists, 40);
  assert.equal(whole.belady, 3);
  assert.deepEqual(whole.faults, [[40, 4, 0, 0, 0]]);
  assert.equal(whole.target, 30);
});

test('the race gets a point only when the run has grown about a tenth, plus the last one', () => {
  const ws = pool(1, 100_000);
  const kinds = () => lab.history.reused.length;
  drain(ws, () => lab.totals.reused?.lists === 100_000);
  assert.ok(kinds() < 120, `${kinds()} points`);
  assert.equal(lab.history.reused[lab.history.reused.length - 1].lists, 100_000);
  assert.deepEqual(lab.history.reused.slice(0, 3).map((p) => p.lists), [1, 2, 4]);
  pool(1, 10);
  assert.deepEqual(lab.history, { reused: [], equal: [], hot: [], loop: [] });
  stopLab();
});

test('speed counts lists of every type per second, and a page request is 800 of them per list', () => {
  let time = 0;
  const ws = pool(1, 10, () => time);
  time = 2000;
  drain(ws, () => progress().lists >= 5);
  const s = speed();
  const lists = LIST_KINDS.reduce((n, k) => n + (lab.totals[k]?.lists ?? 0), 0);
  assert.equal(s.lists, lists / 2);
  assert.equal(s.requests, (lists / 2) * 800);
  stopLab();
});

test('the race has one line per algorithm: faults per list after each batch', () => {
  const history = [
    { lists: 1, faults: [[10, 8, 8, 12, 6], [5, 4, 4, 6, 3]] },
    { lists: 4, faults: [[36, 32, 32, 44, 20], [16, 12, 12, 24, 8]] },
  ];
  const series = raceSeries(history, 1);
  assert.equal(series.length, 5);
  assert.deepEqual(series[0], [{ lists: 1, avg: 5 }, { lists: 4, avg: 4 }]);
  assert.deepEqual(series[4], [{ lists: 1, avg: 3 }, { lists: 4, avg: 2 }]);
  assert.deepEqual(raceSeries([], 0), [[], [], [], [], []]);
});

test('faults are the requests that did not hit, and the fewest is every real algorithm tied for it (OPT is only a yardstick)', () => {
  const hits = [[true, false, false], [true, true, false], [true, true, false], [false, false, false], [true, true, true]];
  const counts = faultCounts(hits);
  assert.deepEqual(counts, [2, 1, 1, 3, 0]);
  assert.deepEqual(fewestFaults(counts), [1, 2]);
  assert.deepEqual(fewestFaults([2, 1, 3, 1, 0]), [1, 3]);
});

test('labFrames keeps a Simulate slot count inside what the Lab counts', () => {
  assert.deepEqual([2, 4, 6, 7, 10].map(labFrames), [2, 4, 6, 6, 6]);
});

test('counts read short: 950, 12.4k, 2M, 160B', () => {
  assert.deepEqual([0, 950, 1000, 12_400, 2_000_000, 160_000_000_000].map(compact), ['0', '950', '1k', '12.4k', '2M', '160B']);
});

test('the order is settled once the best ones stay the same over the last four points', () => {
  const at = (lists: number, row: number[]) => ({ lists, faults: [row.map((v) => v * lists)] });
  const steady = [1000, 1500, 2200, 3000].map((n) => at(n, [17.5, 17.2, 17.7, 17.8, 13.4]));
  assert.equal(labPhase('running', steady, 0), 'settled');
  assert.equal(labPhase('running', steady.slice(1), 0), 'moving');
  assert.equal(labPhase('running', [at(100, [1, 1, 1, 1, 1]), ...steady.slice(1)].map((p, i) => (i === 1 ? at(p.lists, [17.2, 17.5, 17.7, 17.8, 13.4]) : p)), 0), 'moving');
  assert.equal(labPhase('done', [], 0), 'final');
  assert.equal(labPhase('running', steady.map((p) => ({ ...p, lists: p.lists / 100 })), 0), 'moving');
});

test('real algorithms rank by fewest faults, ties keep the usual order', () => {
  assert.deepEqual(ranked([17.5, 17.2, 17.7, 17.8, 13.4]), [1, 0, 2, 3]);
  assert.deepEqual(ranked([5, 5, 4, 5, 1]), [2, 0, 1, 3]);
});

test('the read-out names the leader, the gap, OPT and a reason', () => {
  const row = [17.5, 17.2, 17.7, 17.8, 13.4];
  const other = labReadout('fifo', row, 'reused');
  assert.match(other.who, /^LRU leads with 17\.20 faults per list\. FIFO \(your main\) has 17\.50\./);
  assert.match(other.much, /About 1\.7% fewer faults than FIFO \(your main\)\. OPT, which sees the future, gets 13\.40/);
  assert.match(other.why, /^LRU keeps the pages used lately/);
  const mine = labReadout('lru', row, 'reused');
  assert.match(mine.who, /^LRU \(your main\) leads with 17\.20/);
  assert.match(mine.much, /About 1\.7% fewer faults than FIFO\./);
  assert.match(labReadout('lru', [17.5, 17.45, 17.7, 17.8, 13.4], 'reused').much, /^Only 0\.3% fewer faults than FIFO: too close to call/);
  assert.match(labReadout('fifo', [17.201, 17.2, 17.7, 17.8, 13.4], 'reused').who, /FIFO \(your main\) is level with LRU, the leader, at 17\.20/);
  assert.match(labReadout('fifo', [17.5, 17.4, 17.5, 17.6, 13.4], 'equal').why, /^Every page is equally likely/);
  assert.match(labReadout('fifo', [17.5, 12.4, 17.5, 17.6, 13.4], 'equal').why, /^LRU keeps/);
});

test('the tiles hold the best, the main, the gap to OPT, the order, the speed and the workers', () => {
  const tiles = labTiles('fifo', [17.5, 17.2, 17.7, 17.8, 13.4], 'moving', { lists: 250_000, requests: 200_000_000 }, 11);
  assert.deepEqual(tiles.map((t) => t.label), ['best so far', 'your main (FIFO)', 'gap to OPT', 'order', 'speed', 'Rust workers']);
  assert.deepEqual(tiles.map((t) => t.value), ['LRU 17.20', '17.50', '+31%', 'still moving', '250k lists/s', '11']);
  assert.equal(tiles[4].hint, '200M page requests/s');
  assert.equal(tiles[0].col, 1);
});

test('the time guess is every list type over lists per second of all workers', () => {
  lab.rate = 200_000;
  assert.equal(estimateSeconds(100_000_000, 10), 200);
  assert.equal(estimateSeconds(1_000_000, 1), 20);
});

test('the Lab runs four list types, and each has its own run history', () => {
  assert.deepEqual(LIST_KINDS, ['reused', 'equal', 'hot', 'loop']);
  assert.deepEqual(Object.keys(lab.totals), [...LIST_KINDS]);
});

// Averages per frame count for one list type: only the first row is used by the board below.
const kindTotals = (row: number[]): LabTotals => ({ ...totals(10), faults: [row.map((v) => v * 10)] });
const results = (rows: Partial<Record<(typeof LIST_KINDS)[number], number[]>>) =>
  Object.fromEntries(LIST_KINDS.map((k) => [k, rows[k] ? kindTotals(rows[k]!) : null])) as Record<(typeof LIST_KINDS)[number], LabTotals | null>;

test('the board has a row per list type with the winners of that row, and a tie when they are level', () => {
  const board = labBoard(
    results({ reused: [10.9, 10.35, 10.55, 11.65, 8.5], equal: [17.72, 17.73, 17.73, 17.72, 13.2], hot: [21.1, 20.7, 18.6, 21.5, 14.9] }),
    0,
  );
  assert.deepEqual(board.map((r) => r.kind), [...LIST_KINDS]);
  assert.deepEqual(board.map((r) => r.winners), [[1], [0, 1, 2, 3], [2], []]);
  assert.equal(board[3].row, null);
  assert.equal(board[0].name, 'Reused pages');
});

test('the board reads out who wins where, and says honestly when FIFO never does', () => {
  const rows = (r: Parameters<typeof results>[0]) => labBoardSaid(labBoard(results(r), 0));
  assert.equal(rows({ reused: [10.9, 10.35, 10.55, 11.65, 8.5] }), '');
  const said = rows({ reused: [10.9, 10.35, 10.55, 11.65, 8.5], equal: [17.72, 17.73, 17.73, 17.72, 13.2], hot: [21.1, 20.7, 18.6, 21.5, 14.9], loop: [24.2, 24.2, 20, 21, 15.8] });
  assert.match(said, /^No policy wins everywhere\. LRU leads on reused pages; LFU leads on hot pages \+ one-off scans and looping scan\./);
  assert.match(said, /Equally likely is a tie\./);
  assert.match(said, /FIFO never wins on faults here/);
  const fifo = rows({ reused: [9, 10, 10.5, 11, 8], hot: [21.1, 20.7, 18.6, 21.5, 14.9] });
  assert.match(fifo, /FIFO leads on reused pages/);
  assert.doesNotMatch(fifo, /never wins/);
});
