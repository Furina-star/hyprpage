// Analyze view: final totals, effective access time, thrashing, Belady scanner and the policy scoreboard.

import { eat_demand, eat_tlb } from '../pkg/hyprpage_engine.js';
import { pct } from '../core/export';
import { POLICIES, orderedPolicies, scopeLabel, upper } from '../core/presets';
import { currentSim, state } from '../core/state';
import { $, bar, keepFocus, pressed, setText } from './dom';

export const EAT_INPUTS = ['ma', 'tpf', 'alpha', 'ttlb', 'tmem'];

let shownKey = '';

// Read a numeric input, falling back when blank or invalid.
function num(id: string, fallback: number): number {
  const raw = $<HTMLInputElement>(id).value.trim();
  const v = Number(raw);
  return raw !== '' && Number.isFinite(v) && v >= 0 ? v : fallback;
}

// Effective access time with demand paging, plus the TLB variant.
function renderEat(missRatio: number): void {
  const ma = num('ma', 200);
  const ns = eat_demand(missRatio, ma, num('tpf', 8));
  $('kEat').textContent = ns >= 1e6 ? `${(ns / 1e6).toFixed(3)} ms` : `${ns.toFixed(1)} ns`;
  // With no access time there is nothing to compare against.
  const slower = ma > 0 ? ` · ${(ns / ma).toFixed(0)}× slower than ma` : '';
  $('kEatSub').textContent = `p=${missRatio.toFixed(3)}${slower}`;
  const tlb = eat_tlb(Math.min(1, num('alpha', 0.8)), num('ttlb', 20), num('tmem', 100));
  $('kTlb').textContent = `EAT_tlb = ${tlb.toFixed(2)} ns`;
}

// FIFO faults per frame count, shown while the scanner is open.
function renderBelady(): void {
  const b = state.belady;
  pressed(document.querySelector('[data-action="belady"]')!, state.beladyOpen);
  // A closing scan keeps its rows, so it folds from its full height.
  $('belady').hidden = !b;
  if (!b) return;
  const max = Math.max(1, ...b.faults.map((f) => f.faults));
  const bad = new Set(b.anomalies.map((a) => a.to));
  const verdict = b.detected
    ? `▲ anomaly: ${b.anomalies.map((a) => `${a.from}→${a.to} (${a.faults_from}→${a.faults_to})`).join(', ')}`
    : '✓ no anomaly in FIFO 1..8';
  $('belady').innerHTML =
    `<div class="${b.detected ? 'warn' : 'ok'}">${verdict}</div>` +
    b.faults
      .map(
        (f) =>
          `<div class="brow${bad.has(f.frames) ? ' bad' : ''}"><span>f=${f.frames}</span><span class="blk">${bar(f.faults / max, 12)}</span><span>${f.faults}</span></div>`,
      )
      .join('');
}

// Final faults per policy on the same references and frames, against the optimal baseline.
function renderScore(): void {
  const { counts, optimalMisses: opt, refs } = state.solved!;
  const n = refs.length || 1;
  const main = state.defaultPolicy;
  const best = Math.min(...POLICIES.map((p) => counts[p].misses));
  const tied = POLICIES.every((p) => counts[p].misses === best);
  setText($('scoreTitle'), `${upper(main)} (main) against the others`);
  const rows = orderedPolicies(main).map((p) => {
    const s = counts[p];
    const lowest = !tied && s.misses === best;
    const cls = `${p === main ? ' main' : ''}${state.switcher && p === state.policy ? ' active' : ''}${lowest ? ' best' : ''}`;
    // Rows pick the algorithm only while the switcher is on; otherwise they are plain text.
    const open = state.switcher ? `<button class="btn srow${cls}" data-action="policy" data-v="${p}">` : `<div class="btn srow plain${cls}">`;
    return (
      open +
      `<span class="sname">${upper(p)}</span>` +
      `<span class="blk">${bar(s.misses / n, 20)}</span>` +
      `<span class="scount">${s.misses}M/${s.hits}H</span>` +
      `<span class="sover">+${s.misses - opt} over OPT</span>` +
      `<span class="sbest">${tied ? 'all tied' : lowest ? '◆ lowest' : ''}</span>${state.switcher ? '</button>' : '</div>'}`
    );
  }).join('');
  // A plain line, not a button: OPT needs the future, so it cannot be run as a policy.
  const hits = refs.length - opt;
  keepFocus($('score'), () => {
    $('score').innerHTML = `${rows}<div class="orow">OPT ${opt}M/${hits}H · theoretical best</div>`;
  });
}

// Draw final totals, scoreboard, access times and Belady results.
export function renderAnalyze(): void {
  // Nothing here follows the cursor, so a step must not redo it.
  const key = [state.version, state.policy, state.defaultPolicy, state.switcher, state.beladyOpen, ...EAT_INPUTS.map((id) => $<HTMLInputElement>(id).value)].join('|');
  if (key === shownKey) return;
  shownKey = key;
  const sim = currentSim();
  const n = sim.reference.length;
  $('analyzeScope').textContent = scopeLabel(sim.policy, n);
  $('kHits').textContent = String(sim.hits);
  $('kMiss').textContent = String(sim.misses);
  $('kHitBar').textContent = bar(sim.hit_ratio);
  $('kMissBar').textContent = bar(sim.miss_ratio);
  $('kHitSub').textContent = `hit ratio ${pct(sim.hit_ratio)}`;
  $('kMissSub').textContent = `miss ratio ${pct(sim.miss_ratio)}`;
  const badge = $('kThrash');
  badge.textContent = sim.thrashing ? 'THRASHING' : 'STABLE';
  badge.className = `badge ${sim.thrashing ? 'bad' : 'good'}`;
  $('kThrashSub').textContent = `miss ratio ${pct(sim.miss_ratio)} ${sim.miss_ratio >= 0.75 ? '≥' : '<'} 75% · ${n} refs / ${sim.frame_count} frames`;
  renderEat(sim.miss_ratio);
  renderBelady();
  renderScore();
}
