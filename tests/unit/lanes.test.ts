// Unit test: which pages travel on a step, and the pace of the motion.
import assert from 'node:assert/strict';
import test from 'node:test';
import { IN_DELAY_MS, IN_MS, MARK_MS, OUT_MS, fullMs, laneScale, planMoves, shownDisk } from '../../src/core/lanes.ts';
import type { Step } from '../../src/core/types.ts';

const step = (over: Partial<Step>): Step => ({
  step: 1,
  page_ref: 5,
  is_hit: false,
  hit_or_loaded_slot: 1,
  evicted_page: null,
  evicted_from_slot: null,
  frames: [],
  next_evict_slot: null,
  order_queue: [],
  swap_disk: [],
  plain_reason: '',
  tech_reason: '',
  ...over,
});

test('a hit moves nothing', () => {
  assert.deepEqual(planMoves(step({ is_hit: true })), []);
});

test('a fault into a free slot brings the page in from IN', () => {
  assert.deepEqual(planMoves(step({})), [{ page: 5, from: 'in', to: { slot: 1 } }]);
});

test('a replacement sends the victim out first, then brings the new page in', () => {
  const moves = planMoves(step({ evicted_page: 7, evicted_from_slot: 1 }));
  assert.deepEqual(moves, [
    { page: 7, from: { slot: 1 }, to: 'out' },
    { page: 5, from: 'in', to: { slot: 1 } },
  ]);
});

test('full pace by hand, shorter while playing, still played at the fastest speed', () => {
  const moves = planMoves(step({ evicted_page: 7, evicted_from_slot: 1 }));
  assert.equal(fullMs(moves), MARK_MS + Math.max(OUT_MS, IN_DELAY_MS + IN_MS));
  assert.equal(laneScale(moves, Infinity), 1);
  assert.equal(laneScale(moves, 2400), 1);
  const slow = laneScale(moves, 1200);
  assert.ok(slow > 0.35 && slow < 1.1);
  assert.ok(laneScale(moves, 600) > 0);
  // The fastest speed (300 ms a step) squeezes the whole motion into the step instead of dropping it.
  const fast = laneScale(moves, 300);
  assert.ok(fast > 0 && (fullMs(moves) * fast) <= 300);
  assert.equal(laneScale([], 1200), 0);
});

test('a page that was swapped out comes back from OUT, any other from IN', () => {
  assert.equal(planMoves(step({}), [5]).at(-1)?.from, 'swap');
  assert.equal(planMoves(step({}), [4]).at(-1)?.from, 'in');
  assert.equal(planMoves(step({})).at(-1)?.from, 'in');
});

test('OUT keeps the returning page and gains the victim while they fly', () => {
  const miss = step({ evicted_page: 2, evicted_from_slot: 0 });
  assert.deepEqual(shownDisk(miss, [5, 3]), [5, 3, 2]);
  assert.deepEqual(shownDisk(step({}), [5, 3]), [5, 3]);
  assert.deepEqual(shownDisk(step({ is_hit: true }), [5]), [5]);
});
