// Chrome shared by all views (top row, setup row, footer) and the view switch.

import { ROLES, ROLE_TOKEN, resolveRoles } from '../core/colours';
import { POLICIES, PRESETS, upper } from '../core/presets';
import { state } from '../core/state';
import { shownEntry, type Workload } from '../core/workloads';
import { renderAnalyze } from './analyze';
import { $, keepFocus, markOn, pressed, setText } from './dom';
import { renderEditor } from './editor';
import { renderLab } from './lab';
import { renderPane } from './pane';
import { syncSettings } from './settings';
import { renderLayers } from './layers';
import { renderSimulate } from './simulate';
import { renderTable } from './table';

const VIEWS = { simulate: renderSimulate, analyze: renderAnalyze, table: renderTable, lab: renderLab };

let tabsKey = '';

// Policy tabs and the pin button, rebuilt only when the selection or the switcher changes.
function renderPolicies(): void {
  const key = `${state.policy}|${state.defaultPolicy}|${state.switcher}`;
  if (key === tabsKey) return;
  tabsKey = key;
  // With the switcher off the main algorithm is fixed here, so the tabs, pin and 1-4 hint go away.
  $('policyField').hidden = !state.switcher;
  $('policyKey').hidden = !state.switcher;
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

let menuSaved: Workload[] | null = null;

// Presets, saved workloads and Custom. Names are set as text, never as markup.
function buildMenu(menu: HTMLSelectElement): void {
  const group = (label: string, options: HTMLOptionElement[]) => {
    const box = document.createElement('optgroup');
    box.label = label;
    box.append(...options);
    return box;
  };
  const custom = new Option('Custom', 'custom');
  custom.disabled = true;
  const mine = state.saved.map((w) => new Option(w.name, `saved:${w.name}`));
  menu.replaceChildren(
    group('presets', PRESETS.map((p) => new Option(p.label, p.id))),
    ...(mine.length ? [group('my workloads', mine)] : []),
    custom,
  );
}

// Workload and frame count.
function renderSetup(): void {
  const preset = $<HTMLSelectElement>('preset');
  if (menuSaved !== state.saved) {
    menuSaved = state.saved;
    buildMenu(preset);
  }
  const shown = shownEntry(state.preset, state, state.saved);
  preset.value = shown;
  preset.title = PRESETS.find((p) => p.id === shown)?.note ?? '';
  setText($('framesVal'), String(state.frames));
}

// The setup row and Predict belong to Simulate; other views show the same run as one read-only line.
function renderBar(): void {
  const sim = state.view === 'simulate';
  document.querySelector<HTMLElement>('.top .setup')!.hidden = !sim;
  $('predictBtn').hidden = !sim;
  $('setupSummary').hidden = sim;
  if (sim) return;
  const workload = $<HTMLSelectElement>('preset').selectedOptions[0]?.text ?? '';
  setText($('setupSummary'), `${upper(state.policy)} · ${state.frames} ${$('framesLbl').textContent} · ${workload}`);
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
  renderEditor();
  renderPane();
  renderLayers();
  renderBar();
  syncSettings();
  for (const id of Object.keys(VIEWS)) $(`view-${id}`).hidden = id !== state.view;
  VIEWS[state.view]();
  setText($('solveTime'), `engine: rust-wasm · solve ${state.solved!.solveMs.toFixed(2)} ms`);
}
