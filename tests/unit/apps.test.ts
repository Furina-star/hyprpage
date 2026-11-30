// Unit test: the app catalog, the page-to-app choice and the random helpers.

import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOG, DEFAULT_APPS, addPage, addedNote, appName, appNote, appOf, assignApp, coverPages, parseApps, randomRefs, removePage, shuffleApps, useApps } from '../../src/core/apps.ts';
import { pageLabel, spokenName } from '../../src/core/presets.ts';

test('the catalog holds sixteen distinct apps', () => {
  assert.equal(new Set(CATALOG).size, 16);
  assert.deepEqual([...DEFAULT_APPS], [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('parseApps keeps a valid choice and rejects the rest', () => {
  assert.deepEqual(parseApps('8,1,2,3,4,5,6,7'), [8, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(parseApps('3,9'), [3, 9]);
  assert.deepEqual(parseApps(CATALOG.map((_, i) => i).join(',')).length, 16);
  for (const bad of [null, '', '1', '0,0,2,3,4,5,6,7', '16,1,2,3,4,5,6,7', 'a,1,2,3,4,5,6,7', ',1,2,3,4,5,6,7'])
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

test('pages are added and removed at the end, between 2 and 16', () => {
  assert.deepEqual(addPage(DEFAULT_APPS), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  // The first unused app is taken, not the next number.
  assert.deepEqual(addPage([1, 2]), [1, 2, 0]);
  assert.equal(addPage(CATALOG.map((_, i) => i)).length, 16);
  assert.deepEqual(removePage(DEFAULT_APPS), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(removePage([5, 6]), [5, 6]);
});

test('shuffle, random list and the note follow the page count', () => {
  const three = shuffleApps([0, 1, 2], () => 0);
  assert.equal(new Set(three).size, 3);
  assert.notDeepEqual(three, [0, 1, 2]);
  useApps([0, 1, 2]);
  assert.deepEqual(randomRefs(() => 0.999), Array(12).fill(2));
  assert.equal(appNote([0, 3]), 'Page 3 has no app. Apps cover pages 0 to 2, so it runs as a plain page.');
  useApps(DEFAULT_APPS);
});

test('coverPages adds apps up to the highest page, at most sixteen', () => {
  const ten = coverPages(DEFAULT_APPS, [0, 9]);
  assert.equal(ten.length, 10);
  assert.deepEqual(ten.slice(0, 8), [...DEFAULT_APPS]);
  assert.equal(coverPages(DEFAULT_APPS, [0, 7]), DEFAULT_APPS);
  const full = coverPages(DEFAULT_APPS, [0, 40]);
  assert.equal(full.length, 16);
  assert.equal(new Set(full).size, 16);
});

test('addedNote names the pages that got an app', () => {
  assert.equal(addedNote([]), '');
  assert.equal(addedNote([8]), 'Added an app for page 8.');
  assert.equal(addedNote([8, 9]), 'Added apps for pages 8 to 9.');
});
