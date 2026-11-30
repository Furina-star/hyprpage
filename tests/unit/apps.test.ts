// Unit test: the app catalog, the page-to-app choice and the random helpers.

import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOG, DEFAULT_APPS, appName, appNote, appOf, assignApp, parseApps, randomRefs, shuffleApps, useApps } from '../../src/core/apps.ts';
import { pageLabel, spokenName } from '../../src/core/presets.ts';

test('the catalog holds sixteen distinct apps', () => {
  assert.equal(new Set(CATALOG).size, 16);
  assert.deepEqual([...DEFAULT_APPS], [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('parseApps keeps a valid choice and rejects the rest', () => {
  assert.deepEqual(parseApps('8,1,2,3,4,5,6,7'), [8, 1, 2, 3, 4, 5, 6, 7]);
  for (const bad of [null, '', '1,2', '0,0,2,3,4,5,6,7', '16,1,2,3,4,5,6,7', 'a,1,2,3,4,5,6,7', ',1,2,3,4,5,6,7'])
    assert.deepEqual(parseApps(bad), [...DEFAULT_APPS], String(bad));
});

test('assignApp swaps when the app is already used', () => {
  assert.deepEqual(assignApp(DEFAULT_APPS, 0, 2), [2, 1, 0, 3, 4, 5, 6, 7]);
  assert.deepEqual(assignApp(DEFAULT_APPS, 0, 9), [9, 1, 2, 3, 4, 5, 6, 7]);
});

test('shuffleApps gives eight distinct apps that differ from before', () => {
  for (const rand of [() => 0, () => 0.999, Math.random]) {
    const next = shuffleApps(DEFAULT_APPS, rand);
    assert.equal(new Set(next).size, 8);
    assert.ok(next.every((a) => a >= 0 && a < CATALOG.length));
    assert.notDeepEqual(next, [...DEFAULT_APPS]);
  }
});

test('randomRefs makes 12 requests from pages 0 to 7', () => {
  assert.deepEqual(randomRefs(() => 0), Array(12).fill(0));
  assert.deepEqual(randomRefs(() => 0.999), Array(12).fill(7));
});

test('names follow the current choice', () => {
  useApps(assignApp(DEFAULT_APPS, 0, 9));
  assert.equal(appName(0), 'chromium');
  assert.equal(appOf(0), 9);
  assert.equal(appName(12), 'page 12');
  assert.equal(appOf(12), -1);
  useApps(DEFAULT_APPS);
  assert.equal(appName(0), 'kitty');
});

test('a page without an app is never given a made-up name', () => {
  useApps(DEFAULT_APPS);
  assert.equal(pageLabel(2, 'apps'), '2:firefox');
  assert.equal(pageLabel(8, 'apps'), '8');
  assert.equal(pageLabel(8, 'raw'), '8');
  assert.equal(spokenName(2, 'apps'), 'firefox (2)');
  assert.equal(spokenName(8, 'apps'), 'page 8');
  assert.equal(spokenName(2, 'raw'), 'page 2');
});

test('appNote names the pages without an app, once each', () => {
  const tail = 'Apps cover pages 0 to 7, so';
  assert.equal(appNote([0, 7, 3]), '');
  assert.equal(appNote([0, 8, 1, 8]), `Page 8 has no app. ${tail} it runs as a plain page.`);
  assert.equal(appNote([12, 8, 12]), `Pages 12 and 8 have no app. ${tail} they run as plain pages.`);
  assert.equal(appNote([8, 9, 10]), `Pages 8, 9 and 10 have no app. ${tail} they run as plain pages.`);
  assert.equal(appNote([8, 9, 10, 11, 12, 13, 14, 15]), `Pages 8, 9, 10, 11, 12 and 3 more have no app. ${tail} they run as plain pages.`);
});
