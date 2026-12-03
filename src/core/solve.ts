// Solve step: cheap counts for every policy now, full step lists built per policy on first use.

import { simulate, solve_counts } from '../pkg/hyprpage_engine.js';
import type { PolicyCounts, PolicyId, Simulation, SolveCounts } from './types';

export interface Solved {
  frames: number;
  refs: Uint32Array;
  counts: Record<PolicyId, PolicyCounts>;
  optimalMisses: number;
  // Time inside the engine call, handed-back results included.
  solveMs: number;
  // Full runs built so far; a new solve starts with an empty cache.
  sims: Partial<Record<PolicyId, Simulation>>;
}

// Count every policy, then build only the full run of `first`.
export function solveAll(frames: number, refs: number[], first: PolicyId): Solved {
  const input = Uint32Array.from(refs);
  const t0 = performance.now();
  const out = solve_counts(frames, input) as SolveCounts;
  const counts = {} as Record<PolicyId, PolicyCounts>;
  for (const c of out.counts) counts[c.policy] = c;
  const solved: Solved = { frames, refs: input, counts, optimalMisses: out.optimal_misses, solveMs: 0, sims: {} };
  simFor(solved, first);
  // Timed from outside in one pair of readings, so the status bar includes handing the results back
  // and the first full run.
  solved.solveMs = performance.now() - t0;
  return solved;
}

// Full run of one policy, built the first time it is asked for.
export function simFor(solved: Solved, policy: PolicyId): Simulation {
  return (solved.sims[policy] ??= simulate(policy, solved.frames, solved.refs) as Simulation);
}
