// Unit tests for when a page flight plays and how long its parts last.

import assert from 'node:assert/strict';
import test from 'node:test';
import { flightTimes, shouldFly, type Mark } from '../../src/core/flight.ts';

const at = (cursor: number, over: Partial<Mark> = {}): Mark => ({ version: 1, policy: 'fifo', frames: 3, cursor, ...over });

// Only one step forward on the same inputs flies.
test('shouldFly accepts a single forward step', () => {
  assert.equal(shouldFly(at(2), at(3)), true);
  assert.equal(shouldFly(at(0), at(1)), true);
});

// Jumps, resets, repeats, first draws and any changed input stay still.
test('shouldFly rejects everything else', () => {
  assert.equal(shouldFly(null, at(1)), false);
  assert.equal(shouldFly(at(2), at(4)), false);
  assert.equal(shouldFly(at(3), at(2)), false);
  assert.equal(shouldFly(at(3), at(0)), false);
  assert.equal(shouldFly(at(3), at(3)), false);
  assert.equal(shouldFly(at(2), at(3, { version: 2 })), false);
  assert.equal(shouldFly(at(2), at(3, { policy: 'lru' })), false);
  assert.equal(shouldFly(at(2), at(3, { frames: 4 })), false);
});

// The new page starts while the old one is still leaving, and the whole flight stays within 160 to 700 ms.
test('flightTimes overlaps the leave and the arrival inside a bounded total', () => {
  for (const ms of [100, 200, 400, 800, 1600, 4000]) {
    for (const victim of [true, false]) {
      const t = flightTimes(ms, victim);
      assert.equal(t.arriveAt + t.arrive, t.total);
      assert.ok(t.total >= 160 && t.total <= 700);
      assert.ok(t.arrive > 0 && t.arriveAt >= 0 && t.lift >= 0 && t.lift <= t.total);
      if (victim) assert.ok(t.arriveAt < t.lift, 'arrival starts before the old page has landed');
    }
  }
});

// Spot values at the ends and the middle of the speed range.
test('flightTimes follows the step time', () => {
  assert.equal(flightTimes(200, false).total, 160);
  assert.equal(flightTimes(800, true).total, 600);
  assert.equal(flightTimes(4000, true).total, 700);
  assert.deepEqual(flightTimes(800, true), { lift: 360, arriveAt: 180, arrive: 420, total: 600 });
});

// Without a victim only the arrival plays.
test('flightTimes leaves out the lift and the wait without a victim', () => {
  const t = flightTimes(800, false);
  assert.equal(t.lift, 0);
  assert.equal(t.arriveAt, 0);
  assert.equal(t.arrive, t.total);
});
