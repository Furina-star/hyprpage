// The opening: the window pops in, the title types itself and the rest settles into place.

import { $ } from './dom';

// Longest step of the timeline in motion.css, with a little room.
const LENGTH_MS = 1000;
let timer = 0;

// End the opening at once. Listening in the capture phase, so the click or key still does its job.
function finish(): void {
  window.clearTimeout(timer);
  removeEventListener('click', finish, true);
  removeEventListener('keydown', finish, true);
  delete document.documentElement.dataset.intro;
}

// Play from the start; with reduced motion everything is simply shown.
export function playIntro(): void {
  finish();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  // One typing step per character of the title.
  root.style.setProperty('--type-steps', String(Array.from($('titleText').textContent!).length));
  // A reflow between removing and setting the attribute restarts the animations.
  void root.offsetWidth;
  root.dataset.intro = 'play';
  addEventListener('click', finish, true);
  addEventListener('keydown', finish, true);
  timer = window.setTimeout(finish, LENGTH_MS);
}

// First load: play only while the window is still held back, so a slow start does not blink.
export function openingIntro(): void {
  if (getComputedStyle(document.querySelector('.win')!).opacity === '0') playIntro();
  else finish();
}
