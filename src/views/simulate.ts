// Simulate view: timeline, explanation, VRAM frames, playback state and running counts.

import { CATALOG, appName, appOf } from '../core/apps';
import { scoreText } from '../core/predict';
import { appIcon } from '../core/icons';
import { termHtml, word } from '../core/help';
import { orderedPolicies, pageLabel, spokenName, upper } from '../core/presets';
import { shouldFly, type Mark } from '../core/flight';
import { currentSim, currentStep, state } from '../core/state';
import { pct } from '../core/export';
import type { PolicyId, Simulation, Step } from '../core/types';
import { canFly, grabVictim, keepHidden, play, settle } from './flight';
import { hideTip } from './hints';
import { $, esc, keepVisible, markOn, plainWithApps, setText } from './dom';

const QUEUE_HINT: Record<PolicyId, string> = {
  fifo: 'oldest → newest',
  lru: 'LRU → MRU',
  lfu: 'min freq → max (FIFO ties)',
  mfu: 'max freq → min (FIFO ties)',
};

let timelineKey = '';
let shownCursor = -1;
// The step last drawn, so step effects play only when it changes.
let drawnStep = '';
// The inputs of the last draw, so a flight plays only for one step forward on the same inputs.
let drawnMark: Mark | null = null;
let shownExplain = '';

let dockApps: number[] | null = null;
// Pages drawn so far; ones added after that pop in.
let shownPages = 0;

// Dock buttons, redrawn only when the choice changes.
function renderDock(): void {
  if (dockApps === state.apps) return;
  dockApps = state.apps;
  $('dockCount').textContent = String(state.apps.length);
  const before = shownPages || state.apps.length;
  shownPages = state.apps.length;
  $('dock').innerHTML = state.apps.map((_, page) => {
    const app = appOf(page);
    const name = CATALOG[app];
    return (
      `<button class="btn dock-app${page >= before ? ' fx' : ''}" data-action="dock" data-v="${page}" title="Reference page ${page} (${name})">` +
      `<span class="ws">${page}</span><span class="glyph">${appIcon(app)}</span>${name}</button>`
    );
  }).join('');
}

// One chip per request. Built once per input; stepping only toggles classes.
function renderTimeline(sim: Simulation): void {
  const box = $('timeline');
  const key = `${state.version}|${state.labels}`;
  if (key !== timelineKey) {
    timelineKey = key;
    shownCursor = -1;
    box.innerHTML = sim.reference
      .map(
        (page, i) =>
          `<button class="chip" data-step="${i + 1}" title="Step ${i + 1}: ${esc(pageLabel(page, state.labels))}">${page}</button>`,
      )
      .join('');
  }
  let now: HTMLElement | null = null;
  Array.from(box.children as HTMLCollectionOf<HTMLElement>).forEach((chip, i) => {
    const past = i < state.cursor;
    const hit = sim.steps[i].is_hit;
    chip.classList.toggle('hit', past && hit);
    chip.classList.toggle('miss', past && !hit);
    chip.classList.toggle('now', i + 1 === state.cursor);
    chip.classList.toggle('ask', state.predict && i === state.revealed && state.cursor === state.revealed);
    // The result and the current step are also said, not only tinted.
    chip.setAttribute('aria-label', chip.title + (past ? (hit ? ', hit' : ', miss') : ''));
    if (i + 1 === state.cursor) {
      now = chip;
      chip.setAttribute('aria-current', 'step');
    } else chip.removeAttribute('aria-current');
  });
  // Follow the cursor only when it moved, so manual scrolling is not undone.
  if (state.cursor !== shownCursor) {
    shownCursor = state.cursor;
    if (now) keepVisible(box, now);
    else box.scrollLeft = 0;
  }
}

// The sentence saying what happened, or what to press at step 0.
function renderExplain(sim: Simulation, st: Step | null, changed: boolean): void {
  const plain = state.explain === 'plain';
  let html: string;
  if (!st) {
    html = plain
      ? `<p>${sim.reference.length} requests, ${sim.frame_count} memory slots, ${upper(state.policy)}. ${state.predict && state.cursor === state.revealed ? 'Decide what the first request does.' : 'Press Next ▶ to see the first decision.'}</p>`
      : `<pre>READY policy=${state.policy} frames=${sim.frame_count} refs=[${sim.reference.join(',')}]</pre>`;
  } else if (plain) {
    html = `<p><b class="verdict">${st.is_hit ? 'HIT.' : 'MISS.'}</b> ${termHtml(plainWithApps(st.plain_reason, state.labels), state.hints)}</p>`;
  } else {
    // The queue line names the next victim, so Predict mode leaves it out.
    const next = st.next_evict_slot === null ? '-' : `f${st.next_evict_slot}`;
    const queue = state.predict ? '' : `\nqueue=[${st.order_queue.join(',')}] next_evict=${next}`;
    html = `<pre>[t${String(st.step).padStart(2, '0')}] ${termHtml(st.tech_reason, state.hints)}${queue}</pre>`;
  }
  const right = st && state.predict ? state.score.get(st.step) : undefined;
  const feedback = right === undefined ? '' : `<span class="judge ${right ? 'ok' : 'no'}">${right ? 'Right.' : 'Wrong.'}</span> `;
  // A redraw of the same step is not written again, so it is not announced twice; a new step always is.
  if (changed || feedback + html !== shownExplain) {
    hideTip();
    $('explain').innerHTML = shownExplain = feedback + html;
  }
  $('say').className = `say ${st ? (st.is_hit ? 'hit' : 'miss') : 'idle'}${changed ? ' fx' : ''}`;
  markOn('explain', state.explain);
}

