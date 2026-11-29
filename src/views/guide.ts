// First-run guide: a three-step, non-blocking panel that is shown once and reopened by `?`.

import { readStore, writeStore } from '../core/storage';
import { $ } from './dom';

const SEEN = 'hyprpage.guideSeen';
const STEPS = [
  '1. Pick a workload and the number of frames.',
  '2. Press Next ▶ to handle one request.',
  '3. Read the sentence above the frames: it says what happened and why.',
];
let at = 0;

// Show the current step; the last one offers to finish.
function draw(): void {
  $('guideText').textContent = STEPS[at];
  $('guideNext').textContent = at === STEPS.length - 1 ? 'Done' : 'Next tip';
}

// Show the guide from its first step.
export function openGuide(): void {
  at = 0;
  draw();
  $('guide').hidden = false;
}

// Closing early counts as seen, so the panel does not come back by itself.
export function closeGuide(): void {
  if ($('guide').hidden) return;
  $('guide').hidden = true;
  writeStore(SEEN, '1');
}

// Advance one step, closing after the last.
export function nextGuide(): void {
  if (at === STEPS.length - 1) closeGuide();
  else {
    at++;
    draw();
  }
}

// Open the guide only for a first visit.
export function initGuide(): void {
  if (readStore(SEEN) === null) openGuide();
}
