// hyprpage entry: loads the WASM engine, restores preferences and wires clicks and keys.

import { version } from '../package.json';
import './styles/index.css';
import init, { default_policy } from './pkg/hyprpage_engine.js';
import { DEFAULT_APPS, addPage, assignApp, randomRefs, removePage, shuffleApps } from './core/apps';
import { applyAndClose, applyRefs, deleteSaved, dockRef, go, guess, loadExample, loadPreset, onChange, pickVictim, reset, restoreApps, saveCurrent, setApps, setEditing, setFrames, setHelp, setHints, setPalette, setPolicy, setSwitcher, setTune, stop, togglePlay, togglePredict } from './core/actions';
import { nextPalette, parsePalette, tuneRole, type Accent, type Role } from './core/colours';
import { LAB_SIZES, LIST_KINDS, lab } from './core/lab';
import { toCsv, toMarkdown } from './core/export';
import { loadPrefs } from './core/prefs';
import { POLICIES, isPolicy } from './core/presets';
import { currentSim, scanBelady, state } from './core/state';
import type { Theme } from './core/types';
import { KEY, readStore, resetStore, writeStore } from './core/storage';
import { WORKLOADS_KEY, parseWorkloads } from './core/workloads';
import { EAT_INPUTS, renderAnalyze } from './views/analyze';
import { render } from './views/app';
import { forgetName, renderEditor } from './views/editor';
import { $ } from './views/dom';
import { hideTip, initHints, tipOpen } from './views/hints';
import { chooseDoor, doorsOpen, initDoors } from './views/doors';
import { closeGuide, nextGuide, openGuide } from './views/guide';
import { openingIntro, playIntro } from './views/intro';
import { renderLab, toggleLab } from './views/lab';
import { nextTrace } from './views/labtrace';
import { bindSettings, buildSettings, closeSettings, openSettings, pickWallpaper, settingsOpen, showTab } from './views/settings';

// Text currently in the references field.
const refsText = () => $<HTMLInputElement>('refs').value;
const nameText = () => $<HTMLInputElement>('workName').value;

// The content scrolls inside the window, so it holds focus for PageDown and the arrow keys.
const focusContent = () => document.querySelector<HTMLElement>('.app')!.focus({ preventScroll: true });

// Set the theme and remember the choice.
function setTheme(theme: Theme): void {
  state.theme = theme;
  writeStore(KEY.theme, theme);
  render();
}

// Flip dark/light.
const toggleTheme = () => setTheme(state.theme === 'dark' ? 'light' : 'dark');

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

// The pending label restore of each flashed button.
const flashes = new WeakMap<HTMLElement, number>();

