// Unit test: saved preferences load with defaults, precedence and validation.

import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import test from 'node:test';
import { loadPrefs } from '../../src/core/prefs.ts';
import { cleanTitle } from '../../src/core/title.ts';
import { CATALOG } from '../../src/core/wallpapers.ts';

const env = { urlDefault: null, builtin: 'fifo', prefersLight: false };
// A read function over a plain object instead of localStorage.
const from = (o: Record<string, string>) => (k: string) => o[k] ?? null;

test('empty storage gives the defaults', () => {
  assert.deepEqual(loadPrefs(from({}), env), {
    defaultPolicy: 'fifo',
    switcher: false,
    labels: 'apps',
    theme: 'dark',
    explain: 'plain',
    speedMs: 1200,
    wallpaper: 'ridges',
    distro: 'arch',
    apps: [0, 1, 2, 3, 4, 5, 6, 7],
    palette: 'tokyo',
    tune: {},
    title: '',
    help: null,
    hints: true,
  });
});

test('stored choices win, and the URL beats the stored policy', () => {
  const read = from({
    'hyprpage.default': 'lru',
    'hyprpage.speed': '300',
    'hyprpage.wallpaper': 'wave',
    'hyprpage.distro': 'match',
    'hyprpage.explain': 'tech',
  });
  const p = loadPrefs(read, { ...env, urlDefault: 'mfu' });
  assert.deepEqual([p.defaultPolicy, p.speedMs, p.wallpaper, p.distro, p.explain], ['mfu', 300, 'wave', 'match', 'tech']);
});

test('stored colours load', () => {
  const p = loadPrefs(from({ 'hyprpage.palette': 'nord', 'hyprpage.tune': '{"nord":{"hit":"teal"}}' }), env);
  assert.deepEqual([p.palette, p.tune], ['nord', { nord: { hit: 'teal' } }]);
});

test('unknown stored values fall back', () => {
  const read = from({ 'hyprpage.speed': '9999', 'hyprpage.wallpaper': 'xyz', 'hyprpage.distro': 'gentoo', 'hyprpage.theme': 'blue' });
  const p = loadPrefs(read, { ...env, prefersLight: true });
  assert.deepEqual([p.speedMs, p.wallpaper, p.distro, p.theme], [1200, 'ridges', 'arch', 'light']);
});

// Markup stays text; only control characters, outer spaces and anything past 40 characters go.
test('opening text is trimmed, bounded and plain', () => {
  assert.equal(cleanTitle(null), '');
  assert.equal(cleanTitle('   '), '');
  assert.equal(cleanTitle('  furina os \n'), 'furina os');
  assert.equal(cleanTitle('<b>x</b>'), '<b>x</b>');
  assert.equal(Array.from(cleanTitle('😀'.repeat(100))).length, 40);
});

// The 40 limit cuts between whole characters, never inside an emoji sequence.
test('opening text never splits an emoji sequence', () => {
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}';
  assert.equal(cleanTitle(family.repeat(8)), family.repeat(5));
  assert.equal(cleanTitle('x'.repeat(39) + 'e\u0301'), 'x'.repeat(39));
});

// Every catalog id is accepted, and each picture names its artist, licence and file page.
test('every wallpaper id loads, and pictures are fully credited', () => {
  for (const w of CATALOG) assert.equal(loadPrefs(from({ 'hyprpage.wallpaper': w.id }), env).wallpaper, w.id);
  const pictures = CATALOG.filter((w) => w.source);
  assert.deepEqual(pictures.map((w) => w.id), ['wave', 'rain', 'redfuji', 'snow', 'wheat', 'andes']);
  for (const w of pictures) {
    assert.ok(w.artist && w.year && w.licence, w.id);
    assert.match(w.source!, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, w.id);
    // Full-size pictures are AVIF, thumbnails stay JPEG.
    for (const [dir, ext] of [['', 'avif'], ['thumb/', 'jpg']]) {
      const size = statSync(new URL(`../../src/assets/wallpapers/${dir}${w.id}.${ext}`, import.meta.url)).size;
      assert.ok(size < (dir ? 30_000 : 300_000), `${dir}${w.id} ${size}`);
    }
  }
});

test('the algorithm switcher is off unless stored as on', () => {
  assert.equal(loadPrefs(from({ 'hyprpage.switcher': 'on' }), env).switcher, true);
  for (const bad of ['off', '1', 'true', 'ON', '']) assert.equal(loadPrefs(from({ 'hyprpage.switcher': bad }), env).switcher, false, bad);
});

test('a bad stored or URL main algorithm falls back to the built-in FIFO', () => {
  assert.equal(loadPrefs(from({ 'hyprpage.default': 'clock' }), { ...env, urlDefault: 'nope' }).defaultPolicy, 'fifo');
  assert.equal(loadPrefs(from({ 'hyprpage.default': 'lru' }), { ...env, urlDefault: 'nope' }).defaultPolicy, 'lru');
});

test('the help level and term hints load with validation', () => {
  assert.equal(loadPrefs(from({ 'hyprpage.help': 'algo' }), env).help, 'algo');
  assert.equal(loadPrefs(from({ 'hyprpage.guideSeen': '1' }), env).help, 'skip');
  const junk = loadPrefs(from({ 'hyprpage.help': '{', 'hyprpage.hints': 'banana' }), env);
  assert.equal(junk.help, null);
  assert.equal(junk.hints, true);
  assert.equal(loadPrefs(from({ 'hyprpage.hints': 'off' }), env).hints, false);
});
