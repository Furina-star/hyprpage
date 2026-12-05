// Simulate view: timeline, explanation, VRAM frames, playback state and running counts.

import { CATALOG, appName, appOf } from '../core/apps';
import { scoreText } from '../core/predict';
import { appIcon, markIcon } from '../core/icons';
import { termHtml, word } from '../core/help';
import { orderedPolicies, pageLabel, spokenName, upper } from '../core/presets';
import { currentSim, currentStep, state } from '../core/state';
import { pct } from '../core/export';
import type { PolicyId, Simulation, Step } from '../core/types';
import { hideTip } from './hints';
import { renderLanes } from './lanes';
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
let drawnBase = '';
let drawnCursor = 0;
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
function explainHtml(sim: Simulation, st: Step | null): string {
  const plain = state.explain === 'plain';
  if (!st) {
    return plain
      ? `<p>${sim.reference.length} requests, ${sim.frame_count} memory slots, ${upper(state.policy)}. ${state.predict && state.cursor === state.revealed ? 'Decide what the first request does.' : 'Press Next ▶ to see the first decision.'}</p>`
      : `<pre>READY policy=${state.policy} frames=${sim.frame_count} refs=[${sim.reference.join(',')}]</pre>`;
  }
  if (plain) return `<p><b class="verdict">${st.is_hit ? 'HIT.' : 'MISS.'}</b> ${termHtml(plainWithApps(st.plain_reason, state.labels), state.hints)}</p>`;
  // The queue line names the next victim, so Predict mode leaves it out.
  const next = st.next_evict_slot === null ? '-' : `f${st.next_evict_slot}`;
  const queue = state.predict ? '' : `\nqueue=[${st.order_queue.join(',')}] next_evict=${next}`;
  return `<pre>[t${String(st.step).padStart(2, '0')}] ${termHtml(st.tech_reason, state.hints)}${queue}</pre>`;
}

// Draw the sentence; a redraw of the same step is not written again, so it is not announced twice.
function renderExplain(sim: Simulation, st: Step | null, changed: boolean, animate: boolean): void {
  const html = explainHtml(sim, st);
  const right = st && state.predict ? state.score.get(st.step) : undefined;
  const feedback = right === undefined ? '' : `<span class="judge ${right ? 'ok' : 'no'}">${right ? 'Right.' : 'Wrong.'}</span> `;
  if (changed || feedback + html !== shownExplain) {
    hideTip();
    $('explain').innerHTML = shownExplain = feedback + html;
  }
  $('say').className = `say ${st ? (st.is_hit ? 'hit' : 'miss') : 'idle'}${animate ? ' fx' : ''}`;
  markOn('explain', state.explain);
}

// What the request at `cursor` asks for, and whether it is already in a frame.
function nextUpText(sim: Simulation, st: Step | null, cursor: number): string {
  const page = sim.reference[cursor];
  if (page === undefined) return 'Run complete. Open Analyze for the results.';
  const loaded = st?.frames.some((f) => f?.page_id === page);
  return `Next: ${spokenName(page, state.labels)}, ${loaded ? 'already loaded' : 'not loaded'}.`;
}

// What the following request asks for.
function renderNextUp(sim: Simulation, st: Step | null): void {
  $('nextUp').textContent = nextUpText(sim, st, state.cursor);
}

