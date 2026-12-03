// Term hints: one shared tooltip that follows hover, focus or tap on a dotted term.

import { $ } from './dom';

// True while a hint is on screen.
export const tipOpen = (): boolean => !$('termTip').hidden;

// Hide the tip, for example when the sentence it belonged to is redrawn.
export function hideTip(): void {
  $('termTip').hidden = true;
}

// Show the definition under the term, inside the Simulate view so the layout never moves.
function showTip(term: HTMLElement): void {
  const tip = $('termTip');
  const box = $('view-simulate').getBoundingClientRect();
  tip.textContent = term.dataset.tip ?? '';
  tip.hidden = false;
  const at = term.getBoundingClientRect();
  const left = Math.max(0, Math.min(at.left - box.left, box.width - tip.offsetWidth));
  tip.style.left = `${left}px`;
  tip.style.top = `${at.bottom - box.top + 6}px`;
}

const termOf = (e: Event): HTMLElement | null => (e.target instanceof Element ? e.target.closest<HTMLElement>('.term') : null);

// One set of delegated listeners covers every term, including ones drawn later.
export function initHints(): void {
  const show = (e: Event) => {
    const term = termOf(e);
    if (term) showTip(term);
  };
  const hide = (e: Event) => {
    if (termOf(e)) hideTip();
  };
  document.addEventListener('mouseover', show);
  document.addEventListener('focusin', show);
  document.addEventListener('mouseout', hide);
  document.addEventListener('focusout', hide);
  // A tap focuses the term on most phones; where it does not, the click shows the tip.
  document.addEventListener('click', show);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideTip();
  });
}
