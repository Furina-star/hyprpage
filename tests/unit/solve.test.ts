// Unit test: cheap counts for every policy, and full runs built only when a policy is asked for.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compare_all, initSync } from '../../src/pkg/hyprpage_engine.js';
import { simFor, solveAll } from '../../src/core/solve.ts';
import type { CompareAll, PolicyId } from '../../src/core/types.ts';

initSync({ module: readFileSync(new URL('../../src/pkg/hyprpage_engine_bg.wasm', import.meta.url)) });

const CLASS = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3];
const ALL: PolicyId[] = ['fifo', 'lru', 'lfu', 'mfu'];

test('a lazily built run equals the one compare_all builds up front', () => {
  for (const frames of [2, 3, 6]) {
    const eager = compare_all(frames, Uint32Array.from(CLASS)) as CompareAll;
    const solved = solveAll(frames, CLASS, 'lru');
    for (const p of ALL) assert.deepEqual(simFor(solved, p), eager.results.find((r) => r.policy === p));
  }
});

test('only the selected policy is built when solving', () => {
  const solved = solveAll(3, CLASS, 'lfu');
  assert.deepEqual(Object.keys(solved.sims), ['lfu']);
  simFor(solved, 'fifo');
  assert.deepEqual(Object.keys(solved.sims).sort(), ['fifo', 'lfu']);
});

test('counts and OPT match the full runs', () => {
  const eager = compare_all(3, Uint32Array.from(CLASS)) as CompareAll;
  const solved = solveAll(3, CLASS, 'fifo');
  assert.equal(solved.optimalMisses, eager.optimal_misses);
  for (const r of eager.results) {
    const c = solved.counts[r.policy];
    assert.deepEqual([c.hits, c.misses, c.thrashing], [r.hits, r.misses, r.thrashing]);
    assert.equal(c.hit_prefix.length, CLASS.length + 1);
    assert.equal(c.hit_prefix[CLASS.length], r.hits);
  }
});

test('a new solve starts with an empty cache, so stale steps never show', () => {
  const first = solveAll(3, CLASS, 'fifo');
  simFor(first, 'lru');
  const second = solveAll(4, [1, 2, 3], 'fifo');
  assert.deepEqual(Object.keys(second.sims), ['fifo']);
  assert.equal(simFor(second, 'lru').frame_count, 4);
  assert.deepEqual(simFor(second, 'lru').reference, [1, 2, 3]);
});

test('an empty list solves to zero counts', () => {
  const solved = solveAll(3, [], 'fifo');
  assert.deepEqual([solved.counts.fifo.hits, solved.counts.fifo.misses, solved.optimalMisses], [0, 0, 0]);
  assert.deepEqual(solved.counts.lru.hit_prefix, [0]);
  assert.equal(simFor(solved, 'mfu').steps.length, 0);
});
