// The one editor for references and apps, with the messages about the reference list.

import { CATALOG, MAX_PAGES, MIN_PAGES, addedNote, appNote } from '../core/apps';
import { state } from '../core/state';
import { cleanName } from '../core/workloads';
import { $ } from './dom';

let shownRefs: number[] | null = null;
let shownApps: number[] | null = null;
let shownEntryName: string | null = null;

// One drop-down per page. Fields come and go at the end, so the others keep keyboard focus.
function syncAppFields(): void {
  const fields = $('appsEditor').querySelectorAll('.field');
  for (let i = state.apps.length; i < fields.length; i++) fields[i].remove();
  const options = CATALOG.map((name, i) => `<option value="${i}">${name}</option>`).join('');
  const fx = fields.length ? ' fx' : '';
  for (let page = fields.length; page < state.apps.length; page++)
    $('appsEditor').insertAdjacentHTML(
      'beforeend',
      `<label class="field${fx}"><span class="muted">page ${page}</span><select id="app-${page}" data-page="${page}">${options}</select></label>`,
    );
  state.apps.forEach((app, page) => ($<HTMLSelectElement>(`app-${page}`).value = String(app)));
  // Marked, not disabled, so a button at its limit keeps keyboard focus.
  const atLimit = (action: string, at: number) =>
    document.querySelector(`[data-action="${action}"]`)!.setAttribute('aria-disabled', String(state.apps.length === at));
  atLimit('remove-page', MIN_PAGES);
  atLimit('add-page', MAX_PAGES);
}

// Choosing an entry puts its name back, even if it was already the chosen one.
export function forgetName(): void {
  shownEntryName = null;
}

// The name row: the field follows the chosen entry, delete works only on a saved name.
function syncName(): void {
  const field = $<HTMLInputElement>('workName');
  // Rewritten only when the chosen entry changes, so a typed name survives re-renders.
  if (shownEntryName !== state.preset) {
    shownEntryName = state.preset;
    field.value = state.preset.startsWith('saved:') ? state.preset.slice('saved:'.length) : '';
  }
  const name = cleanName(field.value);
  const button = document.querySelector('[data-action="delete-workload"]')!;
  button.setAttribute('aria-disabled', String(!state.saved.some((w) => w.name === name)));
  const label = state.confirmDelete === name ? 'confirm delete' : 'delete';
  if (button.textContent !== label) button.textContent = label;
}

// Shows a message box, then writes its text, so a screen reader hears it.
function tell(box: HTMLElement, text: string): void {
  const returning = box.hidden;
  // A leaving box keeps its text, so it folds from its full height.
  box.hidden = !text;
  // Written only on change, so the alert is not repeated; a returning one is announced again.
  if (text && (returning || box.textContent !== text)) box.textContent = text;
}

// The panel, its button and the messages under it; the panel is drawn on Simulate only.
export function renderEditor(): void {
  $('editor').hidden = !state.editing || state.view !== 'simulate';
  const edit = document.querySelector('[data-action="edit"]')!;
  edit.classList.toggle('on', state.editing);
  edit.setAttribute('aria-expanded', String(state.editing));
  if (shownApps !== state.apps) {
    shownApps = state.apps;
    syncAppFields();
  }

  syncName();

  // Rewrite the input only when the list changed, so typed text survives re-renders.
  const input = $<HTMLInputElement>('refs');
  if (shownRefs !== state.refs) {
    shownRefs = state.refs;
    input.value = state.refs.join(', ');
  }
  const error = $('refsError');
  const message = state.refsError ? `refs: ${state.refsError}` : (state.saveError ?? '');
  tell(error, message);
  input.classList.toggle('bad', !!state.refsError);

  // Names new apps and pages without one, also after the panel has closed.
  const note = state.labels === 'apps' ? [addedNote(state.added), appNote(state.refs)].filter(Boolean).join(' ') : '';
  tell($('refsNote'), note);
}
