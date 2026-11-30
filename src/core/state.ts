// App state and the Rust/WASM solve step; no DOM access.

import { belady_scan, compare_all } from '../pkg/hyprpage_engine.js';
import { DEFAULT_APPS } from './apps';
import type { PaletteId, Tune } from './colours';
import type { BeladyReport, CompareAll, ExplainMode, Labels, PolicyId, Simulation, Step, Theme, TraceTab, ViewId, DistroChoice, WallpaperId } from './types';
import type { Workload } from './workloads';

export interface AppState {
  policy: PolicyId;
  defaultPolicy: PolicyId;
  frames: number;
  refs: number[];
  // The chosen menu entry; the menu shows Custom once the screen no longer matches it.
  preset: string;
  refsError: string | null;
  saved: Workload[];
  saveError: string | null;
  // Name waiting for a second press on delete.
  confirmDelete: string | null;
  sims: Record<PolicyId, Simulation> | null;
  hitPrefix: Record<PolicyId, Uint16Array> | null;
  // Misses of the theoretical optimal policy on the same input.
  optimalMisses: number;
  solveMs: number;
  cursor: number;
  playing: boolean;
  speedMs: number;
  labels: Labels;
  explain: ExplainMode;
  trace: TraceTab;
  theme: Theme;
  wallpaper: WallpaperId;
  distro: DistroChoice;
  apps: number[];
  // Pages that got an app from the last list; the note under the top rows names them.
  added: number[];
  palette: PaletteId;
  tune: Tune;
  title: string;
  belady: BeladyReport | null;
  beladyOpen: boolean;
  view: ViewId;
  editing: boolean;
  // Predict mode: steps up to `revealed` have been shown and may be revisited.
  predict: boolean;
  score: Map<number, boolean>;
  pendingMiss: boolean;
  revealed: number;
  // Bumped by every solve, so views know when to rebuild.
  version: number;
}

export const state: AppState = {
  policy: 'fifo',
  defaultPolicy: 'fifo',
  frames: 3,
  refs: [],
  preset: 'class',
  refsError: null,
  saved: [],
  saveError: null,
  confirmDelete: null,
  sims: null,
  hitPrefix: null,
  optimalMisses: 0,
  solveMs: 0,
  cursor: 0,
  playing: false,
  speedMs: 800,
  labels: 'apps',
  explain: 'plain',
  trace: 'matrix',
  theme: 'dark',
  wallpaper: 'ridges',
  distro: 'arch',
  apps: [...DEFAULT_APPS],
  added: [],
  palette: 'tokyo',
  tune: {},
  title: '',
  belady: null,
  beladyOpen: false,
  view: 'simulate',
  editing: false,
  predict: false,
  score: new Map(),
  pendingMiss: false,
  revealed: 0,
  version: 0,
};

// FIFO faults for 1..8 frames, computed only while the scanner is open.
export function scanBelady(): void {
  state.belady = state.beladyOpen ? (belady_scan(Uint32Array.from(state.refs)) as BeladyReport) : null;
}

// Re-run all four policies in Rust; stepping afterwards is pure array lookup.
export function solve(): void {
  // Timed from outside, so the status bar includes handing the results back to JavaScript.
  const t0 = performance.now();
  const out = compare_all(state.frames, Uint32Array.from(state.refs)) as CompareAll;
  state.solveMs = performance.now() - t0;
  const sims = {} as Record<PolicyId, Simulation>;
  const prefix = {} as Record<PolicyId, Uint16Array>;
  for (const s of out.results) {
    sims[s.policy] = s;
    const pre = new Uint16Array(s.steps.length + 1);
    s.steps.forEach((st, i) => (pre[i + 1] = pre[i] + (st.is_hit ? 1 : 0)));
    prefix[s.policy] = pre;
  }
  state.sims = sims;
  state.hitPrefix = prefix;
  state.optimalMisses = out.optimal_misses;
  state.cursor = Math.min(state.cursor, state.refs.length);
  state.version++;
  scanBelady();
}

// Run of the selected policy.
export function currentSim(): Simulation {
  return state.sims![state.policy];
}

// Step shown at the cursor, or null before the first request.
export function currentStep(): Step | null {
  return state.cursor > 0 ? currentSim().steps[state.cursor - 1] : null;
}
