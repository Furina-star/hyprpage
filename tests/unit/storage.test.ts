// Unit test: blocked or broken localStorage must never stop the app.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readStore, writeStore } from '../../src/core/storage.ts';

// Every storage method throws, as in some private windows.
test('storage that throws is ignored', () => {
  const boom = () => {
    throw new Error('blocked');
  };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: boom, setItem: boom }, configurable: true });
  assert.equal(readStore('x'), null);
  assert.doesNotThrow(() => writeStore('x', '1'));
});
