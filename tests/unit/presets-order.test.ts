// Unit test: the order the algorithms are listed in and the Analyze heading.
import assert from 'node:assert/strict';
import test from 'node:test';
import { orderedPolicies, scopeLabel } from '../../src/core/presets.ts';

test('the main algorithm is listed first and the rest keep their order', () => {
  assert.deepEqual(orderedPolicies('fifo'), ['fifo', 'lru', 'lfu', 'mfu']);
  assert.deepEqual(orderedPolicies('lru'), ['lru', 'fifo', 'lfu', 'mfu']);
  assert.deepEqual(orderedPolicies('mfu'), ['mfu', 'fifo', 'lru', 'lfu']);
});

test('the Analyze heading names the algorithm its totals belong to', () => {
  assert.equal(scopeLabel('fifo', 12), 'FIFO · final, after all 12 requests');
  assert.equal(scopeLabel('lru', 1), 'LRU · final, after all 1 request');
});