// What the following request asks for, and whether it is already in a frame.
function renderNextUp(sim: Simulation, st: Step | null): void {
  const page = sim.reference[state.cursor];
  let text = 'Run complete. Open Analyze for the results.';
  if (page !== undefined) {
    const name = spokenName(page, state.labels);
    const loaded = st?.frames.some((f) => f?.page_id === page);
    text = `Next: ${name}, ${loaded ? 'already loaded' : 'not loaded'}.`;
  }
  $('nextUp').textContent = text;
}

// Predict mode swaps Next for Hit/Miss on the newest step and hides every give-away.
function renderPredict(sim: Simulation): void {
  const on = state.predict;
  const page = sim.reference[state.cursor];
  const asking = on && state.cursor === state.revealed && page !== undefined;
  const done = on && page === undefined;
  for (const id of ['nextUp', 'queue', 'dockRow', 'playBtn', 'speedField', 'playKey']) $(id).hidden = on;
  document.querySelector<HTMLElement>('.playback [data-action="next"]')!.hidden = asking || done;
  $('guessBtns').hidden = !asking;
  document.querySelector('[data-action="guess"][data-v="miss"]')!.classList.toggle('on', state.pendingMiss);

  const prompt = $('predictPrompt');
  prompt.hidden = !asking && !done;
  if (done) {
    setText(prompt, `Run complete. Score ${scoreText(state.score)}. Press Reset to try again.`);
  } else if (asking) {
    const name = spokenName(page, state.labels);
    setText(
      prompt,
      state.pendingMiss
        ? `Which ${word('slot', state.explain)} will be ${state.explain === 'plain' ? 'kicked out' : 'evicted'} for ${name}? Pick its card.`
        : `Request ${state.cursor + 1}: ${name}. Hit or miss?`,
    );
  }
  // The guess buttons vanish at the end; keyboard focus moves to what comes next.
  if (done && $('guessBtns').contains(document.activeElement)) focusReset();

  const score = $('predictScore');
  score.hidden = !on;
  setText(score, `score ${scoreText(state.score)}`);
}

// Reset is the only way on after a finished quiz.
function focusReset(): void {
  document.querySelector<HTMLElement>('.playback [data-action="reset"]')!.focus();
}

// Keyboard focus follows the question: to the victim buttons, then back to Hit.
function followPick(was: Element | null): void {
  if (!(was instanceof HTMLElement)) return;
  const { action, v } = was.dataset;
  if (state.pendingMiss) {
    if (action !== 'victim' && !(action === 'guess' && v === 'miss')) return;
    const slot = action === 'victim' ? v : '0';
    $('frames').querySelector<HTMLElement>(`[data-action="victim"][data-v="${slot}"]`)?.focus();
  } else if (action === 'victim') {
    if ($('guessBtns').hidden) focusReset();
    else document.querySelector<HTMLElement>('[data-action="guess"][data-v="hit"]')!.focus();
  }
}

// A card's name: "slot 2" in plain English, "F2" in technical style.
const head = (i: number | null): string =>
  state.explain === 'plain' ? `${word('slot', 'plain')} ${i}` : `${word('slot', 'tech')}${i}`;

