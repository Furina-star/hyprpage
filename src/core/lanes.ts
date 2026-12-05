// Page lanes: what moves between the IN tray, a memory slot and the OUT tray on one step, and how fast; no DOM.
import type { Step } from './types';

export interface Move {
  page: number;
  from: 'in' | 'swap' | { slot: number };
  to: 'out' | { slot: number };
}

// Milliseconds at full pace: the victim is marked first, the page out and the page in overlap, and the
// page in leaves a little after the one out.
export const MARK_MS = 140;
export const OUT_MS = 520;
export const IN_DELAY_MS = 220;
export const IN_MS = 640;
// Largest share of a playback step the motion may take, and the pace below which it is skipped (under the fastest
// speed's 0.255, so even 4x plays a short flight).
const SHARE = 0.85;
const FLOOR = 0.2;

// The pages that travel on a step: the victim out to swap, then the new page in, from IN, or from OUT when the page
// was swapped out earlier (`prevDisk` is the swap disk before the step). A hit moves nothing.
export function planMoves(st: Step, prevDisk: number[] = []): Move[] {
  if (st.is_hit) return [];
  const moves: Move[] = [];
  if (st.evicted_page !== null && st.evicted_from_slot !== null) {
    moves.push({ page: st.evicted_page, from: { slot: st.evicted_from_slot }, to: 'out' });
  }
  moves.push({ page: st.page_ref, from: prevDisk.includes(st.page_ref) ? 'swap' : 'in', to: { slot: st.hit_or_loaded_slot } });
  return moves;
}

// What OUT shows while the step's pages fly: the disk as it was, plus the victim, so a page coming back is still
// there to lift off and the victim lands at the end.
export const shownDisk = (st: Step, prevDisk: number[]): number[] =>
  st.evicted_page === null || st.is_hit ? prevDisk : [...prevDisk, st.evicted_page];

// Whole length of a step's motion at full pace.
export const fullMs = (moves: Move[]): number =>
  !moves.length ? 0 : moves.some((m) => m.to === 'out') ? MARK_MS + Math.max(OUT_MS, IN_DELAY_MS + IN_MS) : IN_MS;
// Pace for a step: 1 when stepping by hand, shorter while playing, 0 only when a step is too short to show a flight.
export function laneScale(moves: Move[], stepMs: number): number {
  const total = fullMs(moves);
  if (!total) return 0;
  const scale = Math.min(1, (stepMs * SHARE) / total);
  return scale < FLOOR ? 0 : scale;
}
