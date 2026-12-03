// First-visit doors: one question that presets the help level, then the tips that fit it.

import { setHelp } from '../core/actions';
import type { HelpLevel } from '../core/help';
import { state } from '../core/state';
import { KEY, writeStore } from '../core/storage';
import { $ } from './dom';
import { openGuide } from './guide';

// True while the question is on screen.
export const doorsOpen = (): boolean => !$('doors').hidden;

// Show the question only when no help level is stored; everyone else goes straight to the app.
export function initDoors(): void {
  $('doors').hidden = state.help !== null;
}

// Apply the chosen level, remember the visit as seen, then open the tips that fit.
export function chooseDoor(level: HelpLevel): void {
  $('doors').hidden = true;
  writeStore(KEY.guide, '1');
  setHelp(level);
  if (level !== 'skip') openGuide(level);
}
