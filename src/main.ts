// hyprpage entry: loads the WASM engine, restores preferences and wires clicks and keys.

import './styles/index.css';
import init, { default_policy } from './pkg/hyprpage_engine.js';
import { applyRefs, dockRef, go, guess, loadPreset, onChange, pickVictim, reset, setFrames, setPolicy, stop, togglePlay, togglePredict } from './core/actions';
import { toCsv, toMarkdown } from './core/export';
import { POLICIES, PRESETS, isPolicy } from './core/presets';
import { currentSim, scanBelady, state } from './core/state';
import { KEY, readStore, writeStore } from './core/storage';
import { renderAnalyze } from './views/analyze';
import { render } from './views/app';
import { $ } from './views/dom';
import { closeGuide, initGuide, nextGuide, openGuide } from './views/guide';
import { renderDock } from './views/simulate';

// Text currently in the references field.
const refsText = () => $<HTMLInputElement>('refs').value;

// Flip dark/light and remember the choice.
function toggleTheme(): void {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  writeStore(KEY.theme, state.theme);
  render();
}

// Clipboard with a textarea fallback for non-secure contexts.
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

// Swap a button's label briefly as feedback.
function flash(btn: HTMLElement, text: string): void {
  const prev = btn.dataset.label ?? btn.textContent ?? '';
  btn.dataset.label = prev;
  btn.textContent = text;
  window.setTimeout(() => (btn.textContent = prev), 1200);
}

// Save text as a file through a temporary object URL.
function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Manual stepping always pauses playback.
function step(cursor: number): void {
  stop();
  go(cursor);
}

// One delegated click handler for every control.
function onClick(e: MouseEvent): void {
  const target = e.target as HTMLElement;
  const jump = target.closest<HTMLElement>('#timeline [data-step], #trace [data-col]');
  if (jump) {
    if (e.detail > 0) jump.blur();
    step(Number(jump.dataset.step ?? jump.dataset.col));
    return;
  }
  const btn = target.closest<HTMLElement>('[data-action]');
  if (!btn) return;
  // Mouse clicks drop focus so Space keeps meaning play/pause instead of re-clicking.
  if (e.detail > 0) btn.blur();
  const v = btn.dataset.v ?? '';
  switch (btn.dataset.action) {
    case 'view':
      state.view = v === 'analyze' || v === 'table' ? v : 'simulate';
      render();
      break;
    case 'policy':
      if (isPolicy(v)) setPolicy(v);
      break;
    case 'pin':
      state.defaultPolicy = state.policy;
      writeStore(KEY.def, state.policy);
      render();
      break;
    case 'labels':
      state.labels = v === 'raw' ? 'raw' : 'apps';
      writeStore(KEY.labels, state.labels);
      render();
      break;
    case 'theme':
      toggleTheme();
      break;
    case 'edit-refs':
      state.editing = !state.editing;
      render();
      if (state.editing) $('refs').focus();
      break;
    case 'apply':
      applyRefs(refsText());
      break;
    case 'frames-dec':
      setFrames(state.frames - 1);
      break;
    case 'frames-inc':
      setFrames(state.frames + 1);
      break;
    case 'reset':
      reset();
      break;
    case 'prev':
      step(state.cursor - 1);
      break;
    case 'next':
      step(state.cursor + 1);
      break;
    case 'play':
      togglePlay();
      break;
    case 'predict':
      togglePredict();
      break;
    case 'guess':
      guess(v === 'hit');
      break;
    case 'victim':
      pickVictim(Number(v));
      break;
    case 'dock':
      dockRef(Number(v));
      // The message sits above the views, which can be off screen on a phone.
      if (state.refsError) $('refsError').scrollIntoView({ block: 'nearest' });
      break;
    case 'explain':
      state.explain = v === 'tech' ? 'tech' : 'plain';
      render();
      break;
    case 'trace':
      state.trace = v === 'exam' || v === 'audit' ? v : 'matrix';
      render();
      break;
    case 'belady':
      state.beladyOpen = !state.beladyOpen;
      scanBelady();
      render();
      break;
    case 'guide-open':
      openGuide();
      break;
    case 'guide-next':
      nextGuide();
      break;
    case 'guide-close':
      closeGuide();
      break;
    case 'copy-md':
      void copyText(toMarkdown(currentSim(), state.labels)).then((ok) => flash(btn, ok ? 'Copied ✓' : 'Copy failed'));
      break;
    case 'csv': {
      const sim = currentSim();
      download(`hyprpage-${sim.policy}-${sim.frame_count}f.csv`, toCsv(sim, state.labels), 'text/csv');
      flash(btn, 'Saved ✓');
      break;
    }
  }
}

// Keyboard shortcuts; fields keep their own keys.
function onKey(e: KeyboardEvent): void {
  const t = e.target;
  // Target can be the document itself (synthetic events), not only Elements.
  if (t instanceof HTMLElement && t.matches('input, select, textarea')) {
    if (e.key === 'Enter' && t.id === 'refs') applyRefs(refsText());
    if (e.key === 'Escape') t.blur();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k >= '1' && k <= '4') setPolicy(POLICIES[Number(k) - 1]);
  else if (k === ' ') {
    // A focused button keeps its native Space, and Predict mode never plays.
    if (state.predict || (t instanceof HTMLElement && t.matches('button, summary'))) return;
    e.preventDefault();
    togglePlay();
  } else if (k === 'ArrowLeft' || k === 'h') {
    e.preventDefault();
    step(state.cursor - 1);
  } else if (k === 'ArrowRight' || k === 'l') {
    e.preventDefault();
    step(state.cursor + 1);
  } else if (k === 'r') reset();
  else if (k === 'Escape') closeGuide();
  else if (k === 't' || k === 'T') toggleTheme();
}

// Attach all listeners once; clicks are delegated.
function bind(): void {
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  $('preset').addEventListener('change', (e) => loadPreset((e.target as HTMLSelectElement).value));
  $('speed').addEventListener('change', (e) => (state.speedMs = Number((e.target as HTMLSelectElement).value)));
  // EAT inputs only refresh the Analyze view.
  for (const id of ['ma', 'tpf', 'alpha', 'ttlb', 'tmem']) $(id).addEventListener('input', renderAnalyze);
}

// Default policy priority: ?default= URL param > pinned localStorage > Rust DEFAULT_POLICY.
function restorePreferences(): void {
  const url = new URLSearchParams(location.search).get('default');
  const stored = readStore(KEY.def);
  const builtin = default_policy();
  state.defaultPolicy = isPolicy(url) ? url : isPolicy(stored) ? stored : isPolicy(builtin) ? builtin : 'fifo';
  state.policy = state.defaultPolicy;
  state.labels = readStore(KEY.labels) === 'raw' ? 'raw' : 'apps';
  const theme = readStore(KEY.theme);
  state.theme = theme === 'light' || theme === 'dark' ? theme : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

// Boot: load wasm, restore preferences, draw, then show the guide on first visit.
async function main(): Promise<void> {
  await init();
  restorePreferences();
  $('preset').innerHTML =
    PRESETS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('') + '<option value="custom" disabled>Custom</option>';
  renderDock();
  onChange(render);
  bind();
  loadPreset('class');
  initGuide();
}

main().catch((err) => {
  const pre = document.createElement('pre');
  pre.className = 'fatal';
  pre.textContent = `hyprpage: failed to load the Rust/WASM engine\n${String(err)}`;
  document.body.replaceChildren(pre);
});
