// Simulate view: timeline, explanation, VRAM frames, playback state and running counts.

import { CATALOG, MAX_PAGES, MIN_PAGES, appName, appOf } from '../core/apps';
import { scoreText } from '../core/predict';
import { appIcon } from '../core/icons';
import { POLICIES, pageLabel, spokenName, upper } from '../core/presets';
import { currentSim, currentStep, state } from '../core/state';
import { pct } from '../core/export';
import type { PolicyId, Simulation, Step } from '../core/types';
import { $, esc, keepVisible, markOn, plainWithApps } from './dom';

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

let dockApps: number[] | null = null;
// Pages drawn so far; ones added after that pop in.
let shownPages = 0;

// One drop-down per page. Fields come and go at the end, so the others keep keyboard focus.
function syncAppFields(): void {
  const fields = $('appsEditor').querySelectorAll('.field');
  for (let i = state.apps.length; i < fields.length; i++) fields[i].remove();
  const options = CATALOG.map((name, i) => `<option value="${i}">${name}</option>`).join('');
  const fx = fields.length ? ' fx' : '';
  for (let page = fields.length; page < state.apps.length; page++)
    $('pageButtons').insertAdjacentHTML(
      'beforebegin',
      `<label class="field${fx}"><span class="muted">page ${page}</span><select id="app-${page}" data-page="${page}">${options}</select></label>`,
    );
  state.apps.forEach((app, page) => ($<HTMLSelectElement>(`app-${page}`).value = String(app)));
  // Marked, not disabled, so a button at its limit keeps keyboard focus.
  const atLimit = (action: string, at: number) =>
    document.querySelector(`[data-action="${action}"]`)!.setAttribute('aria-disabled', String(state.apps.length === at));
  atLimit('remove-page', MIN_PAGES);
  atLimit('add-page', MAX_PAGES);
}

// Dock buttons and the editor, redrawn only when the choice changes.
function renderDock(): void {
  $('appsEditor').hidden = !state.editingApps;
  const edit = document.querySelector('[data-action="edit-apps"]')!;
  edit.classList.toggle('on', state.editingApps);
  edit.setAttribute('aria-expanded', String(state.editingApps));
  if (dockApps === state.apps) return;
  dockApps = state.apps;
  syncAppFields();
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
      ? `<p>${sim.reference.length} requests, ${sim.frame_count} frames, ${upper(state.policy)}. ${state.predict && state.cursor === state.revealed ? 'Decide what the first request does.' : 'Press Next ▶ to see the first decision.'}</p>`
      : `<pre>READY policy=${state.policy} frames=${sim.frame_count} refs=[${sim.reference.join(',')}]</pre>`;
  } else if (plain) {
    html = `<p><b class="verdict">${st.is_hit ? 'HIT.' : 'MISS.'}</b> ${esc(plainWithApps(st.plain_reason, state.labels))}</p>`;
  } else {
    // The queue line names the next victim, so Predict mode leaves it out.
    const next = st.next_evict_slot === null ? '-' : `f${st.next_evict_slot}`;
    const queue = state.predict ? '' : `\nqueue=[${st.order_queue.join(',')}] next_evict=${next}`;
    html = `<pre>[t${String(st.step).padStart(2, '0')}] ${esc(st.tech_reason)}${queue}</pre>`;
  }
  const right = st && state.predict ? state.score.get(st.step) : undefined;
  const feedback = right === undefined ? '' : `<span class="judge ${right ? 'ok' : 'no'}">${right ? 'Right.' : 'Wrong.'}</span> `;
  $('explain').innerHTML = feedback + html;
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
    prompt.textContent = `Run complete. Score ${scoreText(state.score)}. Press Reset to try again.`;
  } else if (asking) {
    const name = spokenName(page, state.labels);
    prompt.textContent = state.pendingMiss
      ? `Which frame will be evicted for ${name}? Pick its card.`
      : `Request ${state.cursor + 1}: ${name}. Hit or miss?`;
  }
  // The guess buttons vanish at the end; keyboard focus moves to what comes next.
  if (done && $('guessBtns').contains(document.activeElement)) focusReset();

  const score = $('predictScore');
  score.hidden = !on;
  score.textContent = `score ${scoreText(state.score)}`;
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

// VRAM cards for the current step.
function renderFrames(sim: Simulation, st: Step | null, changed: boolean): void {
  const frames = st ? st.frames : Array(sim.frame_count).fill(null);
  $('queue').textContent = `queue [${st ? st.order_queue.join(' ') : ''}] ${QUEUE_HINT[state.policy]}`;
  const was = document.activeElement;
  $('frames').innerHTML = (frames as Step['frames'])
    .map((f, i) => {
      if (!f)
        return `<div class="card empty" data-slot="${i}"><div class="card-head">F${i}</div><div class="card-id">—</div><div class="card-app">free</div></div>`;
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
        tags.push('<span class="tag victim">first in line to evict</span>');
      }
      const pick = state.pendingMiss ? `<button class="btn pick" data-action="victim" data-v="${i}">evict F${i}</button>` : '';
      // The icon is trusted markup; only the label text is escaped.
      const app = state.labels === 'apps' ? `${appIcon(appOf(f.page_id))} ${esc(appName(f.page_id))}` : `page ${f.page_id}`;
      return (
        `<div class="card ${cls.join(' ')}" data-slot="${i}"><div class="card-head">F${i}<span class="tags">${tags.join('')}</span></div>` +
        `<div class="card-id">${f.page_id}</div><div class="card-app">${app}</div>` +
        `<div class="card-meta">in: t${f.loaded_at} · used: t${f.last_used_at} · freq: ${f.freq}</div>${pick}</div>`
      );
    })
    .join('');
  followPick(was);
}

// Which page moved between swap and VRAM on this step.
function renderTransfer(st: Step | null, changed: boolean): void {
  const label = (p: number) => `<b>${esc(pageLabel(p, state.labels))}</b>`;
  let html: string;
  if (!st) html = 'VRAM is empty';
  else if (st.is_hit) html = `${label(st.page_ref)} served from F${st.hit_or_loaded_slot} · no swap transfer`;
  else if (st.evicted_page === null)
    html = `swap ──▶ ${label(st.page_ref)} ──▶ F${st.hit_or_loaded_slot} (free frame)`;
  else
    html =
      `F${st.evicted_from_slot} ${label(st.evicted_page)} ──▶ swap · ` +
      `swap ──▶ ${label(st.page_ref)} ──▶ F${st.hit_or_loaded_slot}`;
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
  const hits = state.hitPrefix![state.policy][k];
  $('sofar').textContent = `so far: ${hits} hits · ${k - hits} misses`;
  $('sofarRatio').textContent = k ? `miss ratio ${pct((k - hits) / k)}` : '';
  $('liveAll').textContent = POLICIES.map((p) => `${upper(p)} ${k - state.hitPrefix![p][k]}M`).join(' · ');
}

// Draw the whole Simulate view for the current cursor.
export function renderSimulate(): void {
  const sim = currentSim();
  const st = currentStep();
  const key = `${state.version}|${state.policy}|${state.frames}|${state.cursor}`;
  const changed = key !== drawnStep;
  drawnStep = key;
  renderDock();
  renderTimeline(sim);
  $('stepLbl').textContent = `step ${state.cursor} / ${sim.reference.length}`;
  renderExplain(sim, st, changed);
  renderNextUp(sim, st);
  renderPredict(sim);
  renderFrames(sim, st, changed);
  renderTransfer(st, changed);
  renderCounts();
  $('playBtn').textContent = state.playing ? '❚❚ Pause' : '▶ Play';
}
