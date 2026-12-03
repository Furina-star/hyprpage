// The settings dialog: opening it, switching its pages, and its drop-down, colour, wallpaper and title choices.

import { setMainPolicy, stop } from '../core/actions';
import { ACCENTS, PALETTES, ROLES, resolveRoles, type Role } from '../core/colours';
import { DISTROS, SPEEDS, WALLPAPERS } from '../core/prefs';
import { isPolicy } from '../core/presets';
import { state } from '../core/state';
import { KEY, writeStore } from '../core/storage';
import { cleanTitle, fitTitle, TITLE_MAX } from '../core/title';
import type { DistroChoice, WallpaperId } from '../core/types';
import { CATALOG } from '../core/wallpapers';
import { $, markOn, pressed } from './dom';

// Each drop-down with the preference it edits; `set` rejects values it does not know.
const SELECTS: { id: string; key: string; get: () => string; set: (v: string) => boolean }[] = [
  {
    id: 'distroSel',
    key: KEY.distro,
    get: () => state.distro,
    set: (v) => DISTROS.includes(v as DistroChoice) && !!(state.distro = v as DistroChoice),
  },
  {
    id: 'setSpeed',
    key: KEY.speed,
    get: () => String(state.speedMs),
    set: (v) => SPEEDS.includes(Number(v)) && !!(state.speedMs = Number(v)),
  },
  // With the switcher on only the main algorithm changes and the policy on screen stays.
  {
    id: 'defaultSel',
    key: KEY.def,
    get: () => state.defaultPolicy,
    set: (v) => isPolicy(v) && (setMainPolicy(v), true),
  },
];

const dialog = () => $<HTMLDialogElement>('settings');

// True while the modal is up, so page shortcuts can stand aside.
export const settingsOpen = (): boolean => dialog().open;

// Show one of the dialog's pages and mark it in the menu.
export function showTab(id: string): void {
  for (const tab of dialog().querySelectorAll<HTMLElement>('[role="tab"]')) {
    const on = tab.dataset.v === id;
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-selected', String(on));
    // One tab stop for the whole list; the arrow keys move within it.
    tab.tabIndex = on ? 0 : -1;
    $(`tab-${tab.dataset.v}`).hidden = !on;
  }
  dialog().querySelector('.dlg-body')!.scrollTop = 0;
}

// The menu is a column or a row depending on width, which only the open dialog knows.
function orientMenu(): void {
  const menu = dialog().querySelector<HTMLElement>('[role="tablist"]')!;
  menu.setAttribute('aria-orientation', getComputedStyle(menu).flexDirection === 'row' ? 'horizontal' : 'vertical');
}

// Open on Appearance; playback would otherwise run on behind the dialog.
export function openSettings(): void {
  stop();
  showTab('look');
  dialog().showModal();
  orientMenu();
}

// Close the modal.
export function closeSettings(): void {
  dialog().close();
}

