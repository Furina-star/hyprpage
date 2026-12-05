// Unit test: every borrowed palette and picture is credited in the documents.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PALETTES } from '../../src/core/colours.ts';
import { CATALOG } from '../../src/core/wallpapers.ts';

const doc = readFileSync(new URL('../../THIRD-PARTY.md', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');

test('THIRD-PARTY.md and README credit every palette', () => {
  for (const p of PALETTES) {
    for (const part of [p.name, p.source, p.holder]) assert.ok(doc.includes(part), `${p.id}: ${part}`);
    assert.ok(readme.includes(p.source), `README ${p.id}`);
  }
});

// The light Tokyo theme comes from another project, under a different licence.
test('the Tokyo Day light theme is credited with its licence', () => {
  for (const part of ['https://github.com/folke/tokyonight.nvim', 'Apache License', 'Version 2.0, January 2004'])
    assert.ok(doc.includes(part), part);
  assert.ok(readme.includes('https://github.com/folke/tokyonight.nvim'), 'README');
});

test('THIRD-PARTY.md and README credit every picture', () => {
  for (const w of CATALOG.filter((w) => w.source)) {
    for (const part of [w.source!, w.artist!, w.licence!, `${w.id}.avif`]) assert.ok(doc.includes(part), `${w.id}: ${part}`);
    assert.ok(readme.includes(w.source!), `README ${w.id}`);
  }
});

// Typos and a wrong blanket licence claim in the README credits.
test('README credits are well formed', () => {
  assert.ok(!readme.includes('Inc..'), 'double period');
  assert.ok(!readme.includes('(CC0 (The Met))'), 'nested brackets');
  assert.ok(readme.includes('Colour palettes, MIT unless noted'), 'licence heading');
});
