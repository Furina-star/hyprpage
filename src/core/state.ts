// App state and the Rust/WASM solve step; no DOM access.

import { belady_scan } from '../pkg/hyprpage_engine.js';
import { DEFAULT_APPS } from './apps';
import type { PaletteId, Tune } from './colours';
import type { HelpLevel } from './help';
import type { BeladyReport, ExplainMode, Labels, PolicyId, Simulation, Step, Theme, TraceTab, ViewId, DistroChoice, WallpaperId } from './types';
import { simFor, solveAll } from './solve';
import type { Solved } from './solve';
import type { Workload } from './workloads';

export interface AppState {
  policy: PolicyId;
  // The main algorithm; Simulate and Table follow it unless the switcher is on.
  defaultPolicy: PolicyId;
  switcher: boolean;
  frames: number;
  refs: number[];
  // The chosen menu entry; the menu shows Custom once the screen no longer matches it.
  preset: string;
  refsError: string | null;
  saved: Workload[];
  saveError: string | null;
  // Name waiting for a second press on delete.
  confirmDelete: string | null;
  // Counts for every policy, OPT misses and the full runs built so far.
  solved: Solved | null;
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
  help: HelpLevel | null;
  hints: boolean;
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
  switcher: false,
  frames: 3,
  refs: [],
  preset: 'class',
  refsError: null,
  saved: [],
  saveError: null,
  confirmDelete: null,
  solved: null,
  cursor: 0,
  playing: false,
  speedMs: 1200,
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
  help: null,
  hints: true,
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

// Count every policy in Rust and build the selected run; other runs are built when selected.
export function solve(): void {
  state.solved = solveAll(state.frames, state.refs, state.policy);
  state.cursor = Math.min(state.cursor, state.refs.length);
  state.version++;
  scanBelady();
}

// Run of the selected policy.
export function currentSim(): Simulation {
  return simFor(state.solved!, state.policy);
}

// Step shown at the cursor, or null before the first request.
export function currentStep(): Step | null {
  return state.cursor > 0 ? currentSim().steps[state.cursor - 1] : null;
}
