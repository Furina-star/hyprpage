// Chrome shared by all views (top row, setup row, footer) and the view switch.

import { POLICIES, PRESETS, upper } from '../core/presets';
import { state } from '../core/state';
import { renderAnalyze } from './analyze';
import { $, keepFocus, markOn } from './dom';
import { renderSimulate } from './simulate';
import { renderTable } from './table';

const VIEWS = { simulate: renderSimulate, analyze: renderAnalyze, table: renderTable };

let tabsKey = '';
let shownRefs: number[] | null = null;

// Policy tabs and the pin button, rebuilt only when the selection changes.
function renderPolicies(): void {
  const key = `${state.policy}|${state.defaultPolicy}`;
  if (key === tabsKey) return;
  tabsKey = key;
  keepFocus($('tabs'), () => {
    $('tabs').innerHTML = POLICIES.map(
      (p, i) =>
        `<button class="btn tab${p === state.policy ? ' active' : ''}" data-action="policy" data-v="${p}">` +
        `${i + 1}:${upper(p)}${p === state.defaultPolicy ? '*' : ''}</button>`,
    ).join('');
  });
  const pinned = state.policy === state.defaultPolicy;
  const pin = $('pinBtn');
  pin.textContent = pinned ? `★ ${upper(state.policy)} is default` : `☆ pin ${upper(state.policy)} default`;
  pin.title = pinned ? `${upper(state.policy)} is the default policy` : `Make ${upper(state.policy)} the default policy`;
  pin.classList.toggle('on', pinned);
}

// Workload, frame count and the reference editor.
function renderSetup(): void {
  const preset = $<HTMLSelectElement>('preset');
  preset.value = state.preset;
  preset.title = PRESETS.find((p) => p.id === state.preset)?.note ?? '';
  $('framesVal').textContent = String(state.frames);
  $('refsEditor').hidden = !state.editing;
  document.querySelector('[data-action="edit-refs"]')!.classList.toggle('on', state.editing);

  // Rewrite the input only when the list changed, so typed text survives re-renders.
  const input = $<HTMLInputElement>('refs');
  if (shownRefs !== state.refs) {
    shownRefs = state.refs;
    input.value = state.refs.join(', ');
  }
  const error = $('refsError');
  error.hidden = !state.refsError;
  // Written only on change, so a screen reader does not repeat the alert.
  const message = state.refsError ? `refs: ${state.refsError}` : '';
  if (error.textContent !== message) error.textContent = message;
  input.classList.toggle('bad', !!state.refsError);
}

// Draw the chrome, then only the view that is on screen.
export function render(): void {
  document.documentElement.dataset.theme = state.theme;
  $('themeBtn').textContent = state.theme === 'dark' ? 'Dark (T)' : 'Light (T)';
  markOn('view', state.view);
  markOn('labels', state.labels);
  $('predictBtn').classList.toggle('on', state.predict);
  renderPolicies();
  renderSetup();
  for (const id of Object.keys(VIEWS)) $(`view-${id}`).hidden = id !== state.view;
  VIEWS[state.view]();
  $('solveTime').textContent = `engine: rust-wasm · solve ${state.solveMs.toFixed(2)} ms`;
}