// Swap a button's label briefly as feedback.
function flash(btn: HTMLElement, text: string): void {
  const prev = btn.dataset.label ?? btn.textContent ?? '';
  btn.dataset.label = prev;
  btn.textContent = text;
  // A second press restarts the wait.
  window.clearTimeout(flashes.get(btn));
  flashes.set(btn, window.setTimeout(() => (btn.textContent = prev), 1200));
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

// A folding box has no height yet, so scroll to it once it has finished unfolding.
function reveal(box: HTMLElement): void {
  void Promise.allSettled(box.getAnimations().map((a) => a.finished)).then(() => box.scrollIntoView({ block: 'nearest' }));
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
  // Inside the dialog there are no shortcuts, and focus must stay put.
  // The tab bar sits outside the content, so a click there hands focus back to it.
  if (e.detail > 0 && !btn.closest('dialog')) {
    btn.blur();
    if (btn.closest('.tabbar')) focusContent();
  }
  const v = btn.dataset.v ?? '';
  switch (btn.dataset.action) {
    case 'view':
      state.view = v === 'analyze' || v === 'table' || v === 'lab' ? v : 'simulate';
      render();
      break;
    case 'switcher':
      setSwitcher(v === 'on');
      break;
    case 'policy':
      if (isPolicy(v) && state.switcher) setPolicy(v);
      break;
    case 'pin':
      if (!state.switcher) break;
      state.defaultPolicy = state.policy;
      writeStore(KEY.def, state.policy);
      render();
      break;
    case 'labels':
      state.labels = v === 'raw' ? 'raw' : 'apps';
      writeStore(KEY.labels, state.labels);
      render();
      break;
    case 'theme-set':
      setTheme(v === 'light' ? 'light' : 'dark');
      break;
    case 'wallpaper':
      pickWallpaper(v);
      render();
      break;
    case 'palette':
      setPalette(parsePalette(v));
      break;
    case 'tune':
      setTune(tuneRole(state.tune, state.palette, btn.dataset.role as Role, v as Accent));
      break;
    case 'colours-reset':
      setTune({});
      setPalette('tokyo');
      break;
    case 'settings':
      openSettings();
      render();
      break;
    case 'settings-tab':
      showTab(v);
      break;
    case 'settings-close':
      closeSettings();
      break;
    case 'intro-replay':
      closeSettings();
      // The page scrolls on phones, the app inside the window everywhere else.
      window.scrollTo(0, 0);
      document.querySelector('.app')!.scrollTop = 0;
      playIntro();
      break;
    case 'guide-again':
      closeSettings();
      openGuide();
      reveal($('guide'));
      // A keyboard user would otherwise be left back on the settings button.
      if (e.detail === 0) $('guideNext').focus();
      break;
    case 'prefs-reset':
      resetStore();
      Object.assign(state, savedPrefs());
      restoreApps(state.apps);
      // Without the switcher the screen follows the main algorithm.
      if (!state.switcher) setPolicy(state.defaultPolicy);
      render();
      break;
    case 'add-page':
      setApps(addPage(state.apps));
      break;
    case 'remove-page':
      setApps(removePage(state.apps));
      break;
    case 'shuffle-apps':
      setApps(shuffleApps(state.apps, Math.random));
      break;
    case 'reset-apps':
      setApps([...DEFAULT_APPS]);
      break;
    case 'save-workload':
      saveEditor();
      break;
    case 'delete-workload':
      deleteSaved(nameText());
      break;
    case 'edit':
      setEditing(!state.editing);
      render();
      if (state.editing) $('refs').focus();
      break;
    case 'random-refs':
      applyRefs(randomRefs(Math.random).join(', '));
      break;
    case 'apply':
      applyEditor();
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
      if (state.refsError) reveal($('refsError'));
      break;
    case 'explain':
      state.explain = v === 'tech' ? 'tech' : 'plain';
      writeStore(KEY.explain, state.explain);
      render();
      break;
    case 'help-set':
      if (v === 'new' || v === 'algo' || v === 'skip') setHelp(v);
      break;
    case 'hints':
      setHints(v === 'on');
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
    case 'lab-kind':
      lab.kind = LIST_KINDS.find((k) => k === v) ?? 'reused';
      renderLab();
      break;
    case 'lab-show':
      lab.show = v === 'bars' || v === 'lines' ? v : 'table';
      renderLab();
      break;
    case 'lab-size': {
      // A run in progress keeps its size.
      const size = Number(v);
      if (lab.status !== 'running' && LAB_SIZES.includes(size)) lab.size = size;
      renderLab();
      break;
    }
    case 'lab-list':
      nextTrace();
      break;
    case 'lab-run':
      toggleLab();
      break;
    case 'lab-load': {
      const example = lab.totals[lab.kind]?.example;
      if (!example) break;
      loadExample(example.refs, example.from);
      // The button's view is gone, so focus moves on with the reader.
      focusContent();
      reveal($('belady'));
      break;
    }
    case 'door':
      if (v === 'new' || v === 'algo' || v === 'skip') chooseDoor(v);
      break;
    case 'guide-open':
      // The tips point at Simulate's controls, so the tour starts there.
      if (state.view !== 'simulate') {
        state.view = 'simulate';
        render();
      }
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

// Once the panel closes, focus goes back to its button.
function focusEdit(): void {
  if (!state.editing) document.querySelector<HTMLElement>('[data-action="edit"]')!.focus();
}

// Apply the typed list.
function applyEditor(): void {
  applyAndClose(refsText());
  focusEdit();
}

// Save the typed list under the typed name.
function saveEditor(): void {
  saveCurrent(nameText(), refsText());
  focusEdit();
}

// Keyboard shortcuts; fields keep their own keys.
function onKey(e: KeyboardEvent): void {
  // The modal handles its own keys, Escape included.
  if (settingsOpen()) return;
  const t = e.target;
  // Target can be the document itself (synthetic events), not only Elements.
  if (t instanceof HTMLElement && t.matches('input, select, textarea')) {
    if (e.key === 'Enter' && (t.id === 'refs' || t.id === 'workName')) {
      // Focus moves to a button, which must not take this same key press as a click.
      e.preventDefault();
      if (t.id === 'refs') applyEditor();
      else saveEditor();
    }
    if (e.key === 'Escape') t.blur();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k >= '1' && k <= '4') {
    // The tabs, and so these keys, exist only while the switcher is on.
    if (state.switcher) setPolicy(POLICIES[Number(k) - 1]);
  }
  else if (k === ' ') {
    // A focused button keeps its native Space, and Predict mode never plays.
    if (state.predict || (t instanceof HTMLElement && t.matches('button, summary'))) return;
    e.preventDefault();
    // A held key repeats; toggles act on the first press only.
    if (!e.repeat) togglePlay();
  } else if (k === 'ArrowLeft' || k === 'h') {
    e.preventDefault();
    step(state.cursor - 1);
  } else if (k === 'ArrowRight' || k === 'l') {
    e.preventDefault();
    step(state.cursor + 1);
  } else if (k === 'r') reset();
  else if (k === 'Escape') {
    // A showing hint closes first; then the skippable question: Escape answers "Just open it".
    if (tipOpen()) hideTip();
    else if (doorsOpen()) chooseDoor('skip');
    else closeGuide();
  }
  else if ((k === 't' || k === 'T') && !e.repeat) toggleTheme();
  else if ((k === 'c' || k === 'C') && !e.repeat) setPalette(nextPalette(state.palette));
  else if (k === 's' || k === 'S') {
    // Keep the keystroke out of whatever the dialog focuses.
    e.preventDefault();
    openSettings();
    render();
  }
}

// Attach all listeners once; clicks are delegated.
function bind(): void {
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  $('preset').addEventListener('change', (e) => {
    forgetName();
    loadPreset((e.target as HTMLSelectElement).value);
  });
  // Another tab changed the saved list; taking it keeps a later save from undoing that.
  window.addEventListener('storage', (e) => {
    // A null key means the other tab cleared everything.
    if (e.key !== null && e.key !== WORKLOADS_KEY) return;
    state.saved = parseWorkloads(readStore(WORKLOADS_KEY));
    render();
  });
  $('speed').addEventListener('change', (e) => {
    state.speedMs = Number((e.target as HTMLSelectElement).value);
    writeStore(KEY.speed, String(state.speedMs));
  });
  bindSettings(render);
  // Typing a name drops the old error and a half-made delete.
  $('workName').addEventListener('input', () => {
    state.saveError = null;
    state.confirmDelete = null;
    renderEditor();
  });
  $('appsEditor').addEventListener('change', (e) => {
    const s = e.target as HTMLSelectElement;
    setApps(assignApp(state.apps, Number(s.dataset.page), Number(s.value)));
  });
  // EAT inputs only refresh the Analyze view.
  for (const id of EAT_INPUTS) $(id).addEventListener('input', renderAnalyze);
}

// Saved preferences, with this page's environment as the fallback.
function savedPrefs() {
  return loadPrefs(readStore, {
    urlDefault: new URLSearchParams(location.search).get('default'),
    builtin: default_policy(),
    prefersLight: matchMedia('(prefers-color-scheme: light)').matches,
  });
}

// Apply the saved preferences and start on the default policy.
function restorePreferences(): void {
  Object.assign(state, savedPrefs());
  state.saved = parseWorkloads(readStore(WORKLOADS_KEY));
  restoreApps(state.apps);
  state.policy = state.defaultPolicy;
}

// Boot: load wasm, restore preferences, draw, then show the guide on first visit.
async function main(): Promise<void> {
  await init();
  restorePreferences();
  buildSettings();
  $('appVersion').textContent = version;
  onChange(render);
  bind();
  initHints();
  loadPreset('class');
  focusContent();
  initDoors();
  openingIntro();
}

main().catch((err) => {
  const pre = document.createElement('pre');
  pre.className = 'fatal';
  pre.textContent = `hyprpage: failed to load the Rust/WASM engine\n${String(err)}`;
  document.body.replaceChildren(pre);
});
