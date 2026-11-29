// Unit test: blocked or broken localStorage must never stop the app.

import assert from 'node:assert/strict';
import test from 'node:test';
import { KEY, readStore, resetStore, writeStore } from '../../src/core/storage.ts';

// Every storage method throws, as in some private windows.
test('storage that throws is ignored', () => {
  const boom = () => {
    throw new Error('blocked');
  };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: boom, setItem: boom }, configurable: true });
  assert.equal(readStore('x'), null);
  assert.doesNotThrow(() => writeStore('x', '1'));
});

// Reset removes each of the app's keys and nothing else.
test('reset removes every app key', () => {
  const data = new Map(Object.values(KEY).map((k) => [k, '1']));
  data.set('other', '1');
  Object.defineProperty(globalThis, 'localStorage', { value: { removeItem: (k: string) => data.delete(k) }, configurable: true });
  resetStore();
  assert.deepEqual([...data.keys()], ['other']);
});

test('reset with blocked storage does not throw', () => {
  const boom = () => {
    throw new Error('blocked');
  };
  Object.defineProperty(globalThis, 'localStorage', { value: { removeItem: boom }, configurable: true });
  assert.doesNotThrow(() => resetStore());
});
