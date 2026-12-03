// Unit test: which policy the app shows when the algorithm switcher is on or off.
import assert from 'node:assert/strict';
import test from 'node:test';
import { activePolicy } from '../../src/core/prefs.ts';

test('with the switcher off, the main algorithm is shown whatever was picked', () => {
  assert.equal(activePolicy({ defaultPolicy: 'fifo', switcher: false, policy: 'lru' }), 'fifo');
  assert.equal(activePolicy({ defaultPolicy: 'lfu', switcher: false, policy: 'lfu' }), 'lfu');
});

test('with the switcher on, the picked policy is shown', () => {
  assert.equal(activePolicy({ defaultPolicy: 'fifo', switcher: true, policy: 'mfu' }), 'mfu');
});