// Memory cards for the current step.
function renderFrames(sim: Simulation, st: Step | null, changed: boolean): void {
  const frames = st ? st.frames : Array(sim.frame_count).fill(null);
  // The order hint sits in the tooltip, and shows in the line itself only in Technical mode.
  const queue = $('queue');
  queue.textContent = `queue [${st ? st.order_queue.join(' ') : ''}]${state.explain === 'tech' ? ' ' + QUEUE_HINT[state.policy] : ''}`;
  queue.title = QUEUE_HINT[state.policy];
  $('frames').classList.toggle('tech', state.explain === 'tech');
  const was = document.activeElement;
  $('frames').innerHTML = (frames as Step['frames'])
    .map((f, i) => {
      if (!f)
        return `<div class="card empty" data-slot="${i}"><div class="card-head">${head(i)}</div><div class="card-id">—</div><div class="card-app">free</div></div>`;
      const cls: string[] = [];
      const tags: string[] = [];
      if (st && i === st.hit_or_loaded_slot) {
        const kind = st.is_hit ? 'hit' : 'loaded';
        cls.push(kind);
        if (changed) cls.push('fx');
        tags.push(`<span class="tag ${kind}">${kind.toUpperCase()}</span>`);
      }
      if (!state.predict && st && i === st.next_evict_slot) {
        cls.push('victim');
        tags.push(`<span class="tag victim">${word('kicked', state.explain)}</span>`);
      }
      const verb = state.explain === 'plain' ? 'kick out' : 'evict';
      const pick = state.pendingMiss ? `<button class="btn pick" data-action="victim" data-v="${i}">${verb} ${head(i)}</button>` : '';
      // The icon is trusted markup; only the label text is escaped.
      const app = state.labels === 'apps' ? `${appIcon(appOf(f.page_id))} ${esc(appName(f.page_id))}` : `page ${f.page_id}`;
      // The in / used / freq line shows in Technical mode; the tooltip carries it otherwise.
      const meta = `in: t${f.loaded_at} · used: t${f.last_used_at} · freq: ${f.freq}`;
      return (
        `<div class="card ${cls.join(' ')}" data-slot="${i}" title="${meta}"><div class="card-head">${head(i)}<span class="tags">${tags.join('')}</span></div>` +
        `<div class="card-id">${f.page_id}</div><div class="card-app">${app}</div>` +
        `<div class="card-meta">${meta}</div>${pick}</div>`
      );
    })
    .join('');
  followPick(was);
}

// Which page moved between swap and VRAM on this step; a hit moves nothing, so its line stays empty.
function renderTransfer(st: Step | null, changed: boolean): void {
  const label = (p: number) => `<b>${esc(pageLabel(p, state.labels))}</b>`;
  let html: string;
  if (!st) html = '';
  else if (st.is_hit) html = '';
  else if (st.evicted_page === null)
    html = `swap ──▶ ${label(st.page_ref)} ──▶ ${head(st.hit_or_loaded_slot)} (free ${word('slot', state.explain)})`;
  else
    html =
      `${head(st.evicted_from_slot)} ${label(st.evicted_page)} ──▶ swap · ` +
      `swap ──▶ ${label(st.page_ref)} ──▶ ${head(st.hit_or_loaded_slot)}`;
  $('transfer').innerHTML = html;
  const disk = st ? st.swap_disk : [];
  // The page evicted on this step is the last one on the swap disk.
  $('swap').classList.toggle('fx', changed && st !== null && st.evicted_page !== null);
  $('swap').innerHTML =
    'swap disk: ' + (disk.length ? disk.map((p) => `<span class="swapped">${esc(pageLabel(p, state.labels))}</span>`).join('') : 'empty');
}

// Counts up to the cursor only; final totals live in Analyze.
function renderCounts(): void {
  const k = state.cursor;
  const counts = state.solved!.counts;
  const hits = counts[state.policy].hit_prefix[k];
  $('sofar').textContent = `so far: ${hits} hits · ${k - hits} misses`;
  setText($('sofarRatio'), k ? `miss ratio ${pct((k - hits) / k)}` : '');
  $('liveAll').textContent = orderedPolicies(state.defaultPolicy).map((p) => `${upper(p)} ${k - counts[p].hit_prefix[k]}M`).join(' · ');
}

// Draw the whole Simulate view for the current cursor.
export function renderSimulate(): void {
  const sim = currentSim();
  const st = currentStep();
  const key = `${state.version}|${state.policy}|${state.frames}|${state.cursor}`;
  const changed = key !== drawnStep;
  drawnStep = key;
  const mark: Mark = { version: state.version, policy: state.policy, frames: state.frames, cursor: state.cursor };
  const fly = changed && st !== null && canFly() && shouldFly(drawnMark, mark);
  drawnMark = mark;
  // A new step ends any flight still in the air.
  if (changed) settle();
  // The old page is copied before the cards are rebuilt.
  const grab = fly && st && !st.is_hit ? grabVictim(st.evicted_from_slot) : null;
  renderDock();
  renderTimeline(sim);
  $('stepLbl').textContent = `step ${state.cursor} / ${sim.reference.length}`;
  renderExplain(sim, st, changed);
  renderNextUp(sim, st);
  renderPredict(sim);
  renderFrames(sim, st, changed);
  renderTransfer(st, changed);
  keepHidden();
  if (fly && st) play(grab, st, state.speedMs);
  renderCounts();
  setText($('playBtn'), state.playing ? '❚❚ Pause' : '▶ Play');
}
