// Unit test: the palette choices and the colours the stylesheets give them.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACCENTS, PALETTES, ROLES, nextPalette, parsePalette, parseTune, resolveRoles, tuneRole } from '../../src/core/colours.ts';

const css = (name: string) => readFileSync(new URL(`../../src/styles/${name}`, import.meta.url), 'utf8');

// Custom properties declared in the first block whose selector list starts with `selector`.
function block(sheet: string, selector: string): Record<string, string> {
  const at = sheet.indexOf(`\n${selector}`);
  assert.ok(at >= 0, `missing ${selector}`);
  const body = sheet.slice(sheet.indexOf('{', at) + 1, sheet.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

// WCAG relative luminance and contrast of two #rrggbb colours.
const lum = (hex: string) => {
  assert.match(hex, /^#[0-9a-f]{6}$/);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('eleven palettes, Tokyo Night first with the colours of today', () => {
  assert.deepEqual(PALETTES.map((p) => p.id), ['tokyo', 'catppuccin', 'gruvbox', 'nord', 'rosepine', 'dracula', 'everforest', 'kanagawa', 'solarized', 'one', 'flexoki']);
  assert.deepEqual(resolveRoles('tokyo', {}), { primary: 'blue', secondary: 'cyan', hit: 'green', miss: 'red' });
  for (const p of PALETTES) for (const role of ROLES) assert.ok(ACCENTS.includes(p.roles[role]), `${p.id} ${role}`);
});

test('parsePalette keeps a known palette and rejects the rest', () => {
  assert.equal(parsePalette('nord'), 'nord');
  for (const bad of [null, '', 'monokai']) assert.equal(parsePalette(bad), 'tokyo');
});

test('parseTune keeps valid choices only', () => {
  assert.deepEqual(parseTune('{"nord":{"primary":"orange"}}'), { nord: { primary: 'orange' } });
  assert.deepEqual(parseTune('{"nord":{"primary":"mud","hit":"teal","halo":"red"},"x":{"hit":"red"}}'), { nord: { hit: 'teal' } });
  for (const bad of [null, '', '{', 'null', '[]', '7', '{"nord":null}']) assert.deepEqual(parseTune(bad), {}, String(bad));
});

test('fine-tuning is per palette and picking the default forgets it', () => {
  const tuned = tuneRole({}, 'nord', 'primary', 'orange');
  assert.equal(resolveRoles('nord', tuned).primary, 'orange');
  assert.equal(resolveRoles('tokyo', tuned).primary, 'blue');
  const nord = PALETTES.find((p) => p.id === 'nord')!;
  assert.deepEqual(tuneRole(tuned, 'nord', 'primary', nord.roles.primary), {});
});

test('nextPalette cycles through all of them', () => {
  assert.equal(nextPalette('tokyo'), 'catppuccin');
  assert.equal(nextPalette('rosepine'), 'dracula');
  assert.equal(nextPalette('flexoki'), 'tokyo');
});

test('every palette names its source and copyright holder', () => {
  for (const p of PALETTES) {
    assert.match(p.source, /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/, p.id);
    assert.ok(p.holder.length > 5, p.id);
  }
});

test('every palette defines every colour in both themes, readable on its background', () => {
  const tokens = css('tokens.css');
  const sheet = css('palettes.css');
  const names = ['--bg', '--bg-hl', '--fg', '--fg-dim', '--muted', '--chrome', '--on-accent', ...ACCENTS.map((a) => `--a-${a}`)];
  for (const { id } of PALETTES) {
    for (const light of [false, true]) {
      const found =
        id === 'tokyo'
          ? block(tokens, light ? "[data-theme='light']" : ':root,')
          : block(sheet, `:root[data-palette='${id}']${light ? "[data-theme='light']" : ' '}`);
      const label = `${id} ${light ? 'light' : 'dark'}`;
      for (const name of names) assert.ok(found[name], `${label} lacks ${name}`);
      for (const name of ['--fg', ...ACCENTS.map((a) => `--a-${a}`)])
        assert.ok(contrast(found[name], found['--bg']) >= 3, `${label} ${name} ${contrast(found[name], found['--bg']).toFixed(2)}`);
      assert.equal(new Set(ACCENTS.map((a) => found[`--a-${a}`])).size, 8, `${label} repeats an accent`);
    }
  }
});

// `share` of colour `a` over colour `b`, like color-mix() in the stylesheets.
const mix = (a: string, b: string, share: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('');

test('coloured text reads on every fill it can sit on', () => {
  const tokens = css('tokens.css');
  const sheet = css('palettes.css');
  // How much of its colour a derived fill in tokens.css carries.
  const share = (name: string) => {
    const found = tokens.match(new RegExp(`${name}: color-mix\\(in srgb, var\\(--[\\w-]+\\) (\\d+)%`));
    assert.ok(found, `missing ${name}`);
    return Number(found[1]) / 100;
  };
  const ownShare = Math.max(...['hit', 'miss', 'loaded', 'next', 'on'].map((t) => share(`--tint-${t}`)));
  const faint: string[] = [];
  for (const { id } of PALETTES) {
    for (const light of [false, true]) {
      const found =
        id === 'tokyo'
          ? block(tokens, light ? "[data-theme='light']" : ':root,')
          : block(sheet, `:root[data-palette='${id}']${light ? "[data-theme='light']" : ' '}`);
      const [bg, fg] = [found['--bg'], found['--fg']];
      for (const name of ACCENTS) {
        const colour = found[`--a-${name}`];
        const fills: [string, string][] = [
          ['background', bg],
          ['chrome', found['--chrome']],
          ['panel', mix(fg, bg, share('--panel'))],
          ['control', mix(fg, bg, share('--control'))],
          ['own tint', mix(colour, bg, ownShare)],
          // The active row is tinted with the primary role, which can be any accent.
          ...ACCENTS.map((a): [string, string] => [`active ${a}`, mix(found[`--a-${a}`], bg, share('--tint-on'))]),
        ];
        const [fill, worst] = fills.map(([f, hex]): [string, number] => [f, contrast(colour, hex)]).sort((x, y) => x[1] - y[1])[0];
        if (worst < 3) faint.push(`${id} ${light ? 'light' : 'dark'} ${name} ${worst.toFixed(2)} on ${fill}`);
      }
    }
  }
  assert.deepEqual(faint, []);
});

test('the default theme keeps its colours, light blue one step darker', () => {
  const dark = block(css('tokens.css'), ':root,');
  const light = block(css('tokens.css'), "[data-theme='light']");
  assert.deepEqual(
    [dark['--a-blue'], dark['--a-cyan'], dark['--a-green'], dark['--a-red'], light['--a-blue'], light['--a-red']],
    ['#7aa2f7', '#7dcfff', '#9ece6a', '#f7768e', '#2b74d9', '#c4214f'],
  );
});
