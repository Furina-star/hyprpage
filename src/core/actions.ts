// Every change to the simulation (stepping, playback, inputs); each one asks for a re-render.

import { MAX_FRAMES, MAX_REFS, MIN_FRAMES, PRESETS, parseRefs } from './presets';
import { solve, state } from './state';
import type { PolicyId } from './types';

let timer: ReturnType<typeof setTimeout> | undefined;
let changed: () => void = () => {};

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

export function togglePlay(): void {
  if (state.playing) stop();
  else {
    if (state.cursor >= state.refs.length) state.cursor = 0;
    state.playing = true;
    timer = setTimeout(tick, state.speedMs);
  }
  changed();
}

export function go(cursor: number): void {
  state.cursor = Math.max(0, Math.min(state.refs.length, cursor));
  changed();
}

export function setPolicy(p: PolicyId): void {
  state.policy = p;
  changed();
}

export function setFrames(f: number): void {
  const next = Math.max(MIN_FRAMES, Math.min(MAX_FRAMES, f));
  if (next === state.frames) return;
  state.frames = next;
  solve();
  changed();
}

export function loadPreset(id: string): void {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  stop();
  state.preset = id;
  state.refs = [...p.refs];
  state.frames = p.frames;
  state.cursor = 0;
  state.refsError = null;
  solve();
  changed();
}

// Replace the reference string from typed text; bad input only sets the error.
export function applyRefs(text: string): void {
  const parsed = parseRefs(text);
  if (typeof parsed === 'string') {
    state.refsError = parsed;
    changed();
    return;
  }
  stop();
  state.refsError = null;
  state.refs = parsed;
  state.cursor = 0;
  state.preset = PRESETS.find((p) => p.refs.join() === parsed.join())?.id ?? 'custom';
  solve();
  changed();
}

// Dock click: append the app's page and jump straight to that step.
export function dockRef(page: number): void {
  if (state.refs.length >= MAX_REFS) {
    state.refsError = `max ${MAX_REFS} references, press Reset or edit the list`;
    changed();
    return;
  }
  stop();
  state.refsError = null;
  state.refs = [...state.refs, page];
  state.cursor = state.refs.length;
  state.preset = 'custom';
  solve();
  changed();
}