// Arrows, Home and End move through the menu; both axes work, whichever way it is laid out.
function onTabKey(e: KeyboardEvent): void {
  const tabs = [...dialog().querySelectorAll<HTMLElement>('[role="tab"]')];
  const at = tabs.indexOf(e.target as HTMLElement);
  const to = { ArrowUp: at - 1, ArrowLeft: at - 1, ArrowDown: at + 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[e.key];
  // Alt, Ctrl and Meta shortcuts, such as Alt+Left, belong to the browser.
  if (at < 0 || to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const next = tabs[(to + tabs.length) % tabs.length];
  showTab(next.dataset.v!);
  next.focus();
}

// Keep the field within the limit, which `maxlength` cannot count in characters; the caret stays put.
function limitTitle(field: HTMLInputElement): void {
  if (Array.from(field.value).length <= TITLE_MAX) return;
  const at = field.selectionStart ?? field.value.length;
  field.value = fitTitle(field.value.trimStart());
  field.setSelectionRange(at, at);
}

// Apply and remember a drop-down choice or typed title, then ask for a redraw.
export function bindSettings(redraw: () => void): void {
  dialog().querySelector<HTMLElement>('[role="tablist"]')!.addEventListener('keydown', onTabKey);
  // Turning a phone or resizing the window can change the menu's direction while it is open.
  window.addEventListener('resize', () => {
    if (settingsOpen()) orientMenu();
  });
  for (const s of SELECTS)
    $(s.id).addEventListener('change', (e) => {
      const value = (e.target as HTMLSelectElement).value;
      if (!s.set(value)) return;
      writeStore(s.key, value);
      redraw();
    });
  // Text still being composed by an input method is left alone until it is finished.
  $('titleInput').addEventListener('compositionend', (e) => limitTitle(e.target as HTMLInputElement));
  $('titleInput').addEventListener('input', (e) => {
    const field = e.target as HTMLInputElement;
    if (!(e as InputEvent).isComposing) limitTitle(field);
    state.title = cleanTitle(field.value);
    writeStore(KEY.title, state.title);
    redraw();
  });
}

// Apply and remember a wallpaper; unknown names are ignored.
export function pickWallpaper(id: string): void {
  if (!WALLPAPERS.includes(id as WallpaperId)) return;
  state.wallpaper = id as WallpaperId;
  writeStore(KEY.wallpaper, id);
}

// A credit line that links to the source of the work.
const credit = (href: string, name: string, rest: string): string =>
  `<li><a href="${href}" target="_blank" rel="noopener">${name}</a>, ${rest}</li>`;

// Fill the credit lists in About from the same catalogs the choices come from.
function buildCredits(): void {
  $('creditPalettes').innerHTML =
    PALETTES.map((p) => credit(p.source, p.name, p.holder)).join('') +
    credit('https://github.com/folke/tokyonight.nvim', 'Tokyo Day light theme', 'folke/tokyonight.nvim (Apache-2.0)');
  $('creditArt').innerHTML = CATALOG.filter((w) => w.source)
    .map((w) => credit(w.source!, w.name, `${w.artist}, ${w.year} · ${w.licence}`))
    .join('');
}

// Fill the lists once: wallpaper thumbnails, palettes, a row of swatches per role and the credits.
export function buildSettings(): void {
  buildCredits();
  // Pictures get their thumbnail from CSS, fetched only when shown; drawn ones reuse the page's own shapes.
  $('wallpapers').innerHTML = CATALOG.map(
    (w) =>
      `<button class="wp-choice" data-action="wallpaper" data-v="${w.id}" title="${w.name}" aria-label="${w.name}">` +
      `<span class="thumb thumb-${w.id}">` +
      (w.artist ? '' : `<svg viewBox="0 0 160 90" aria-hidden="true"><use href="#art-${w.id}"/></svg>`) +
      `</span></button>`,
  ).join('');
  $('palettes').innerHTML = PALETTES.map(
    (p) =>
      `<button class="btn" data-action="palette" data-v="${p.id}">` +
      `<span class="dots" aria-hidden="true">${p.dots.map((c) => `<i style="background:${c}"></i>`).join('')}</span> ${p.name}</button>`,
  ).join('');
  $('swatches').innerHTML = ROLES.map(
    (role) =>
      `<div class="setting"><span>${role[0].toUpperCase()}${role.slice(1)}</span>` +
      `<div class="seg" role="group" aria-label="${role} colour">` +
      ACCENTS.map(
        (a) =>
          `<button class="swatch" data-action="tune" data-role="${role}" data-v="${a}" ` +
          `title="${a}" aria-label="${a}" style="background:var(--a-${a})"></button>`,
      ).join('') +
      `</div></div>`,
  ).join('');
}

// Make the controls show the current preferences.
export function syncSettings(): void {
  for (const s of SELECTS) $<HTMLSelectElement>(s.id).value = s.get();
  markOn('theme-set', state.theme);
  markOn('switcher', state.switcher ? 'on' : 'off');
  // Simulate marks these only while it is the view on screen.
  markOn('explain', state.explain);
  // No level is marked until a door or this row has chosen one.
  markOn('help-set', state.help ?? '');
  markOn('hints', state.hints ? 'on' : 'off');
  markOn('palette', state.palette);
  markOn('wallpaper', state.wallpaper);
  // Rewritten only when it means something else, so typing is left as it is.
  const title = $<HTMLInputElement>('titleInput');
  if (cleanTitle(title.value) !== state.title) title.value = state.title;
  const picture = CATALOG.find((w) => w.id === state.wallpaper)!;
  const line = picture.artist ? `${picture.name} — ${picture.artist}, ${picture.year}` : picture.name;
  // A live region: rewriting the same words would have a screen reader repeat them.
  if ($('wallCredit').textContent !== line) $('wallCredit').textContent = line;
  const roles = resolveRoles(state.palette, state.tune);
  for (const b of $('swatches').querySelectorAll<HTMLElement>('[data-action="tune"]')) pressed(b, roles[b.dataset.role as Role] === b.dataset.v);
}
