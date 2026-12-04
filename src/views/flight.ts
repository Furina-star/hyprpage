// Page flights: clones that carry a page out of its slot, into a slot, or down onto a hit, drawn over the app.

import { flightTimes } from '../core/flight';
import type { Step } from '../core/types';
import { $ } from './dom';

// A card as it was before the rebuild: its picture and where it stood.
export interface Grab {
  node: HTMLElement;
  rect: DOMRect;
}

const LAYER = 'flightLayer';
let anims: Animation[] = [];
// The new card and the newest swap chip stay hidden while their page is still in the air.
let holdSlot: number | null = null;
let holdSwap = false;

// Flights are skipped under reduced motion and while Simulate is not on screen.
export function canFly(): boolean {
  return !matchMedia('(prefers-reduced-motion: reduce)').matches && $('frames').offsetParent !== null;
}

// Copy a card with its picture and rect, before the frames are rebuilt.
export function grabVictim(slot: number | null): Grab | null {
  if (slot === null) return null;
  const card = $('frames').querySelector<HTMLElement>(`[data-slot="${slot}"]`);
  return card ? { node: card.cloneNode(true) as HTMLElement, rect: card.getBoundingClientRect() } : null;
}

const cardAt = (slot: number): HTMLElement | null => $('frames').querySelector<HTMLElement>(`[data-slot="${slot}"]`);
const newestSwapped = (): HTMLElement | null => $('swap').querySelector<HTMLElement>('.swapped:last-child');
const centre = (r: DOMRect): [number, number] => [r.left + r.width / 2, r.top + r.height / 2];

// Stop everything at once: no half-moved page or hidden card is left behind.
export function settle(): void {
  for (const a of anims) {
    a.onfinish = a.oncancel = null;
    a.cancel();
  }
  anims = [];
  document.getElementById(LAYER)?.remove();
  release();
}

// Show whatever was held back for the flight.
function release(): void {
  if (holdSlot !== null) {
    const card = cardAt(holdSlot);
    if (card) card.style.visibility = '';
  }
  if (holdSwap) {
    const chip = newestSwapped();
    if (chip) chip.style.visibility = '';
  }
  holdSlot = null;
  holdSwap = false;
}

// A redraw of the same step rebuilds the cards; hide again what is still in the air.
export function keepHidden(): void {
  if (holdSlot !== null) {
    const card = cardAt(holdSlot);
    if (card) card.style.visibility = 'hidden';
  }
  if (holdSwap) {
    const chip = newestSwapped();
    if (chip) chip.style.visibility = 'hidden';
  }
}

// The fixed layer all clones live in; it never takes the pointer or a place in the reading order.
function layer(): HTMLElement {
  let box = document.getElementById(LAYER);
  if (!box) {
    box = document.createElement('div');
    box.id = LAYER;
    box.setAttribute('aria-hidden', 'true');
    document.body.appendChild(box);
  }
  return box;
}

// Remove one clone; the layer goes with the last of them.
function drop(el: HTMLElement): void {
  el.remove();
  const box = document.getElementById(LAYER);
  if (box && !box.children.length) box.remove();
}

// Put a copy of a card at a rect inside the layer; hidden until its animation starts.
function place(node: HTMLElement, rect: DOMRect, cls: string): HTMLElement {
  const el = node.cloneNode(true) as HTMLElement;
  el.querySelectorAll('.pick').forEach((b) => b.remove());
  el.removeAttribute('data-slot');
  el.classList.remove('fx');
  el.classList.add('flight', cls);
  Object.assign(el.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    opacity: '0',
  });
  layer().appendChild(el);
  return el;
}

// Run one animation and call `done` when it ends; settle() cancels it silently.
function run(el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions, done: () => void): void {
  const a = el.animate(frames, { easing: 'ease-out', fill: 'forwards', ...opts });
  a.onfinish = () => {
    anims = anims.filter((x) => x !== a);
    done();
  };
  anims.push(a);
}

// Where a request chip's page starts from, kept inside the screen.
function chipPoint(): [number, number] | null {
  const chip = document.querySelector<HTMLElement>('#timeline .chip.now');
  if (!chip) return null;
  const [x, y] = centre(chip.getBoundingClientRect());
  return [Math.min(Math.max(x, 0), innerWidth), Math.min(Math.max(y, 0), innerHeight)];
}

// Play the flights for the step just drawn: the old page out, the new page in, or a line for a hit.
export function play(grab: Grab | null, st: Step, stepMs: number): void {
  const card = cardAt(st.hit_or_loaded_slot);
  const from = chipPoint();
  if (!card || !from) return;
  const victim = !st.is_hit && st.evicted_page !== null && grab !== null;
  const t = flightTimes(stepMs, victim);
  const to = card.getBoundingClientRect();

  if (st.is_hit) {
    const line = document.createElement('div');
    line.className = 'flight flight-line';
    const dx = to.left + to.width / 2 - from[0];
    const dy = to.top - from[1];
    const angle = Math.atan2(-dx, dy);
    Object.assign(line.style, { left: `${from[0]}px`, top: `${from[1]}px`, height: `${Math.hypot(dx, dy)}px`, opacity: '0' });
    layer().appendChild(line);
    const pose = `rotate(${angle}rad)`;
    run(
      line,
      [
        { transform: `${pose} scaleY(0)`, opacity: 1 },
        { transform: `${pose} scaleY(1)`, opacity: 1, offset: 0.6 },
        { transform: `${pose} scaleY(1)`, opacity: 0 },
      ],
      { duration: t.arrive },
      () => drop(line),
    );
    return;
  }

  // The old page shakes in place, then shrinks into the newest chip on the swap disk.
  let wait = 0;
  if (victim && grab) {
    const chip = newestSwapped();
    const [sx, sy] = centre((chip ?? $('swap')).getBoundingClientRect());
    const [cx, cy] = centre(grab.rect);
    const out = place(grab.node, grab.rect, 'flight-out');
    out.style.opacity = '1';
    if (chip) {
      chip.style.visibility = 'hidden';
      holdSwap = true;
    }
    run(
      out,
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
      { duration: t.shake, fill: 'none' },
      () => {},
    );
    run(
      out,
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${sx - cx}px, ${sy - cy}px) scale(0.25)`, opacity: 0.3 },
      ],
      { duration: t.leave, delay: t.shake },
      () => {
        drop(out);
        const swapChip = newestSwapped();
        if (swapChip) swapChip.style.visibility = '';
        holdSwap = false;
      },
    );
    wait = t.shake + t.leave;
  }

  // The new page leaves the request chip and lands in its slot; the real card appears when it does.
  const [nx, ny] = centre(to);
  const inc = place(card, to, 'flight-in');
  card.style.visibility = 'hidden';
  holdSlot = st.hit_or_loaded_slot;
  run(
    inc,
    [
      { transform: `translate(${from[0] - nx}px, ${from[1] - ny}px) scale(0.2)`, opacity: 0.4 },
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    ],
    { duration: t.arrive, delay: wait },
    () => {
      drop(inc);
      release();
    },
  );
}
