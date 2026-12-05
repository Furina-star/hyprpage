// Page lanes: the IN and OUT trays beside the frame cards, and the chips that travel between them on each step.
import { appIcon } from '../core/icons';
import { appOf } from '../core/apps';
import { GAP_MS, IN_MS, MARK_MS, OUT_MS, laneScale, planMoves } from '../core/lanes';
import type { Move } from '../core/lanes';
import { state } from '../core/state';
import type { Step } from '../core/types';
import { $, esc } from './dom';

// How many swapped pages the OUT tray shows; the status line has the whole list.
const OUT_SHOWN = 3;

// The step the motion belongs to, so a redraw of it keeps the card hidden until the page lands.
let running: { key: string; slot: number; stop: () => void } | null = null;
let seen = { base: '', step: -1 };

// A page as a small chip: its number, and the app icon in Apps+ID mode.
const chip = (page: number): string =>
  `<span class="lane-chip"><b>${page}</b>${state.labels === 'apps' ? appIcon(appOf(page)) : ''}</span>`;

// The next request waits in IN; the last swapped pages sit in OUT.
function renderTrays(next: number | undefined, disk: number[]): void {
  $('trayInBody').innerHTML = next === undefined ? '<span class="muted">done</span>' : chip(next);
  $('trayOutBody').innerHTML = disk.length
    ? disk.slice(-OUT_SHOWN).map((p) => `<span class="lane-chip swapped-chip">${esc(String(p))}</span>`).join('')
    : '<span class="muted">empty</span>';
  $('trayOut').dataset.count = String(disk.length);
}

const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const card = (slot: number): HTMLElement | null => $('frames').querySelector<HTMLElement>(`[data-slot="${slot}"]`);
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

// The slot's card stays empty while its page is on the way.
function hold(slot: number, on: boolean): void {
  card(slot)?.classList.toggle('arriving', on);
}

// Centre of an element relative to the lane.
function centre(el: Element, lane: DOMRect): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - lane.left, y: r.top + r.height / 2 - lane.top };
}

// Where a leg starts or ends.
function spot(end: 'in' | 'out' | { slot: number }): Element | null {
  return end === 'in' ? $('trayIn') : end === 'out' ? $('trayOut') : card(end.slot);
}

// One chip crossing the lane in a straight line.
async function travel(move: Move, ms: number, gone: () => boolean): Promise<void> {
  const lane = $('lane');
  const box = lane.getBoundingClientRect();
  const from = spot(move.from);
  const to = spot(move.to);
  if (!from || !to) return;
  const a = centre(from, box);
  const b = centre(to, box);
  const ghost = document.createElement('div');
  ghost.className = `lane-ghost ${move.to === 'out' ? 'out' : 'in'}`;
  ghost.innerHTML = chip(move.page);
  lane.append(ghost);
  const w = ghost.offsetWidth / 2;
  const h = ghost.offsetHeight / 2;
  ghost.style.left = `${a.x - w}px`;
  ghost.style.top = `${a.y - h}px`;
  try {
    if (move.to === 'out') await wait(MARK_MS * (ms / OUT_MS));
    if (gone()) return;
    const slide = ghost.animate([{ translate: '0 0' }, { translate: `${b.x - a.x}px ${b.y - a.y}px` }], {
      duration: ms,
      easing: 'cubic-bezier(.45, .05, .25, 1)',
      fill: 'forwards',
    });
    await slide.finished;
  } catch {
    // Stopped half way: the ghost is removed below.
  } finally {
    ghost.remove();
  }
}

// Victim out to OUT, then the new page in from IN; `scale` shortens every leg.
function start(st: Step, key: string, scale: number): void {
  const moves = planMoves(st);
  let dead = false;
  const slot = st.hit_or_loaded_slot;
  const stop = (): void => {
    dead = true;
    hold(slot, false);
    $('trayOut').classList.remove('landing');
    $('trayIn').classList.remove('sending');
    $('lane').querySelectorAll('.lane-ghost').forEach((g) => g.remove());
  };
  running = { key, slot, stop };
  hold(slot, true);
  $('trayIn').classList.add('sending');
  void (async () => {
    for (const [i, move] of moves.entries()) {
      const out = move.to === 'out';
      $('trayOut').classList.toggle('landing', out);
      await travel(move, (out ? OUT_MS : IN_MS) * scale, () => dead);
      if (dead) return;
      // A beat between the victim landing and the next page leaving, so the eye can follow each.
      if (i < moves.length - 1) await wait(GAP_MS * scale);
      if (dead) return;
    }
    stop();
    if (running?.key === key) running = null;
  })();
}

// Draw the trays for this step and, when the cursor moved on by one, play the page's trip.
export function renderLanes(st: Step | null, next: number | undefined, disk: number[], key: string, changed: boolean): void {
  renderTrays(next, disk);
  if (!changed) {
    // A redraw of the same step puts back the hidden card.
    if (running?.key === key) hold(running.slot, true);
    return;
  }
  running?.stop();
  running = null;
  const base = `${state.version}|${state.policy}|${state.frames}`;
  const forward = st !== null && seen.base === base && st.step === seen.step + 1;
  seen = { base, step: st?.step ?? 0 };
  if (!forward || !st || reduced()) return;
  const scale = laneScale(planMoves(st), state.playing ? state.speedMs : Infinity);
  if (scale) start(st, key, scale);
}
