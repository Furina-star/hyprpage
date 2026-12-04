// Unit test: system detection, logo choice and the fastfetch pane rows.

import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchRows } from '../../src/core/fetch.ts';
import { LOGOS } from '../../src/core/logos.ts';
import { detectSystem, resolveLogo } from '../../src/core/system.ts';
import type { LogoId } from '../../src/core/types';

test('detects the system from the user agent', () => {
  const cases: [string, LogoId][] = [
    ['Mozilla/5.0 (X11; Linux x86_64) Chrome/140', 'tux'],
    ['Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:140.0) Firefox/140.0', 'ubuntu'],
    ['Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:140.0) Firefox/140.0', 'fedora'],
    ['Mozilla/5.0 (Linux; Android 15) Mobile', 'android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'macos'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'macos'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'windows'],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)', 'tux'],
    ['', 'tux'],
  ];
  for (const [ua, id] of cases) assert.equal(detectSystem(ua), id, ua);
});

test('the system is read only for match', () => {
  const read = () => {
    throw new Error('read');
  };
  assert.equal(resolveLogo('debian', 0.5, read), 'debian');
  assert.equal(resolveLogo('random', 0, read), 'arch');
  assert.equal(resolveLogo('random', 0.999, read), 'nixos');
  assert.throws(() => resolveLogo('match', 0, read));
});

test('rows show the step and leave the counts to the status line', () => {
  const rows = Object.fromEntries(fetchRows({ os: 'Arch Linux', wm: 'Hyprland', policy: 'FIFO', frames: 3, cursor: 4, total: 12 }));
  assert.deepEqual([rows.Step, rows.Engine], ['4 / 12', 'Rust/WASM']);
  assert.equal(rows.Hits, undefined);
  assert.equal(rows.Faults, undefined);
});

test('no WM row without a window manager', () => {
  const rows = fetchRows({ os: 'Windows', wm: null, policy: 'LRU', frames: 3, cursor: 0, total: 12 });
  assert.deepEqual(rows.map((r) => r[0]), ['OS', 'Engine', 'Policy', 'Frames', 'Step']);
});

test('every logo has art', () => {
  for (const [id, l] of Object.entries(LOGOS)) assert.ok(l.art.length > 3 && l.name, id);
});
