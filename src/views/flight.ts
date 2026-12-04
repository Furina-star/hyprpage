// Page flights: copies that carry a page out of its slot, into a slot, or onto a hit, drawn over the app.

import { flightTimes } from '../core/flight';
import type { Step } from '../core/types';
import { $ } from './dom';

// A card as it was before the rebuild: its picture, where it stood, and where its page number sat.
export interface Grab {
  node: HTMLElement;
  rect: DOMRect;
  id: DOMRect;
  label: string;
}

const LAYER = 'flightLayer';
// One curve for every move, so the parts read as a single motion.
const EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
let anims: Animation[] = [];
// The new card and the newest swap chip stay hidden while their page is still in the air.
let holdSlot: number | null = null;
let holdSwap = false;

// Flights are skipped under reduced motion and while Simulate is not on screen.
export function canFly(): boolean {
  return !matchMedia('(prefers-reduced-motion: reduce)').matches && $('frames').offsetParent !== null;
}

// Copy a card with its rect and page number, before the frames are rebuilt.
export function grabVictim(slot: number | null): Grab | null {
  if (slot === null) return null;
  const card = $('frames').querySelector<HTMLElement>(`[data-slot="${slot}"]`);
  const id = card?.querySelector<HTMLElement>('.card-id');
  if (!card || !id) return null;
  return { node: card.cloneNode(true) as HTMLElement, rect: card.getBoundingClientRect(), id: id.getBoundingClientRect(), label: id.textContent ?? '' };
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

// The fixed layer all copies live in; it never takes the pointer or a place in the reading order.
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

// Remove one copy; the layer goes with the last of them.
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

// A small square carrying a page number; `at` is its centre.
function token(text: string, at: [number, number], size: number, tint: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'flight flight-chip';
  el.textContent = text;
  Object.assign(el.style, { left: `${at[0] - size / 2}px`, top: `${at[1] - size / 2}px`, width: `${size}px`, height: `${size}px`, background: tint, opacity: '0' });
  layer().appendChild(el);
  return el;
}

// Run one animation and call `done` when it ends; settle() cancels it silently.
function run(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions, done?: () => void): void {
  const a = el.animate(frames, { easing: EASE, fill: 'forwards', ...opts });
  a.onfinish = () => {
    anims = anims.filter((x) => x !== a);
    done?.();
  };
  anims.push(a);
}

// Fade in, hold, fade out over the same time as a move, so a copy never appears or vanishes abruptly.
const fadeFrames = (inAt: number, outAt: number): Keyframe[] => [
  { opacity: 0 },
  { opacity: 1, offset: inAt },
  { opacity: 1, offset: outAt },
  { opacity: 0 },
];

// Where a request chip's page starts from, kept inside the screen.
function chipPoint(): [number, number] | null {
  const chip = document.querySelector<HTMLElement>('#timeline .chip.now');
  if (!chip) return null;
  const [x, y] = centre(chip.getBoundingClientRect());
  return [Math.min(Math.max(x, 0), innerWidth), Math.min(Math.max(y, 0), innerHeight)];
}

// Play the flights for the step just drawn: the old page out, the new page in, or a chip gliding onto a hit.
export function play(grab: Grab | null, st: Step, stepMs: number): void {
  const card = cardAt(st.hit_or_loaded_slot);
  const from = chipPoint();
  if (!card || !from) return;
  const victim = !st.is_hit && st.evicted_page !== null && grab !== null;
  const t = flightTimes(stepMs, victim);
  // The card's own entrance effect would skew its rect, and the copy replaces it anyway.
  if (!st.is_hit) card.getAnimations().forEach((a) => a.cancel());
  const to = card.getBoundingClientRect();
  const [nx, ny] = centre(to);

  if (st.is_hit) {
    // The request chip's page glides onto the card, which takes its colour as the page arrives.
    const chip = token($('timeline').querySelector('.chip.now')?.textContent ?? '', from, 36, 'var(--tint-hit)');
    run(chip, [{ translate: '0 0', scale: 1 }, { translate: `${nx - from[0]}px ${ny - from[1]}px`, scale: 0.7 }], { duration: t.arrive });
    run(chip, fadeFrames(0.12, 0.7), { duration: t.arrive, easing: 'linear' }, () => drop(chip));
    card.style.animationDelay = `${Math.round(t.arrive * 0.55)}ms`;
    run(card, [{ backgroundColor: 'var(--panel)' }, { backgroundColor: 'var(--panel)', offset: 0.55 }], { duration: t.arrive, easing: 'linear' });
    return;
  }

  if (victim && grab) {
    // The old card flashes red and empties; only its page lifts out and arcs onto the swap disk.
    const swap = newestSwapped();
    const [sx, sy] = centre((swap ?? $('swap')).getBoundingClientRect());
    const [cx, cy] = centre(grab.id);
    const out = place(grab.node, grab.rect, 'flight-out');
    out.style.opacity = '1';
    run(
      out,
      [
        { backgroundColor: 'var(--tint-miss)', opacity: 1, offset: 0.2 },
        { backgroundColor: 'var(--tint-miss)', opacity: 1, offset: 0.55 },
        { backgroundColor: 'var(--tint-miss)', opacity: 0 },
      ],
      { duration: t.total, easing: 'linear' },
      () => drop(out),
    );
    for (const part of Array.from(out.children)) run(part, [{ opacity: 1 }, { opacity: 0 }], { duration: t.lift * 0.3, easing: 'linear' });

    const lift = token(grab.label, [cx, cy], 44, 'var(--tint-miss)');
    if (swap) {
      swap.style.visibility = 'hidden';
      holdSwap = true;
    }
    // Sideways and shrinking on one curve, up-then-down on another: together they draw an arc.
    run(lift, [{ translate: '0 0', scale: 1.1 }, { translate: `${sx - cx}px 0`, scale: 0.6 }], { duration: t.lift, easing: 'ease-in-out' });
    run(lift, fadeFrames(0.12, 0.85), { duration: t.lift, easing: 'linear' });
    run(lift, [{ transform: 'translateY(0)' }, { transform: `translateY(${sy - cy}px)` }], { duration: t.lift, easing: 'cubic-bezier(0.3, -0.55, 0.55, 1)' }, () => {
      drop(lift);
      const chip = newestSwapped();
      if (chip) {
        chip.style.visibility = '';
        run(chip, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear', fill: 'none' });
      }
      holdSwap = false;
    });
  }

  // The new page leaves the request chip and lands in its slot; the real card appears when it does.
  const inc = place(card, to, 'flight-in');
  card.style.visibility = 'hidden';
  holdSlot = st.hit_or_loaded_slot;
  const start = `${from[0] - nx}px ${from[1] - ny}px`;
  run(inc, [{ translate: start, scale: 0.25 }, { translate: '0 0', scale: 1 }], { duration: t.arrive, delay: t.arriveAt });
  run(inc, [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1 }], { duration: t.arrive, delay: t.arriveAt, easing: 'linear' }, () => {
    drop(inc);
    release();
  });
}
