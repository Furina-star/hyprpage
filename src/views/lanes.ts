// Page lanes: the IN and OUT trays beside the frame cards, and the bare icon that flies between them on each step.
import { appIcon } from '../core/icons';
import { appName, appOf } from '../core/apps';
import { IN_DELAY_MS, IN_MS, MARK_MS, OUT_MS, laneScale, planMoves, shownDisk } from '../core/lanes';
import { state } from '../core/state';
import type { Step } from '../core/types';
import { $ } from './dom';

// The slot's card is orange while its victim is picked, empty once the victim lifts off, cyan while it waits for the
// new page, and settles (its text fades in) just before the page lands.
type Phase = 'leaving' | 'lifted' | 'arriving' | 'settling';

// A flight's start or end: where the icon is (relative to the lane) and how big it is there.
interface Spot {
  x: number;
  y: number;
  size: number;
}

// The step the motion belongs to, so a redraw of it keeps the card as it is until the page lands. `shown` is the
// swap disk drawn meanwhile and `gone` the page that has lifted off OUT, whose place stays empty.
let running: {
  key: string;
  slot: number;
  phase: Phase;
  page: number;
  left: boolean;
  shown: number[];
  gone: number | null;
  victim: number | null;
  restored: boolean;
  stop: () => void;
} | null = null;
let seen = { base: '', step: -1, disk: [] as number[] };

// The flying icon is drawn this big and only ever scaled down, so it stays sharp at its largest.
const PEAK = 64;
const PEAK_TEXT = 56;
const SAMPLES = 24;
// The share of the flight after which the icon is already its final size, so it glides into place without a glow.
const SETTLE = 0.7;

// The mark of a page: its app icon, or its number without apps.
const mark = (page: number): string =>
  `<span class="mark">${state.labels === 'apps' ? appIcon(appOf(page)) : page}</span>`;

// A page in IN: the mark, plus its number small beside an icon. `served` dims it: OUT is handing the page over.
const item = (page: number, served: boolean): string =>
  `<span class="tray-item${served ? ' served' : ''}">${mark(page)}${state.labels === 'apps' ? `<small>${page}</small>` : ''}</span>`;

// A page in OUT: only its mark, the page number in the tooltip. `gone` is the page that is flying back out of OUT;
// pages from `from` on (but not the newest) fade in, as the gap it left closes.
const swapped = (page: number, gone: number | null, shift: boolean): string =>
  `<span class="tray-item swapped-item${page === gone ? ' gone' : ''}${shift ? ' shifted' : ''}" data-page="${page}" title="page ${page}">${mark(page)}</span>`;

// The request last drawn in IN, so only a different one fades in and a redraw of the same one stays still.
let shownIn = '';

// The next request waits in IN; when it is a new one and `animate` is set, its icon fades in quickly.
function renderIn(next: number | undefined, served = false, animate = false): void {
  const key = `${next}|${state.labels}`;
  $('trayInBody').innerHTML = next === undefined ? '<span class="muted">done</span>' : item(next, served);
  if (animate && key !== shownIn && !reduced()) $('trayInBody').querySelector('.tray-item')?.classList.add('arrive');
  shownIn = key;
}

// Every swapped page sits in OUT (a page that comes back leaves it), newest last.
function renderOut(disk: number[], gone: number | null = null, from = Infinity): void {
  $('trayOutBody').innerHTML = disk.length
    ? disk.map((p, i) => swapped(p, gone, i >= from && i < disk.length - 1)).join('')
    : '<span class="muted">empty</span>';
  $('trayOut').querySelector<HTMLElement>('.tray-label')!.dataset.count = String(disk.length);
}

function renderTrays(next: number | undefined, disk: number[], gone: number | null = null, served = false, animate = false): void {
  renderIn(next, served, animate);
  renderOut(disk, gone);
}

const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const card = (slot: number): HTMLElement | null => $('frames').querySelector<HTMLElement>(`[data-slot="${slot}"]`);
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const sleep = (ms: number, gone: () => boolean): Promise<void> => (gone() ? Promise.resolve() : wait(ms));

// Mark the slot's card for the phase of its page's trip; null puts the plain card back.
function hold(slot: number, phase: Phase | null): void {
  const el = card(slot);
  el?.classList.toggle('leaving', phase === 'leaving' || phase === 'lifted');
  el?.classList.toggle('lifted', phase === 'lifted');
  el?.classList.toggle('arriving', phase === 'arriving' || phase === 'settling');
  el?.classList.toggle('settling', phase === 'settling');
}

