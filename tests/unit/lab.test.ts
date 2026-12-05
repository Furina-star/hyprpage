// Unit test: the Lab's averages, tie marking and the run/stop controller with a fake worker.
import assert from 'node:assert/strict';
import test from 'node:test';
import { averages, batchFor, faultCounts, fewestFaults, raceSeries, bestCells, lab, labFrames, labHeadline, labOrder, progress, startLab, stopLab } from '../../src/core/lab.ts';
import type { LabMessage, LabTotals, LabWorker } from '../../src/core/lab.ts';

// A worker that only records whether it was terminated; the test sends its messages.
function fake() {
  const w = { onmessage: null, onerror: null, dead: false, terminate: () => (w.dead = true) } as LabWorker & { dead: boolean };
  return w;
}
const send = (w: LabWorker, data: LabMessage) => w.onmessage!({ data });
const totals = (lists: number, target = 100): LabTotals => ({ lists, target, faults: [[lists * 2, 0, 0, 0, 0]], belady: 0, example: null });

test('averages divide the sums by the number of lists', () => {
  assert.deepEqual(averages({ ...totals(4), faults: [[10, 8, 8, 12, 6]] }), [[2.5, 2, 2, 3, 1.5]]);
});

test('policies within 0.2% of the best are marked, OPT never', () => {
  assert.deepEqual(bestCells([10.02, 10, 10.021, 11, 8]), [true, true, false, false, false]);
});

test('a run finishes when both list types reach the target', () => {
  const w = fake();
  let updates = 0;
  let time = 1000;
  startLab(() => w, () => updates++, () => time);
  assert.equal(lab.status, 'running');
  send(w, { kind: 'reused', totals: totals(100) });
  assert.equal(lab.status, 'running');
  assert.deepEqual(progress(), { lists: 0, target: 100 });
  time = 3500;
  send(w, { kind: 'equal', totals: totals(100) });
  assert.equal(lab.status, 'done');
  assert.equal(lab.ms, 2500);
  assert.equal(w.dead, true);
  assert.ok(updates >= 3);
});

test('stop keeps partial results and ignores late messages; run starts again from zero', () => {
  const w = fake();
  startLab(() => w, () => {});
  send(w, { kind: 'reused', totals: totals(10) });
  stopLab();
  assert.equal(lab.status, 'stopped');
  assert.equal(w.dead, true);
  send(w, { kind: 'reused', totals: totals(20) });
  assert.equal(lab.totals.reused!.lists, 10);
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

test('batches start at one list and double until they reach a thousand', () => {
  assert.deepEqual([0, 1, 2, 4, 8, 512, 1024, 50_000].map(batchFor), [1, 1, 2, 4, 8, 512, 1000, 1000]);
});

test('every message adds one point per list type, and a new run clears them', () => {
  const w = fake();
  startLab(() => w, () => {});
  const more = (lists: number): LabTotals => ({ ...totals(lists, 100), faults: [[lists * 2, lists, 0, 0, 0], [lists, 0, 0, 0, 0]] });
  send(w, { kind: 'reused', totals: more(1) });
  send(w, { kind: 'reused', totals: more(2) });
  send(w, { kind: 'equal', totals: more(4) });
  assert.deepEqual(lab.history.reused.map((p) => p.lists), [1, 2]);
  assert.deepEqual(lab.history.equal.map((p) => p.lists), [4]);
  startLab(() => fake(), () => {});
  assert.deepEqual(lab.history, { reused: [], equal: [] });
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
