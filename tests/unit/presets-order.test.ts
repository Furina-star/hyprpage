// Unit test: which policy the app shows when the algorithm switcher is on or off.
import assert from 'node:assert/strict';
import test from 'node:test';
import { activePolicy } from '../../src/core/prefs.ts';
import { orderedPolicies, scopeLabel } from '../../src/core/presets.ts';

test('with the switcher off, the main algorithm is shown whatever was picked', () => {
  assert.equal(activePolicy({ defaultPolicy: 'fifo', switcher: false, policy: 'lru' }), 'fifo');
  assert.equal(activePolicy({ defaultPolicy: 'lfu', switcher: false, policy: 'lfu' }), 'lfu');
});

test('with the switcher on, the picked policy is shown', () => {
  assert.equal(activePolicy({ defaultPolicy: 'fifo', switcher: true, policy: 'mfu' }), 'mfu');
});

test('the main algorithm is listed first and the rest keep their order', () => {
  assert.deepEqual(orderedPolicies('fifo'), ['fifo', 'lru', 'lfu', 'mfu']);
  assert.deepEqual(orderedPolicies('lru'), ['lru', 'fifo', 'lfu', 'mfu']);
  assert.deepEqual(orderedPolicies('mfu'), ['mfu', 'fifo', 'lru', 'lfu']);
});

test('the Analyze heading names the algorithm its totals belong to', () => {
  assert.equal(scopeLabel('fifo', 12), 'FIFO · final, after all 12 requests');
  assert.equal(scopeLabel('lru', 1), 'LRU · final, after all 1 request');
});
