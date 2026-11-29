// Table view: horizontal matrix, vertical exam table and audit log of every step.

import { cellText, pct } from '../core/export';
import { appName } from '../core/apps';
import { pageLabel } from '../core/presets';
import { currentSim, state } from '../core/state';
import type { Simulation } from '../core/types';
import { $, esc, keepVisible, markOn, plainWithApps } from './dom';

let traceKey = '';
let shownCursor = -1;

// Frames as rows, steps as columns.
function matrix(sim: Simulation): string {
  const cols = sim.steps;
  const row = (head: string, cell: (s: (typeof cols)[number]) => string) =>
    `<tr><th class="rh">${head}</th>${cols.map(cell).join('')}</tr>`;
  const frames = Array.from({ length: sim.frame_count }, (_, i) =>
    row(`F${i}`, (s) => {
      const c = i === s.hit_or_loaded_slot ? (s.is_hit ? 'hit' : 'loaded') : '';
      return `<td data-col="${s.step}" class="${c}">${cellText(s.frames[i], sim.policy)}</td>`;
    }),
  ).join('');
  return (
    '<div class="scroll-x"><table class="matrix">' +
    row('t', (s) => `<th data-col="${s.step}">${s.step}</th>`) +
    row('Ref', (s) => `<th data-col="${s.step}" class="ref">${s.page_ref}</th>`) +
    (state.labels === 'apps' ? row('App', (s) => `<td data-col="${s.step}" class="app">${esc(appName(s.page_ref))}</td>`) : '') +
    frames +
    row('H/M', (s) => `<td data-col="${s.step}" class="${s.is_hit ? 'h' : 'm'}">${s.is_hit ? 'H' : 'M'}</td>`) +
    row('Evict', (s) => `<td data-col="${s.step}" class="ev">${s.evicted_page ?? ''}</td>`) +
    '</table></div>'
  );
}

// One row per step, as written in an exam answer.
function exam(sim: Simulation): string {
  const label = (p: number) => esc(pageLabel(p, state.labels));
  const heads = Array.from({ length: sim.frame_count }, (_, i) => `<th>F${i}</th>`).join('');
  const rows = sim.steps
    .map(
      (s) =>
        `<tr data-col="${s.step}"><td>${s.step}</td><td>${label(s.page_ref)}</td>` +
        s.frames.map((f) => `<td>${cellText(f, sim.policy)}</td>`).join('') +
        `<td class="${s.is_hit ? 'h' : 'm'}">${s.is_hit ? 'HIT' : 'MISS'}</td><td>${s.evicted_page === null ? '—' : label(s.evicted_page)}</td>` +
        `<td class="reason">${esc(state.explain === 'plain' ? plainWithApps(s.plain_reason, state.labels) : s.tech_reason)}<br><span class="muted">queue [${s.order_queue.join(' ')}]</span></td></tr>`,
    )
    .join('');
  return `<div class="scroll-y"><table class="exam"><thead><tr><th>Step</th><th>Ref</th>${heads}<th>Status</th><th>Evicted</th><th>Reason / Queue</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Terminal-style log of the engine's decisions.
function audit(sim: Simulation): string {
  const lines = sim.steps
    .map(
      (s) =>
        `<div class="log-line ${s.is_hit ? 'h' : 'm'}" data-col="${s.step}">[t${String(s.step).padStart(2, '0')}] ${esc(s.tech_reason)} <span class="muted">queue=[${s.order_queue.join(',')}] swap=[${s.swap_disk.join(',')}]</span></div>`,
    )
    .join('');
  return (
    `<div class="scroll-y audit"><div class="log-line muted">$ hyprpage --policy ${sim.policy} --frames ${sim.frame_count} --refs ${sim.reference.join(',')}</div>` +
    lines +
    `<div class="log-line muted">-- ${sim.hits} hits / ${sim.misses} misses · hit ${pct(sim.hit_ratio)} · miss ${pct(sim.miss_ratio)}${sim.thrashing ? ' · THRASHING' : ''}</div></div>`
  );
}

// Toggle active / future classes for the cursor without rebuilding the table.
function syncTrace(box: HTMLElement): void {
  let first: HTMLElement | null = null;
  for (const c of box.querySelectorAll<HTMLElement>('[data-col]')) {
    const col = Number(c.dataset.col);
    c.classList.toggle('active', col === state.cursor);
    c.classList.toggle('future', col > state.cursor);
    if (col === state.cursor && !first) first = c;
  }
  const scroller = box.firstElementChild as HTMLElement | null;
  if (state.cursor !== shownCursor && scroller && first) {
    shownCursor = state.cursor;
    keepVisible(scroller, first);
  }
}

// Draw the trace; rebuild only when its inputs change.
export function renderTable(): void {
  const sim = currentSim();
  const box = $('trace');
  const key = `${state.version}|${state.policy}|${state.trace}|${state.labels}|${state.explain}`;
  if (key !== traceKey) {
    traceKey = key;
    shownCursor = -1;
    box.innerHTML = { matrix, exam, audit }[state.trace](sim);
  }
  markOn('trace', state.trace);
  syncTrace(box);
}
