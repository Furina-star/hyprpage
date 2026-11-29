// The settings dialog: opening it, switching its tabs and its drop-down choices.

import { stop } from '../core/actions';
import { DISTROS, SPEEDS, WALLPAPERS } from '../core/prefs';
import { isPolicy } from '../core/presets';
import { state } from '../core/state';
import { KEY, writeStore } from '../core/storage';
import type { DistroChoice, WallpaperId } from '../core/types';
import { $, markOn } from './dom';

// Each drop-down with the preference it edits; `set` rejects values it does not know.
const SELECTS: { id: string; key: string; get: () => string; set: (v: string) => boolean }[] = [
  {
    id: 'wallpaperSel',
    key: KEY.wallpaper,
    get: () => state.wallpaper,
    set: (v) => WALLPAPERS.includes(v as WallpaperId) && !!(state.wallpaper = v as WallpaperId),
  },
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
  // Only the default changes; the policy on screen stays.
  {
    id: 'defaultSel',
    key: KEY.def,
    get: () => state.defaultPolicy,
    set: (v) => isPolicy(v) && !!(state.defaultPolicy = v),
  },
];

const dialog = () => $<HTMLDialogElement>('settings');

// True while the modal is up, so page shortcuts can stand aside.
export const settingsOpen = (): boolean => dialog().open;

// Switch to one of the dialog's tabs.
export function showTab(id: string): void {
  for (const tab of dialog().querySelectorAll<HTMLElement>('[role="tab"]')) {
    const on = tab.dataset.v === id;
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-selected', String(on));
    $(`tab-${tab.dataset.v}`).hidden = !on;
  }
  dialog().querySelector('.dlg-body')!.scrollTop = 0;
}

// Open on the Settings tab; playback would otherwise run on behind the dialog.
export function openSettings(): void {
  stop();
  showTab('prefs');
  dialog().showModal();
}

// Close the modal.
export function closeSettings(): void {
  dialog().close();
}

// Apply and remember a drop-down choice, then ask for a redraw.
export function bindSettings(redraw: () => void): void {
  for (const s of SELECTS)
    $(s.id).addEventListener('change', (e) => {
      const value = (e.target as HTMLSelectElement).value;
      if (!s.set(value)) return;
      writeStore(s.key, value);
      redraw();
    });
}

// Make the controls show the current preferences.
export function syncSettings(): void {
  for (const s of SELECTS) $<HTMLSelectElement>(s.id).value = s.get();
  markOn('theme-set', state.theme);
  // Simulate marks these only while it is the view on screen.
  markOn('explain', state.explain);
}
