// Page lanes: what moves between the IN tray, a memory slot and the OUT tray on one step, and how fast; no DOM.
import type { Step } from './types';

export interface Move {
  page: number;
  from: 'in' | { slot: number };
  to: 'out' | { slot: number };
}

// Milliseconds of each leg at full pace, the pause that marks the victim first, and the beat between the legs.
export const MARK_MS = 300;
export const OUT_MS = 650;
export const IN_MS = 750;
export const GAP_MS = 200;

// Slowest share of a playback step the motion may take, and the pace below which it is skipped.
const SHARE = 0.85;
const FLOOR = 0.35;

// The pages that travel on a step: the victim out to swap, then the new page in. A hit moves nothing.
export function planMoves(st: Step): Move[] {
  if (st.is_hit) return [];
  const moves: Move[] = [];
  if (st.evicted_page !== null && st.evicted_from_slot !== null) {
    moves.push({ page: st.evicted_page, from: { slot: st.evicted_from_slot }, to: 'out' });
  }
  moves.push({ page: st.page_ref, from: 'in', to: { slot: st.hit_or_loaded_slot } });
  return moves;
}

// Whole length of a step's motion at full pace.
export const fullMs = (moves: Move[]): number =>
  moves.reduce((sum, m) => sum + (m.to === 'out' ? OUT_MS : IN_MS), 0) +
  (moves.some((m) => m.to === 'out') ? MARK_MS : 0) +
  Math.max(0, moves.length - 1) * GAP_MS;

// Pace for a step: 1 when stepping by hand, shorter while playing, 0 when playback is too fast to follow.
export function laneScale(moves: Move[], stepMs: number): number {
  const total = fullMs(moves);
  if (!total) return 0;
  const scale = Math.min(1, (stepMs * SHARE) / total);
  return scale < FLOOR ? 0 : scale;
}
