// Unit tests for Predict mode's judging and scoring rules.

import assert from 'node:assert/strict';
import test from 'node:test';
import { framesFull, judge, record, scoreText } from '../../src/core/predict.ts';
import type { Step } from '../../src/core/types.ts';

const miss = { is_hit: false, evicted_from_slot: 1 } as Step;
const free = { is_hit: false, evicted_from_slot: null } as Step;
const hit = { is_hit: true, evicted_from_slot: null } as Step;

// A guess is right only when hit/miss and the evicted frame both match.
test('judge', () => {
  assert.equal(judge(hit, { hit: true, victimSlot: null }), true);
  assert.equal(judge(hit, { hit: false, victimSlot: 0 }), false);
  assert.equal(judge(miss, { hit: false, victimSlot: 1 }), true);
  assert.equal(judge(miss, { hit: false, victimSlot: 2 }), false);
  assert.equal(judge(free, { hit: false, victimSlot: null }), true);
});

// A victim is asked for only when no frame is free.
test('framesFull', () => {
  assert.equal(framesFull([null]), false);
  assert.equal(framesFull([]), false);
});

// The first answer for a step is the one that counts.
test('score', () => {
  const s = new Map<number, boolean>();
  record(s, 1, false);
  record(s, 1, true);
  record(s, 2, true);
  assert.equal(scoreText(s), '1 / 2');
});
