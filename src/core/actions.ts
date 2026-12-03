// Every change to the simulation (stepping, playback, inputs); each one asks for a re-render.

import { DEFAULT_APPS, coverPages, useApps } from './apps';
import { applyHelp, type HelpLevel } from './help';
import type { PaletteId, Tune } from './colours';
import { framesFull, judge, record, type Guess } from './predict';
import { MAX_FRAMES, MAX_REFS, MIN_FRAMES, PRESETS, parseRefs } from './presets';
import { currentSim, currentStep, solve, state } from './state';
import { KEY, writeStore } from './storage';
import type { PolicyId } from './types';
import { WORKLOADS_KEY, cleanName, deleteWorkload, saveWorkload, type Workload } from './workloads';

let timer: ReturnType<typeof setTimeout> | undefined;
let changed: () => void = () => {};
// The visitor's own choice of apps; a saved workload only borrows the screen.
let ownApps: number[] = [...DEFAULT_APPS];
// True while the apps on screen came from a saved workload, even after it is deleted or replaced.
let borrowed = false;

// Register the renderer called after each change.
export function onChange(fn: () => void): void {
  changed = fn;
}

// Stop playback without re-rendering; callers render with their own change.
export function stop(): void {
  state.playing = false;
  clearTimeout(timer);
}

// setTimeout chain so speed changes apply on the next tick and nothing runs when paused.
function tick(): void {
  if (!state.playing) return;
  if (state.cursor >= state.refs.length) stop();
  else {
    state.cursor++;
    timer = setTimeout(tick, state.speedMs);
  }
  changed();
}

// Forget guesses: the run they answered is gone or restarted.
function clearPredict(): void {
  state.score.clear();
  state.pendingMiss = false;
  state.revealed = 0;
}

// A changed input starts a new quiz; while predicting, nothing unanswered may stay on screen.
function newRun(): void {
  clearPredict();
  if (state.predict) state.cursor = 0;
}

// Start or pause playback; replays from the start at the end.
export function togglePlay(): void {
  if (state.predict) return;
  if (state.playing) stop();
  else {
    if (state.cursor >= state.refs.length) state.cursor = 0;
    state.playing = true;
    timer = setTimeout(tick, state.speedMs);
  }
  changed();
}

// While predicting, stepping cannot pass the last answered step.
export function go(cursor: number): void {
  const max = state.predict ? state.revealed : state.refs.length;
  state.cursor = Math.max(0, Math.min(max, cursor));
  state.pendingMiss = false;
  changed();
}

// Back to step 0 with a fresh quiz.
export function reset(): void {
  stop();
  clearPredict();
  go(0);
}

// Switch Predict mode on or off.
export function togglePredict(): void {
  stop();
  state.predict = !state.predict;
  state.pendingMiss = false;
  // Answered steps stay answered, so a verdict always belongs to the guess just made.
  if (state.predict) state.revealed = Math.max(state.cursor, ...state.score.keys());
  changed();
}

// Score the guess for the next step, then show that step.
function answer(g: Guess): void {
  const step = currentSim().steps[state.cursor];
  record(state.score, step.step, judge(step, g));
  state.cursor++;
  state.revealed = state.cursor;
  state.pendingMiss = false;
  changed();
}

// Guessing is possible only on the newest step, with requests left.
const canGuess = () => state.predict && state.cursor === state.revealed && state.cursor < state.refs.length;

// "Miss" with full frames waits for the victim, even when the truth is a hit.
export function guess(hit: boolean): void {
  if (!canGuess()) return;
  state.pendingMiss = false;
  if (!hit && framesFull(currentStep()?.frames ?? [])) {
    state.pendingMiss = true;
    changed();
    return;
  }
  answer({ hit, victimSlot: null });
}

// Answer a pending miss with the chosen frame.
export function pickVictim(slot: number): void {
  if (canGuess() && state.pendingMiss) answer({ hit: false, victimSlot: slot });
}

// Select a policy; all runs are already solved.
export function setPolicy(p: PolicyId): void {
  if (p === state.policy) return;
  state.policy = p;
  newRun();
  changed();
}

// Change the frame count within limits and solve again.
export function setFrames(f: number): void {
  const next = Math.max(MIN_FRAMES, Math.min(MAX_FRAMES, f));
  if (next === state.frames) return;
  state.frames = next;
  newRun();
  solve();
  changed();
}

// Every page the list uses gets an app, on screen only: the stored choice is left alone.
function cover(): void {
  const before = state.apps.length;
  const apps = coverPages(state.apps, state.refs);
  if (apps !== state.apps) showApps([...apps]);
  state.added = state.apps.map((_, page) => page).slice(before);
}

// Open or close the edit panel; a half-made delete or a name error does not outlive it.
export function setEditing(open: boolean): void {
  state.editing = open;
  state.confirmDelete = null;
  state.saveError = null;
}

// Load a preset or a saved workload and restart.
export function loadPreset(id: string): void {
  const saved = state.saved.find((w) => `saved:${w.name}` === id);
  const workload = saved ?? PRESETS.find((p) => p.id === id);
  if (!workload) return;
  stop();
  state.preset = id;
  state.refs = [...workload.refs];
  state.frames = workload.frames;
  state.cursor = 0;
  state.refsError = null;
  state.saveError = null;
  state.confirmDelete = null;
  borrowed = !!saved;
  showApps(saved ? [...saved.apps] : ownApps);
  cover();
  clearPredict();
  solve();
  changed();
}

