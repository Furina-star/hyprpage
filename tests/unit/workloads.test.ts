// Saved workloads: reading stored text, editing the list and naming what is on screen.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_APPS } from '../../src/core/apps.ts';
import { PRESETS } from '../../src/core/presets.ts';
import { MAX_NAME, MAX_WORKLOADS, deleteWorkload, parseWorkloads, saveWorkload, shownEntry, type Workload } from '../../src/core/workloads.ts';

const make = (name: string, more: Partial<Workload> = {}): Workload => ({ name, refs: [0, 1, 2], frames: 3, apps: [...DEFAULT_APPS], ...more });
const full = Array.from({ length: MAX_WORKLOADS }, (_, i) => make(`w${i}`));

test('parseWorkloads gives an empty list for missing or broken text', () => {
  for (const text of [null, '{', '{}', 'null', '[1,"a",null]']) assert.deepEqual(parseWorkloads(text), [], String(text));
});

test('parseWorkloads gives a stored entry apps for every page it uses', () => {
  const [entry] = parseWorkloads(JSON.stringify([make('short', { refs: [0, 9], apps: [0, 1] })]));
  assert.equal(entry.apps.length, 10);
  assert.deepEqual(entry.apps.slice(0, 2), [0, 1]);
});

test('parseWorkloads keeps good entries and skips bad ones', () => {
  const stored = [
    make('good'),
    make('frames', { frames: 11 }),
    make('empty', { refs: [] }),
    make('page', { refs: [100] }),
    make('apps', { apps: [1, 1] }),
    make('text', { apps: ['0', '1'] as unknown as number[] }),
    make('x'.repeat(MAX_NAME + 1)),
    make('   '),
    make('good', { frames: 4 }),
  ];
  assert.deepEqual(parseWorkloads(JSON.stringify(stored)), [make('good')]);
  assert.equal(parseWorkloads(JSON.stringify([...full, make('extra')])).length, MAX_WORKLOADS);
});

test('a workload may use 2 to 10 slots', () => {
  const kept = (frames: number) => parseWorkloads(JSON.stringify([make('w', { frames })])).length;
  assert.deepEqual([1, 2, 10, 11].map(kept), [0, 1, 1, 0]);
});

test('saveWorkload trims the name, refuses a blank one and replaces in place', () => {
  assert.deepEqual(saveWorkload([], make('  a  ')), [make('a')]);
  assert.equal(saveWorkload([], make('   ')), 'give the workload a name');
  assert.deepEqual(saveWorkload([make('a'), make('b')], make('a', { frames: 5 })), [make('a', { frames: 5 }), make('b')]);
});

test('saveWorkload stops at twenty names but still replaces', () => {
  assert.equal(saveWorkload(full, make('extra')), 'max 20 saved workloads');
  assert.equal(saveWorkload(full, make('w3', { frames: 4 })).length, MAX_WORKLOADS);
});

test('deleteWorkload removes only the named entry', () => {
  assert.deepEqual(deleteWorkload([make('a'), make('b')], 'a'), [make('b')]);
  assert.deepEqual(deleteWorkload([make('a')], 'zz'), [make('a')]);
});

test('shownEntry names what is on screen', () => {
  const { refs, frames } = PRESETS[0];
  const now = { refs, frames, apps: [...DEFAULT_APPS] };
  assert.equal(shownEntry('class', now, []), 'class');
  assert.equal(shownEntry('class', { ...now, frames: 4 }, []), 'custom');
  const list = [make('a')];
  const same = { refs: [0, 1, 2], frames: 3, apps: [...DEFAULT_APPS] };
  assert.equal(shownEntry('saved:a', { ...same, apps: [1, 0] }, list), 'custom');
  assert.equal(shownEntry('saved:a', same, list), 'saved:a');
  assert.equal(shownEntry('custom', same, list), 'saved:a');
  // The chosen entry wins over an equal one listed earlier.
  assert.equal(shownEntry('saved:b', same, [make('a'), make('b')]), 'saved:b');
});
