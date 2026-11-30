// Chrome shared by all views (top row, setup row, footer) and the view switch.

import { appNote } from '../core/apps';
import { ROLES, ROLE_TOKEN, resolveRoles } from '../core/colours';
import { POLICIES, PRESETS, upper } from '../core/presets';
import { state } from '../core/state';
import { renderAnalyze } from './analyze';
import { $, keepFocus, markOn, pressed } from './dom';
import { renderPane } from './pane';
import { syncSettings } from './settings';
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
        `<button class="btn tab${p === state.policy ? ' active' : ''}" data-action="policy" data-v="${p}" aria-pressed="${p === state.policy}">` +
        `${i + 1}:${upper(p)}${p === state.defaultPolicy ? '*' : ''}</button>`,
    ).join('');
  });
  const pinned = state.policy === state.defaultPolicy;
  const pin = $('pinBtn');
  pin.textContent = pinned ? `★ ${upper(state.policy)} is default` : `☆ pin ${upper(state.policy)} default`;
  pin.title = pinned ? `${upper(state.policy)} is the default policy` : `Make ${upper(state.policy)} the default policy`;
  pressed(pin, pinned);
}

// Workload, frame count and the reference editor.
function renderSetup(): void {
  const preset = $<HTMLSelectElement>('preset');
  preset.value = state.preset;
  preset.title = PRESETS.find((p) => p.id === state.preset)?.note ?? '';
  $('framesVal').textContent = String(state.frames);
  $('refsEditor').hidden = !state.editing;
  const edit = document.querySelector('[data-action="edit-refs"]')!;
  edit.classList.toggle('on', state.editing);
  edit.setAttribute('aria-expanded', String(state.editing));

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

  // Explains pages without an app while the list is open for editing.
  const note = state.editing && state.labels === 'apps' ? appNote(state.refs) : '';
  const noteBox = $('refsNote');
  noteBox.hidden = !note;
  if (noteBox.textContent !== note) noteBox.textContent = note;
}

// The palette picks the colour set; each role then points at one of its accents.
function renderColours(): void {
  const root = document.documentElement;
  root.dataset.palette = state.palette;
  const roles = resolveRoles(state.palette, state.tune);
  for (const role of ROLES) root.style.setProperty(ROLE_TOKEN[role], `var(--a-${roles[role]})`);
}

// The visitor's title or the app's name, always as plain text.
function renderTitle(): void {
  const text = state.title || 'hyprpage';
  if ($('titleText').textContent !== text) $('titleText').textContent = text;
}

// Draw the chrome, then only the view that is on screen.
export function render(): void {
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.dataset.wallpaper = state.wallpaper;
  renderColours();
  markOn('view', state.view);
  markOn('labels', state.labels);
  pressed($('predictBtn'), state.predict);
  $<HTMLSelectElement>('speed').value = String(state.speedMs);
  renderTitle();
  renderPolicies();
  renderSetup();
  renderPane();
  syncSettings();
  for (const id of Object.keys(VIEWS)) $(`view-${id}`).hidden = id !== state.view;
  VIEWS[state.view]();
  $('solveTime').textContent = `engine: rust-wasm · solve ${state.solveMs.toFixed(2)} ms`;
}