// Put a new reference list on screen.
function useRefs(refs: number[]): void {
  stop();
  state.refsError = null;
  state.saveError = null;
  state.refs = refs;
  state.cursor = 0;
  cover();
  clearPredict();
  solve();
}

// Replace the reference string from typed text; bad input only sets the error.
export function applyRefs(text: string): void {
  const parsed = parseRefs(text);
  if (typeof parsed === 'string') state.refsError = parsed;
  else useRefs(parsed);
  changed();
}

// Apply from the editor: an error keeps it open, an unchanged list keeps the current step.
export function applyAndClose(text: string): void {
  const parsed = parseRefs(text);
  if (typeof parsed === 'string') return applyRefs(text);
  setEditing(false);
  if (parsed.join() !== state.refs.join()) return applyRefs(text);
  state.refsError = null;
  changed();
}

// Keep the list for later; blocked storage still holds it for this visit.
function storeSaved(list: Workload[]): void {
  state.saved = list;
  writeStore(WORKLOADS_KEY, JSON.stringify(list));
}

// Save the typed list with the frames and apps under a name, then close the panel.
export function saveCurrent(name: string, refsText: string): void {
  const refs = parseRefs(refsText);
  if (typeof refs === 'string') return applyRefs(refsText);
  const apps = [...coverPages(state.apps, refs)];
  const list = saveWorkload(state.saved, { name, refs, frames: state.frames, apps });
  if (typeof list === 'string') {
    state.saveError = list;
    changed();
    return;
  }
  storeSaved(list);
  setEditing(false);
  state.preset = `saved:${cleanName(name)}`;
  borrowed = true;
  state.refsError = null;
  // An unchanged list keeps the current step, as Apply does.
  if (refs.join() !== state.refs.join()) useRefs(refs);
  else cover();
  changed();
}

// The first press asks for a second one; the second removes the entry and leaves the screen.
export function deleteSaved(name: string): void {
  const key = cleanName(name);
  if (!state.saved.some((w) => w.name === key)) return;
  if (state.confirmDelete !== key) state.confirmDelete = key;
  else {
    state.confirmDelete = null;
    storeSaved(deleteWorkload(state.saved, key));
    if (state.preset === `saved:${key}`) state.preset = 'custom';
  }
  changed();
}

// Choose the main algorithm; with the switcher off it is also what Simulate and Table show.
export function setMainPolicy(p: PolicyId): void {
  state.defaultPolicy = p;
  if (state.switcher) changed();
  else setPolicy(p);
}

// Turn the algorithm switcher on or off; off returns the screen to the main algorithm.
export function setSwitcher(on: boolean): void {
  state.switcher = on;
  writeStore(KEY.switcher, on ? 'on' : 'off');
  // setPolicy skips a policy that is already on screen, but the chrome still has to redraw.
  if (on || state.policy === state.defaultPolicy) changed();
  else setPolicy(state.defaultPolicy);
}

// A list the Lab found: FIFO at the lower frame count, on Analyze with the scanner open.
export function loadExample(refs: number[], frames: number): void {
  state.policy = state.switcher ? 'fifo' : state.defaultPolicy;
  state.frames = frames;
  state.view = 'analyze';
  state.beladyOpen = true;
  // A found list is a new workload, so it takes no saved name.
  state.preset = 'custom';
  setEditing(false);
  applyRefs(refs.join(' '));
}

// Show a page-to-app choice; names are labels only, so nothing is solved again.
export function showApps(apps: number[]): void {
  state.apps = apps;
  state.added = [];
  useApps(apps);
  // Timeline and table rebuild their names when the version moves.
  state.version++;
}

// Show the visitor's own choice, from storage or after a reset.
export function restoreApps(apps: number[]): void {
  ownApps = apps;
  borrowed = false;
  showApps(apps);
}

// Choose the apps and remember them; changes to borrowed apps stay on screen.
export function setApps(apps: number[]): void {
  showApps(apps);
  if (!borrowed) {
    ownApps = apps;
    writeStore(KEY.apps, apps.join(','));
  }
  changed();
}

// Pick a help level: its preset sets the explanation style and hints; "skip" leaves them.
export function setHelp(level: HelpLevel): void {
  Object.assign(state, applyHelp(level, state));
  writeStore(KEY.help, level);
  // "Just open it" changes no setting, so it stores none.
  if (level !== 'skip') {
    writeStore(KEY.explain, state.explain);
    writeStore(KEY.hints, state.hints ? 'on' : 'off');
  }
  changed();
}

// Turn term hints and the purpose box on or off.
export function setHints(on: boolean): void {
  state.hints = on;
  writeStore(KEY.hints, on ? 'on' : 'off');
  changed();
}

// Choose a palette and remember it.
export function setPalette(palette: PaletteId): void {
  state.palette = palette;
  writeStore(KEY.palette, palette);
  changed();
}

// Replace the fine-tuning of every palette and remember it.
export function setTune(tune: Tune): void {
  state.tune = tune;
  writeStore(KEY.tune, JSON.stringify(tune));
  changed();
}

// Dock click: append the app's page and jump straight to that step.
export function dockRef(page: number): void {
  // The dock jumps to the end of the run, which would give every answer away.
  if (state.predict) return;
  // As other edits do, this drops a half-made delete and an old save error.
  state.confirmDelete = null;
  state.saveError = null;
  if (state.refs.length >= MAX_REFS) {
    state.refsError = `max ${MAX_REFS} references. Use "edit" to shorten the list.`;
    changed();
    return;
  }
  stop();
  state.refsError = null;
  state.refs = [...state.refs, page];
  state.cursor = state.refs.length;
  state.added = [];
  solve();
  changed();
}