// Put a page's id and app name on the slot's card (the card was drawn after the step, so it holds the new page).
function showPage(slot: number, page: number): void {
  const el = card(slot);
  const apps = state.labels === 'apps';
  const id = el?.querySelector('.card-id');
  const app = el?.querySelector('.card-app');
  if (!id || !app) return;
  id.innerHTML = apps ? `<span class="mark hand">${appIcon(appOf(page))}</span><span class="num">${page}</span>` : `<span class="num hand">${page}</span>`;
  app.textContent = apps ? appName(page) : `page ${page}`;
}

// Centre and size of a mark in the lane's own pixels. The window is zoomed on wide screens, so measured boxes are
// divided by that zoom: the flying icon is placed and moved in the same zoomed space it is drawn in.
function spot(el: Element, lane: HTMLElement): Spot {
  const r = el.getBoundingClientRect();
  const box = lane.getBoundingClientRect();
  const zoom = box.width / lane.offsetWidth || 1;
  const size = state.labels === 'apps' ? r.height / zoom : parseFloat(getComputedStyle(el).fontSize);
  return { x: (r.left + r.width / 2 - box.left) / zoom, y: (r.top + r.height / 2 - box.top) / zoom, size };
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// One icon flying along a gentle arc. It starts as the very mark it leaves and ends as the very mark it lands on
// (same place, same size, no glow), so the real mark is shown in the same frame and nothing pops. It is big only in
// the first part: by SETTLE it has shrunk to the mark's size, so it never hovers large over the card or the OUT tray.
async function travel(page: number, a: Spot, b: Spot, ms: number, gone: () => boolean, land: () => void): Promise<void> {
  const lane = $('lane');
  const apps = state.labels === 'apps';
  const peak = apps ? PEAK : PEAK_TEXT;
  const ghost = document.createElement('span');
  ghost.className = `lane-ghost ${apps ? 'apps' : 'ids'}`;
  ghost.innerHTML = apps ? appIcon(appOf(page)) : String(page);
  lane.append(ghost);
  ghost.style.left = `${a.x - ghost.offsetWidth / 2}px`;
  ghost.style.top = `${a.y - ghost.offsetHeight / 2}px`;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lift = Math.min(48, Math.hypot(dx, dy) * 0.16);
  // Many short straight pieces of one smooth curve: the speed never dips at the top of the arc.
  const frames: Keyframe[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const e = smooth(t);
    const arc = Math.sin(Math.PI * t);
    const u = Math.min(1, t / SETTLE);
    const bump = Math.sin(Math.PI * u);
    const scale = lerp(a.size, b.size, smooth(u)) / peak + (1 - (a.size + b.size) / 2 / peak) * bump;
    const k = Math.min(1, bump * 1.8);
    frames.push({
      transform: `translate(${dx * e}px, ${dy * e - lift * arc}px) scale(${scale})`,
      filter: `drop-shadow(0 ${5 * k}px ${8 * k}px rgba(0, 0, 0, ${0.3 * k}))`,
      offset: t,
    });
  }
  try {
    await ghost.animate(frames, { duration: ms, easing: 'linear', fill: 'forwards' }).finished;
    if (!gone()) land();
  } catch {
    // Cancelled half way: the ghost is removed below.
  } finally {
    ghost.remove();
  }
}

// Mark the victim, fly it out, and bring the new page in while it is still going; `scale` shortens all of it.
function start(st: Step, key: string, scale: number, next: number | undefined, disk: number[], prev: number[]): void {
  const moves = planMoves(st, prev);
  const out = moves.find((m) => m.to === 'out');
  const into = moves.find((m) => m.to !== 'out')!;
  const slot = st.hit_or_loaded_slot;
  let dead = false;
  const gone = (): boolean => dead;
  const stop = (): void => {
    dead = true;
    hold(slot, null);
    $('trayOut').classList.remove('landing');
    $('lane').querySelectorAll('.lane-ghost').forEach((g) => g.remove());
  };
  const phase = (p: Phase): void => {
    if (running) running.phase = p;
    hold(slot, p);
  };
  // The card keeps the evicted page until it has lifted off and faded, then takes the new one (still hidden).
  const restore = (): void => {
    if (dead || !running || running.restored) return;
    running.restored = true;
    showPage(slot, into.page);
  };
  running = { key, slot, phase: out ? 'leaving' : 'arriving', page: into.page, left: false, shown: shownDisk(st, prev), gone: null, victim: out ? out.page : null, restored: !out, stop };
  hold(slot, running.phase);
  if (out) showPage(slot, out.page);
  // The victim's place in OUT stays empty until the icon lands on it.
  if (out) $('trayOut').classList.add('landing');
  void (async () => {
    const outLeg = out
      ? (async () => {
          await sleep(MARK_MS * scale, gone);
          if (dead) return;
          const box = $('lane');
          const from = card(slot)?.querySelector('.hand');
          const to = $('trayOutBody').querySelector('.swapped-item:last-child .mark');
          phase('lifted');
          setTimeout(restore, 250 * scale);
          if (!from || !to) return $('trayOut').classList.remove('landing');
          await travel(out.page, spot(from, box), spot(to, box), OUT_MS * scale, gone, () => $('trayOut').classList.remove('landing'));
        })()
      : Promise.resolve();
    const inLeg = (async () => {
      await sleep((out ? MARK_MS + IN_DELAY_MS : 0) * scale, gone);
      if (dead) return;
      const box = $('lane');
      // A page that was swapped out earlier flies from OUT, leaving its place empty; any other comes from IN.
      const back = into.from === 'swap';
      const from = back ? $('trayOutBody').querySelector(`.swapped-item[data-page="${into.page}"] .mark`) : $('trayInBody').querySelector('.mark');
      phase('arriving');
      restore();
      const to = card(slot)?.querySelector('.hand');
      if (!from || !to) return;
      const ms = IN_MS * scale;
      // Back in memory it leaves the swap disk: the gap closes and the pages after it fade in once it has landed.
      const landed = (): void => {
        hold(slot, null);
        if (!back) return;
        running!.shown = disk;
        running!.gone = null;
        renderOut(disk, null, prev.indexOf(into.page));
      };
      const flight = travel(into.page, spot(from, box), spot(to, box), ms, gone, landed);
      // The next request takes IN's place and the card's text fades in as the icon nears.
      const showNext = (): void => {
        running!.left = true;
        renderIn(next, false, true);
      };
      if (back) {
        // OUT hands the page over, so IN's copy dims and gives way to the next request part way through.
        running!.gone = into.page;
        from.closest('.swapped-item')?.classList.add('gone');
        $('trayInBody').querySelector('.tray-item')?.classList.add('served');
        setTimeout(() => !dead && showNext(), ms * 0.6);
      } else showNext();
      setTimeout(() => !dead && phase('settling'), ms * 0.5);
      await flight;
    })();
    await Promise.all([outLeg, inLeg]);
    if (dead) return;
    stop();
    if (running?.key === key) running = null;
  })();
}

// Draw the trays for this step and, when the cursor moved on by one, play the page's trip.
export function renderLanes(st: Step | null, next: number | undefined, disk: number[], key: string, changed: boolean): void {
  if (!changed) {
    // A redraw of the same step keeps the trip's look: the flying page still waits in IN, the card stays marked.
    renderTrays(running && !running.left ? running.page : next, running ? running.shown : disk, running?.gone ?? null, !!running && running.gone !== null && !running.left);
    if (running?.key === key) {
      hold(running.slot, running.phase);
      if (running.victim !== null && !running.restored) showPage(running.slot, running.victim);
    }
    return;
  }
  running?.stop();
  running = null;
  const base = `${state.version}|${state.policy}|${state.frames}`;
  const forward = st !== null && seen.base === base && st.step === seen.step + 1;
  const prev = forward ? seen.disk : disk;
  seen = { base, step: st?.step ?? 0, disk };
  const scale = forward && st && !reduced() ? laneScale(planMoves(st), state.playing ? state.speedMs : Infinity) : 0;
  // The phases of a short trip are short too: the card's fades follow the pace.
  $('lane').style.setProperty('--ph', scale ? `${Math.max(50, Math.round(240 * scale))}ms` : '');
  // While a page flies, IN still shows it where it waited; the next request comes in when it leaves.
  renderTrays(scale && st ? st.page_ref : next, scale && st ? shownDisk(st, prev) : disk, null, false, forward && !scale);
  if (scale && st) start(st, key, scale, next, disk, prev);
}
