// Times the WebAssembly engine against its JavaScript copy on identical input, after checking both agree.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { belady_scan, compare_all, initSync, simulate, solve_counts } from '../src/pkg/hyprpage_engine.js';
import { beladyScan, compareAll } from './engine.js';

initSync({ module: readFileSync(new URL('../src/pkg/hyprpage_engine_bg.wasm', import.meta.url)) });

// Repeatable pseudo-random reference string (xorshift), so every run measures the same work.
function refString(length, pages, seed = 7) {
  let x = seed;
  return Uint32Array.from({ length }, () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) % pages;
  });
}

// Median time of one call in ms; short calls are timed in batches so the clock can resolve them.
function time(fn) {
  const once = () => {
    const t0 = performance.now();
    fn();
    return performance.now() - t0;
  };
  for (let i = 0; i < 20; i++) fn();
  const batch = Math.max(1, Math.ceil(5 / Math.max(once(), 0.001)));
  const samples = Array.from({ length: 21 }, () => {
    const t0 = performance.now();
    for (let i = 0; i < batch; i++) fn();
    return (performance.now() - t0) / batch;
  });
  return samples.sort((a, b) => a - b)[10];
}

// The engine's own timer is the one field the copy does not have.
const withoutTimer = ({ solve_ms, ...rest }) => rest;

// Frame counts and seeds that exercise every explanation and tie-break.
function checkAgreement() {
  for (let frames = 1; frames <= 7; frames++) {
    for (let seed = 1; seed <= 25; seed++) {
      const refs = refString(64, 10, seed);
      assert.deepStrictEqual(compareAll(frames, refs), withoutTimer(compare_all(frames, refs)));
      assert.deepStrictEqual(beladyScan(refs), belady_scan(refs));
    }
  }
}

checkAgreement();
console.log(`Both engines agree. Node ${process.version}, ${cpus()[0].model}\n`);

const row = (cells) => console.log(`| ${cells.join(' | ')} |`);
const ms = (v) => (v < 1 ? v.toFixed(4) : v.toFixed(2));
row(['work', 'references', 'WebAssembly ms', 'JavaScript ms', 'faster']);
row(['---', '---', '---', '---', '---']);

// One line of the report.
function report(name, length, wasm, js) {
  const [w, j] = [time(wasm), time(js)];
  row([name, length.toLocaleString('en-US'), ms(w), ms(j), w < j ? `WebAssembly ${(j / w).toFixed(1)}x` : `JavaScript ${(w / j).toFixed(1)}x`]);
}

// 64 is the longest input the app accepts; the larger sizes show how each engine scales.
for (const length of [64, 1_000, 5_000]) {
  const refs = refString(length, 10);
  report('four policies with step snapshots', length, () => compare_all(4, refs), () => compareAll(4, refs));
}
for (const length of [64, 100_000, 1_000_000]) {
  const refs = refString(length, 10);
  report('Belady scan (counting only)', length, () => belady_scan(refs), () => beladyScan(refs));
}

// How much of a full solve is the simulation itself, and how much is building the JS objects.
const refs = refString(64, 10);
const inside = Array.from({ length: 2000 }, () => compare_all(4, refs).solve_ms);
const solve = inside.reduce((a, b) => a + b, 0) / inside.length;
const total = time(() => compare_all(4, refs));
console.log(`\n64 references: ${ms(total)} ms per call, of which ${ms(solve)} ms is simulating the four policies.`);

// What the app does on each change: counts for every policy plus one full run, against all four full runs.
const solveRefs = refString(64, 10);
const oldWay = time(() => compare_all(4, solveRefs));
const newWay = time(() => {
  solve_counts(4, solveRefs);
  simulate('fifo', 4, solveRefs);
});
console.log(`app solve at 64 references: ${ms(oldWay)} ms with all four full runs, ${ms(newWay)} ms with counts and one full run (${(oldWay / newWay).toFixed(1)}x).`);
