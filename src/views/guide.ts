// First-run guide: a short, non-blocking panel whose tips point at the real controls; reopened by `?`.

import type { HelpLevel } from '../core/help';
import { state } from '../core/state';
import { KEY, writeStore } from '../core/storage';
import { $ } from './dom';

type Tip = { text: string; target: string };

// Tips per level; each target is the control that gets a colour fill while its tip shows.
const TIPS: Record<'new' | 'algo', Tip[]> = {
  new: [
    { text: 'Pick a workload and how many memory slots.', target: '.top .setup' },
    { text: 'Press Next ▶ to handle one request.', target: '#view-simulate [data-action="next"]' },
    { text: 'Read this sentence: it says what happened and why.', target: '#say' },
  ],
  algo: [
    { text: 'Edit sets the list. Analyze, Table and Lab hold the results. Press ? to see this again.', target: '[data-action="edit"]' },
  ],
};
let tips: Tip[] = TIPS.new;
let at = 0;

// Move the fill to the current tip's control.
function mark(): void {
  for (const el of document.querySelectorAll('.guide-target')) el.classList.remove('guide-target');
  if (!$('guide').hidden) document.querySelector(tips[at].target)?.classList.add('guide-target');
}

// Show the current tip; the last one offers to finish.
function draw(): void {
  const prefix = tips.length > 1 ? `${at + 1}. ` : '';
  $('guideText').textContent = prefix + tips[at].text;
  $('guideNext').textContent = at === tips.length - 1 ? 'Done' : 'Next tip';
  mark();
}

// Show the guide from its first tip; with no level given it follows the help level, and "new" tips cover the rest.
export function openGuide(level: HelpLevel | null = state.help): void {
  tips = TIPS[level === 'algo' ? 'algo' : 'new'];
  at = 0;
  // Shown first: the fill is placed only while the guide is on screen.
  $('guide').hidden = false;
  draw();
}

// Closing early counts as seen, so the panel does not come back by itself.
export function closeGuide(): void {
  if ($('guide').hidden) return;
  $('guide').hidden = true;
  mark();
  writeStore(KEY.guide, '1');
}

// Advance one tip, closing after the last.
export function nextGuide(): void {
  if (at === tips.length - 1) closeGuide();
  else {
    at++;
    draw();
  }
}
