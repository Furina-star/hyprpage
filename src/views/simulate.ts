// Simulate view: timeline, explanation, VRAM frames, playback state and running counts.

import { APPS, POLICIES, appGlyph, appName, pageLabel, upper } from '../core/presets';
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

// Static dock buttons, rendered once.
export function renderDock(): void {
  $('dock').innerHTML = APPS.map(
    (a, i) =>
      `<button class="btn dock-app" data-action="dock" data-v="${i}" title="Reference page ${i} (${a.name})">` +
      `<span class="ws">${i}</span><span class="glyph">${a.glyph}</span>${a.name}</button>`,
  ).join('');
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
    if (i + 1 === state.cursor) now = chip;
  });
  // Follow the cursor only when it moved, so manual scrolling is not undone.
  if (state.cursor !== shownCursor) {
    shownCursor = state.cursor;
    if (now) keepVisible(box, now);
    else box.scrollLeft = 0;
  }
}

// The sentence saying what happened, or what to press at step 0.
function renderExplain(sim: Simulation, st: Step | null): void {
  const plain = state.explain === 'plain';
  let html: string;
  if (!st) {
    html = plain
      ? `<p>${sim.reference.length} requests, ${sim.frame_count} frames, ${upper(state.policy)}. Press Next ▶ to see the first decision.</p>`
      : `<pre>READY policy=${state.policy} frames=${sim.frame_count} refs=[${sim.reference.join(',')}]</pre>`;
  } else if (plain) {
    html = `<p><b class="verdict">${st.is_hit ? 'HIT.' : 'MISS.'}</b> ${esc(plainWithApps(st.plain_reason, state.labels))}</p>`;
  } else {
    const next = st.next_evict_slot === null ? '-' : `f${st.next_evict_slot}`;
    html = `<pre>[t${String(st.step).padStart(2, '0')}] ${esc(st.tech_reason)}\nqueue=[${st.order_queue.join(',')}] next_evict=${next}</pre>`;
  }
  $('explain').innerHTML = html;
  $('say').className = `say ${st ? (st.is_hit ? 'hit' : 'miss') : 'idle'}`;
  markOn('explain', state.explain);
}

// What the following request asks for, and whether it is already in a frame.
function renderNextUp(sim: Simulation, st: Step | null): void {
  const page = sim.reference[state.cursor];
  let text = 'Run complete. Open Analyze for the results.';
  if (page !== undefined) {
    const name = state.labels === 'apps' ? `${appName(page)} (${page})` : `page ${page}`;
    const loaded = st?.frames.some((f) => f?.page_id === page);
    text = `Next: ${name}, ${loaded ? 'already loaded' : 'not loaded'}.`;
  }
  $('nextUp').textContent = text;
}

// VRAM cards for the current step.
function renderFrames(sim: Simulation, st: Step | null): void {
  const frames = st ? st.frames : Array(sim.frame_count).fill(null);
  $('queue').textContent = `queue [${st ? st.order_queue.join(' ') : ''}] ${QUEUE_HINT[state.policy]}`;
  $('frames').innerHTML = (frames as Step['frames'])
    .map((f, i) => {
      if (!f)
        return `<div class="card empty" data-slot="${i}"><div class="card-head">F${i}</div><div class="card-id">—</div><div class="card-app">free</div></div>`;
      const cls: string[] = [];
      const tags: string[] = [];
      if (st && i === st.hit_or_loaded_slot) {
        const kind = st.is_hit ? 'hit' : 'loaded';
        cls.push(kind);
        tags.push(`<span class="tag ${kind}">${kind.toUpperCase()}</span>`);
      }
      if (st && i === st.next_evict_slot) {
        cls.push('victim');
        tags.push('<span class="tag victim">first in line to evict</span>');
      }
      const app = state.labels === 'apps' ? `${appGlyph(f.page_id)} ${appName(f.page_id)}` : `page ${f.page_id}`;
      return (
        `<div class="card ${cls.join(' ')}" data-slot="${i}"><div class="card-head">F${i}<span class="tags">${tags.join('')}</span></div>` +
        `<div class="card-id">${f.page_id}</div><div class="card-app">${esc(app)}</div>` +
        `<div class="card-meta">in: t${f.loaded_at} · used: t${f.last_used_at} · freq: ${f.freq}</div></div>`
      );
    })
    .join('');
}

// Which page moved between swap and VRAM on this step.
function renderTransfer(st: Step | null): void {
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

export function renderSimulate(): void {
  const sim = currentSim();
  const st = currentStep();
  renderTimeline(sim);
  $('stepLbl').textContent = `step ${state.cursor} / ${sim.reference.length}`;
  renderExplain(sim, st);
  renderNextUp(sim, st);
  renderFrames(sim, st);
  renderTransfer(st);
  renderCounts();
  $('playBtn').textContent = state.playing ? '❚❚ Pause' : '▶ Play';
}
