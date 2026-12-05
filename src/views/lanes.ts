// Page lanes: the IN and OUT trays beside the frame cards, and the chips that travel between them on each step.
import { appIcon } from '../core/icons';
import { appOf } from '../core/apps';
import { IN_DELAY_MS, IN_MS, MARK_MS, OUT_MS, laneScale, planMoves } from '../core/lanes';
import type { Move } from '../core/lanes';
import { state } from '../core/state';
import type { Step } from '../core/types';
import { $, esc } from './dom';

// How many swapped pages the OUT tray shows; the status line has the whole list.
const OUT_SHOWN = 3;

// The step the motion belongs to, so a redraw of it keeps the card hidden until the page lands.
let running: { key: string; slot: number; phase: Phase; stop: () => void } | null = null;
let seen = { base: '', step: -1 };

// The slot is marked orange while its victim is picked, empty and orange while it flies out, then cyan while it waits.
type Phase = 'leaving' | 'lifted' | 'arriving';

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

// Mark the slot's card for the phase of its page's trip; null puts the plain card back.
function hold(slot: number, phase: Phase | null): void {
  const el = card(slot);
  el?.classList.toggle('leaving', phase === 'leaving' || phase === 'lifted');
  el?.classList.toggle('lifted', phase === 'lifted');
  el?.classList.toggle('arriving', phase === 'arriving');
}

// Centre of an element relative to the lane.
function centre(el: Element, lane: DOMRect): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - lane.left, y: r.top + r.height / 2 - lane.top };
}

// One chip crossing the lane on a gentle arc. A page leaving a slot starts as large as the card's number and
// shrinks to a chip; a page coming in grows to the card's number and fades into the real card.
async function travel(move: Move, ms: number): Promise<void> {
  const lane = $('lane');
  const box = lane.getBoundingClientRect();
  const leaving = move.to === 'out';
  const end = leaving ? move.from : move.to;
  const slotCard = typeof end === 'object' ? card(end.slot) : null;
  const from = leaving ? slotCard?.querySelector('.card-id') ?? null : $('trayIn');
  const to = leaving ? $('trayOut') : slotCard?.querySelector('.card-id') ?? slotCard;
  if (!from || !to) return;
  const a = centre(from, box);
  const b = centre(to, box);
  const ghost = document.createElement('div');
  ghost.className = `lane-ghost ${leaving ? 'out' : 'in'}`;
  ghost.innerHTML = chip(move.page);
  lane.append(ghost);
  const w = ghost.offsetWidth / 2;
  const h = ghost.offsetHeight / 2;
  ghost.style.left = `${a.x - w}px`;
  ghost.style.top = `${a.y - h}px`;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // The lift is a fraction of the distance, so a short hop and a long one both curve.
  const lift = Math.min(36, Math.hypot(dx, dy) * 0.12);
  const [s0, s1] = leaving ? [1.5, 1] : [1, 1.5];
  try {
    const fly = ghost.animate(
      [
        { transform: `translate(0, 0) scale(${s0})`, opacity: 1 },
        { transform: `translate(${dx / 2}px, ${dy / 2 - lift}px) scale(${(s0 + s1) / 2 + 0.12})`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s1})`, opacity: 1, offset: 0.82 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s1})`, opacity: 0 },
      ],
      { duration: ms, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' },
    );
    await fly.finished;
  } catch {
    // Stopped half way: the ghost is removed below.
  } finally {
    ghost.remove();
  }
}

const sleep = (ms: number, gone: () => boolean): Promise<void> => (gone() ? Promise.resolve() : wait(ms));
// Mark the victim, send it out, and bring the new page in while it is still going; `scale` shortens all of it.
function start(st: Step, key: string, scale: number): void {
  const moves = planMoves(st);
  const out = moves.find((m) => m.to === 'out');
  const into = moves.find((m) => m.to !== 'out')!;
  let dead = false;
  const slot = st.hit_or_loaded_slot;
  const stop = (): void => {
    dead = true;
    hold(slot, null);
    $('trayOut').classList.remove('landing');
    $('trayIn').classList.remove('sending');
    $('lane').querySelectorAll('.lane-ghost').forEach((g) => g.remove());
  };
  const gone = (): boolean => dead;
  const phase = (p: Phase): void => {
    if (running) running.phase = p;
    hold(slot, p);
  };
  running = { key, slot, phase: out ? 'leaving' : 'arriving', stop };
  phase(running.phase);
  $('trayIn').classList.add('sending');
  void (async () => {
    // The victim leaves first; its slot turns cyan the moment the page is off the card.
    const outLeg = out
      ? (async () => {
          await sleep(MARK_MS * scale, gone);
          if (dead) return;
          $('trayOut').classList.add('landing');
          phase('lifted');
          await travel(out, OUT_MS * scale);
          if (dead) return;
          $('trayOut').classList.remove('landing');
        })()
      : Promise.resolve();
    const inLeg = (async () => {
      await sleep((out ? MARK_MS + IN_DELAY_MS : 0) * scale, gone);
      if (dead) return;
      phase('arriving');
      await travel(into, IN_MS * scale);
    })();
    await Promise.all([outLeg, inLeg]);
    if (dead) return;
    stop();
    if (running?.key === key) running = null;
  })();
}

// Draw the trays for this step and, when the cursor moved on by one, play the page's trip.
export function renderLanes(st: Step | null, next: number | undefined, disk: number[], key: string, changed: boolean): void {
  renderTrays(next, disk);
  if (!changed) {
    // A redraw of the same step puts back the hidden card.
    if (running?.key === key) hold(running.slot, running.phase);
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