// The explanation box is as tall as its longest step, so nothing below it moves while a run plays.
let fitKey = '';
function fitSay(sim: Simulation): void {
  const say = $('say');
  const width = say.offsetWidth;
  if (!width) return;
  const key = `${state.version}|${state.policy}|${sim.frame_count}|${state.explain}|${state.predict}|${state.labels}|${state.hints}|${width}`;
  if (key === fitKey) return;
  fitKey = key;
  // A hidden copy of the box takes each step's text in turn; the tallest wins.
  const probe = say.cloneNode(true) as HTMLElement;
  probe.removeAttribute('id');
  probe.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;min-height:0;width:${width}px`;
  const text = probe.querySelector<HTMLElement>('.explain')!;
  const next = probe.querySelector<HTMLElement>('.next-up')!;
  say.after(probe);
  const judged = state.predict ? '<span class="judge ok">Right.</span> ' : '';
  let tallest = 0;
  for (let i = -1; i < sim.steps.length; i++) {
    const st = i < 0 ? null : sim.steps[i];
    text.innerHTML = judged + explainHtml(sim, st);
    next.textContent = nextUpText(sim, st, i + 1);
    tallest = Math.max(tallest, probe.getBoundingClientRect().height);
  }
  probe.remove();
  say.style.minHeight = `${Math.ceil(tallest)}px`;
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

// A card's name with its word in its own span, so a narrow card can keep only the number.
const slotName = (i: number | null): string =>
  `<span class="slot-name"><span class="slot-word">${state.explain === 'plain' ? word('slot', 'plain') + ' ' : word('slot', 'tech')}</span>${i}</span>`;

// A card's status as an icon; the words stay in the tooltip and as hidden text for screen readers.
const mark = (kind: 'hit' | 'loaded' | 'victim', words: string): string =>
  `<span class="tag ${kind}" title="${words}">${markIcon(kind)}<span class="sr">${words}</span></span>`;

// Memory cards for the current step.
function renderFrames(sim: Simulation, st: Step | null, animate: boolean): void {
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
        return `<div class="card empty" data-slot="${i}"><div class="card-head">${slotName(i)}</div><div class="card-id">—</div><div class="card-app">free</div><div class="card-meta">&nbsp;</div></div>`;
      const cls: string[] = [];
      const tags: string[] = [];
      if (st && i === st.hit_or_loaded_slot) {
        const kind = st.is_hit ? 'hit' : 'loaded';
        cls.push(kind);
        if (animate) cls.push('fx');
        tags.push(mark(kind, kind.toUpperCase()));
      }
      if (!state.predict && st && i === st.next_evict_slot) {
        cls.push('victim');
        tags.push(mark('victim', word('kicked', state.explain)));
      }
      const verb = state.explain === 'plain' ? 'kick out' : 'evict';
      const pick = state.pendingMiss ? `<button class="btn pick" data-action="victim" data-v="${i}" aria-label="${verb} ${head(i)}" title="${verb} ${head(i)}"><span class="pick-verb">${verb} </span>${head(i)}</button>` : '';
      // The icon is trusted markup; only the label text is escaped.
      const apps = state.labels === 'apps';
      const app = apps ? esc(appName(f.page_id)) : `page ${f.page_id}`;
      // The icon (or the number, without apps) is the part that flies in and out; see views/lanes.ts.
      const id = apps
        ? `<span class="mark hand">${appIcon(appOf(f.page_id))}</span><span class="num">${f.page_id}</span>`
        : `<span class="num hand">${f.page_id}</span>`;
      // The in / used / freq line shows in Technical mode; the tooltip carries it otherwise.
      const meta = `in: t${f.loaded_at} · used: t${f.last_used_at} · freq: ${f.freq}`;
      return (
        `<div class="card ${cls.join(' ')}" data-slot="${i}" title="${meta}"><div class="card-head">${slotName(i)}<span class="tags">${tags.join('')}</span></div>` +
        `<div class="card-id">${id}</div><div class="card-app">${app}</div>` +
        `<div class="card-meta">${meta}</div>${pick}</div>`
      );
    })
    .join('');
  fitCards();
  followPick(was);
}

// The cards share one row in equal columns and shrink as slots are added; only a window too narrow for 66 px each
// (not a phone, which stacks and scrolls as a page) swaps them for slim columns.
function fitCards(): void {
  const f = $('frames');
  const width = f.clientWidth;
  f.style.setProperty('--n', String(f.children.length));
  if (width) f.classList.toggle('many', !matchMedia('(max-width: 700px)').matches && f.children.length * 74 - 8 > width);
}

// Which page moved between swap and VRAM on this step; a hit moves nothing, so its line stays empty.
function renderTransfer(st: Step | null, animate: boolean): void {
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
  $('swap').classList.toggle('fx', animate && st !== null && st.evicted_page !== null);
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

// A new window width can re-wrap the text, so the box is measured again.
window.addEventListener('resize', () => {
  if (state.solved && $('say').offsetWidth) fitSay(currentSim());
  fitCards();
});

// Draw the whole Simulate view for the current cursor.
export function renderSimulate(): void {
  const sim = currentSim();
  const st = currentStep();
  const key = `${state.version}|${state.policy}|${state.frames}|${state.cursor}`;
  const changed = key !== drawnStep;
  // Going back to an earlier step of the same run redraws at once: nothing fades, washes or flies.
  const base = `${state.version}|${state.policy}|${state.frames}`;
  const back = changed && base === drawnBase && state.cursor < drawnCursor;
  drawnStep = key;
  drawnBase = base;
  drawnCursor = state.cursor;
  if (changed) $('view-simulate').classList.toggle('still', back);
  const animate = changed && !back;
  renderDock();
  renderTimeline(sim);
  $('stepLbl').textContent = `step ${state.cursor} / ${sim.reference.length}`;
  fitSay(sim);
  renderExplain(sim, st, changed, animate);
  renderNextUp(sim, st);
  renderPredict(sim);
  renderFrames(sim, st, animate);
  renderTransfer(st, animate);
  renderLanes(st, sim.reference[state.cursor], st ? st.swap_disk : [], key, changed);
  renderCounts();
  setText($('playBtn'), state.playing ? '❚❚ Pause' : '▶ Play');
}
