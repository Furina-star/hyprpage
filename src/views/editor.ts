// The one editor for references and apps, with the messages about the reference list.

import { CATALOG, MAX_PAGES, MIN_PAGES, addedNote, appNote } from '../core/apps';
import { state } from '../core/state';
import { $ } from './dom';

let shownRefs: number[] | null = null;
let shownApps: number[] | null = null;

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

// The panel, its button and the messages under it; drawn on every view.
export function renderEditor(): void {
  $('editor').hidden = !state.editing;
  const edit = document.querySelector('[data-action="edit"]')!;
  edit.classList.toggle('on', state.editing);
  edit.setAttribute('aria-expanded', String(state.editing));
  if (shownApps !== state.apps) {
    shownApps = state.apps;
    syncAppFields();
  }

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

  // Names new apps and pages without one, also after the panel has closed.
  const note = state.labels === 'apps' ? [addedNote(state.added), appNote(state.refs)].filter(Boolean).join(' ') : '';
  const noteBox = $('refsNote');
  noteBox.hidden = !note;
  if (noteBox.textContent !== note) noteBox.textContent = note;
}
