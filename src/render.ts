// DOM rendering for hyprpage: WaySplit panes, TmuxGrid cards, trace tables and exports.

import { APPS, POLICIES, appGlyph, appName, type PolicyId } from './presets';

export interface FrameSlot {
  page_id: number;
  loaded_at: number;
  last_used_at: number;
  freq: number;
}

export interface Step {
  step: number;
  page_ref: number;
  is_hit: boolean;
  hit_or_loaded_slot: number;
  evicted_page: number | null;
  evicted_from_slot: number | null;
  frames: (FrameSlot | null)[];
  next_evict_slot: number | null;
  order_queue: number[];
  swap_disk: number[];
  plain_reason: string;
  tech_reason: string;
}

export interface Simulation {
  policy: PolicyId;
  frame_count: number;
  reference: number[];
  steps: Step[];
  hits: number;
  misses: number;
  hit_ratio: number;
  miss_ratio: number;
  thrashing: boolean;
}

export interface CompareAll {
  results: Simulation[];
  solve_ms: number;
}

export interface BeladyReport {
  faults: { frames: number; faults: number }[];
  anomalies: { from: number; to: number; faults_from: number; faults_to: number }[];
  detected: boolean;
}

export type Labels = 'apps' | 'raw';
export type TraceTab = 'matrix' | 'exam' | 'audit';

// Everything the renderer needs for one frame of UI.
export interface View {
  policy: PolicyId;
  defaultPolicy: PolicyId;
  sims: Record<PolicyId, Simulation>;
  hitPrefix: Record<PolicyId, Uint16Array>;
  cursor: number;
  labels: Labels;
  explain: 'plain' | 'tech';
  trace: TraceTab;
  playing: boolean;
  solveMs: number;
  eat: { demand: number; tlb: number; ma: number };
  belady: BeladyReport | null;
}

const QUEUE_HINT: Record<PolicyId, string> = {
  fifo: 'oldest → newest',
  lru: 'LRU → MRU',
  lfu: 'min freq → max (FIFO ties)',
  mfu: 'max freq → min (FIFO ties)',
};

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export const upper = (p: PolicyId) => p.toUpperCase();

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Block bar like ████░░░░ for a 0..1 fraction.
export function bar(frac: number, width = 16): string {
  const n = Math.max(0, Math.min(width, Math.round(frac * width)));
  return '█'.repeat(n) + '░'.repeat(width - n);
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

// Page label honoring the Apps+ID / Raw ID toggle.
export function pageLabel(id: number, labels: Labels): string {
  return labels === 'apps' ? `${id}:${appName(id)}` : `${id}`;
}

const usesFreq = (p: PolicyId) => p === 'lfu' || p === 'mfu';

// Frame cell text, adding (freq) for LFU/MFU.
function cellText(f: FrameSlot | null, policy: PolicyId): string {
  if (!f) return '·';
  return usesFreq(policy) ? `${f.page_id}(${f.freq})` : `${f.page_id}`;
}

// Plain reasons gain app names in Apps+ID mode.
function plainWithApps(text: string, labels: Labels): string {
  if (labels === 'raw') return text;
  return text.replace(/\b([Pp]age) (\d+)/g, (_, w, d) => `${w} ${d} (${appName(Number(d))})`);
}

// Static dock buttons, rendered once.
export function renderDock(): void {
  $('dock').innerHTML = APPS.map(
    (a, i) =>
      `<button class="dock-app" data-action="dock" data-v="${i}" title="Reference page ${i} (${a.name})">` +
      `<span class="ws">${i}</span><span class="glyph">${a.glyph}</span>${a.name}</button>`,
  ).join('');
}

export function renderHeader(v: View, total: number): void {
  $('tabs').innerHTML = POLICIES.map(
    (p, i) =>
      `<button class="tab${p === v.policy ? ' active' : ''}" data-action="policy" data-v="${p}">` +
      `${i + 1}:${upper(p)}${p === v.defaultPolicy ? '*' : ''}</button>`,
  ).join('');
  const pin = $('pinBtn') as HTMLButtonElement;
  const pinned = v.policy === v.defaultPolicy;
  pin.textContent = pinned ? `★ ${upper(v.policy)} is default` : `☆ pin ${upper(v.policy)} default`;
  pin.classList.toggle('on', pinned);
  $('playBtn').textContent = v.playing ? '❚❚ Pause' : '▶ Play';
  const scrub = $('scrub') as HTMLInputElement;
  scrub.max = String(total);
  scrub.value = String(v.cursor);
  $('stepLbl').textContent = `t${v.cursor}/${total}`;
  for (const b of document.querySelectorAll<HTMLElement>('[data-action="labels"]'))
    b.classList.toggle('on', b.dataset.v === v.labels);
  for (const b of document.querySelectorAll<HTMLElement>('[data-action="explain"]'))
    b.classList.toggle('on', b.dataset.v === v.explain);
  for (const b of document.querySelectorAll<HTMLElement>('[data-action="trace"]'))
    b.classList.toggle('on', b.dataset.v === v.trace);
}

// VRAM cards, swap transfer strip and swap tray for the current step.
export function renderFrames(v: View): void {
  const sim = v.sims[v.policy];
  const st = v.cursor > 0 ? sim.steps[v.cursor - 1] : null;
  const frames: (FrameSlot | null)[] = st ? st.frames : Array(sim.frame_count).fill(null);
  const queue = st ? st.order_queue : [];
  $('queue').textContent = `queue [${queue.join(' ')}] ${QUEUE_HINT[v.policy]}`;

  $('frames').innerHTML = frames
    .map((f, i) => {
      const tags: string[] = [];
      let cls = '';
      if (st && i === st.hit_or_loaded_slot) {
        cls = st.is_hit ? 'hit' : 'loaded';
        tags.push(st.is_hit ? '<span class="tag hit">HIT</span>' : '<span class="tag loaded">LOADED</span>');
      }
      if (st && i === st.next_evict_slot) {
        cls ||= 'evict';
        tags.push('<span class="tag evict">EVICT NEXT</span>');
      }
      if (!f) {
        return `<div class="card empty"><div class="card-head"><span>F${i}</span></div><div class="card-id">—</div><div class="card-app">free</div><div class="card-meta">&nbsp;</div></div>`;
      }
      const app = v.labels === 'apps' ? `${appGlyph(f.page_id)} ${appName(f.page_id)}` : `page ${f.page_id}`;
      return (
        `<div class="card ${cls}"><div class="card-head"><span>F${i}</span>${tags.join('')}</div>` +
        `<div class="card-id">${f.page_id}</div><div class="card-app">${esc(app)}</div>` +
        `<div class="card-meta">in: t${f.loaded_at} · used: t${f.last_used_at} · freq: ${f.freq}</div></div>`
      );
    })
    .join('');

  const L = (p: number) => esc(pageLabel(p, v.labels));
  let transfer: string;
  if (!st) transfer = '<span class="muted">t0 · VRAM empty, press Next or click a dock app</span>';
  else if (st.is_hit)
    transfer = `<span class="tag hit">HIT</span> <b>${L(st.page_ref)}</b> served from F${st.hit_or_loaded_slot} · no swap transfer`;
  else if (st.evicted_page === null)
    transfer = `<span class="tag loaded">MISS</span> swap ──▶ <b>${L(st.page_ref)}</b> ──▶ F${st.hit_or_loaded_slot} <span class="muted">(free frame)</span>`;
  else
    transfer =
      `<span class="tag evict">MISS</span> F${st.evicted_from_slot} <b>${L(st.evicted_page)}</b> ──▶ swap` +
      `<span class="sep">│</span>swap ──▶ <b>${L(st.page_ref)}</b> ──▶ F${st.hit_or_loaded_slot}`;
  $('transfer').innerHTML = transfer;

  const disk = st ? st.swap_disk : [];
  $('swap').innerHTML =
    `<span class="swap-label">SWAP DISK</span>` +
    (disk.length
      ? disk.map((p) => `<span class="chip">${L(p)}</span>`).join('')
      : '<span class="muted">empty</span>');
}

export function renderExplain(v: View): void {
  const sim = v.sims[v.policy];
  const st = v.cursor > 0 ? sim.steps[v.cursor - 1] : null;
  if (!st) {
    $('explain').innerHTML =
      v.explain === 'plain'
        ? `<p>${sim.reference.length} workspace requests are queued for ${sim.frame_count} VRAM frames using <b>${upper(v.policy)}</b>. Step forward to watch each decision.</p>`
        : `<pre>READY policy=${v.policy} frames=${sim.frame_count} refs=[${sim.reference.join(',')}]</pre>`;
    return;
  }
  const head = `<div class="explain-head"><span class="tag ${st.is_hit ? 'hit' : 'evict'}">${st.is_hit ? 'HIT' : 'MISS'}</span> t${st.step} · ref <b>${esc(pageLabel(st.page_ref, v.labels))}</b></div>`;
  $('explain').innerHTML =
    head +
    (v.explain === 'plain'
      ? `<p>${esc(plainWithApps(st.plain_reason, v.labels))}</p>`
      : `<pre>[t${String(st.step).padStart(2, '0')}] ${esc(st.tech_reason)}\nqueue=[${st.order_queue.join(',')}] next_evict=${st.next_evict_slot === null ? '-' : 'f' + st.next_evict_slot}</pre>`);
}

export function renderMetrics(v: View): void {
  const sim = v.sims[v.policy];
  const n = sim.reference.length;
  const k = v.cursor;
  const hits = v.hitPrefix[v.policy][k];
  const misses = k - hits;
  const hr = k ? hits / k : 0;
  $('kHits').textContent = String(hits);
  $('kMiss').textContent = String(misses);
  $('kHitBar').textContent = bar(hr);
  $('kMissBar').textContent = bar(k ? 1 - hr : 0);
  $('kHitSub').textContent = `${pct(hr)} @t${k} · final ${sim.hits}H ${pct(sim.hit_ratio)}`;
  $('kMissSub').textContent = `${pct(k ? 1 - hr : 0)} @t${k} · final ${sim.misses}M ${pct(sim.miss_ratio)}`;
  const ns = v.eat.demand;
  $('kEat').textContent = ns >= 1e6 ? `${(ns / 1e6).toFixed(3)} ms` : `${ns.toFixed(1)} ns`;
  $('kEatSub').textContent = `p=${sim.miss_ratio.toFixed(3)} · ${(ns / Math.max(v.eat.ma, 1e-9)).toFixed(0)}× slower than ma`;
  $('kTlb').textContent = `EAT_tlb = ${v.eat.tlb.toFixed(2)} ns`;
  const badge = $('kThrash');
  badge.textContent = sim.thrashing ? 'THRASHING' : 'STABLE';
  badge.className = `badge ${sim.thrashing ? 'bad' : 'good'}`;
  $('kThrashSub').textContent = `miss ratio ${pct(sim.miss_ratio)} ${sim.miss_ratio >= 0.75 ? '≥' : '<'} 75% · ${n} refs / ${sim.frame_count} frames`;

  const b = v.belady;
  if (!b) {
    $('belady').innerHTML = '';
    return;
  }
  const max = Math.max(1, ...b.faults.map((f) => f.faults));
  const bad = new Set(b.anomalies.map((a) => a.to));
  $('belady').innerHTML =
    `<div class="${b.detected ? 'warn' : 'ok'}">${
      b.detected
        ? `▲ anomaly: ${b.anomalies.map((a) => `${a.from}→${a.to} (${a.faults_from}→${a.faults_to})`).join(', ')}`
        : '✓ no anomaly in FIFO 1..8'
    }</div>` +
    b.faults
      .map(
        (f) =>
          `<div class="brow${bad.has(f.frames) ? ' bad' : ''}"><span>f=${f.frames}</span><span class="blk">${bar(f.faults / max, 12)}</span><span>${f.faults}</span></div>`,
      )
      .join('');
}

// Scoreboard: final faults per policy plus live faults at the cursor.
export function renderScore(v: View): void {
  const n = v.sims.fifo.reference.length || 1;
  const best = Math.min(...POLICIES.map((p) => v.sims[p].misses));
  $('score').innerHTML = POLICIES.map((p) => {
    const s = v.sims[p];
    const live = v.cursor - v.hitPrefix[p][v.cursor];
    const cls = [p === v.policy ? 'active' : '', s.misses === best ? 'best' : ''].join(' ');
    return (
      `<button class="srow ${cls}" data-action="policy" data-v="${p}">` +
      `<span class="sname">${upper(p)}${p === v.defaultPolicy ? '*' : ''}</span>` +
      `<span class="blk">${bar(s.misses / n, 20)}</span>` +
      `<span class="scount">${s.misses}M/${s.hits}H</span>` +
      `<span class="slive">live ${live}M @t${v.cursor}</span>` +
      `<span class="sbest">${s.misses === best ? '◆ lowest' : ''}</span></button>`
    );
  }).join('');
}

// Build the active trace view; cursor highlighting is applied by syncTrace.
export function renderTrace(v: View): void {
  const sim = v.sims[v.policy];
  const el = $('trace');
  const L = (p: number) => esc(pageLabel(p, v.labels));
  if (v.trace === 'matrix') {
    const fr = Array.from({ length: sim.frame_count }, (_, i) => i);
    const cols = sim.steps;
    const head =
      `<tr><th class="rh">t</th>${cols.map((s) => `<th data-col="${s.step}">${s.step}</th>`).join('')}</tr>` +
      `<tr><th class="rh">Ref</th>${cols.map((s) => `<th data-col="${s.step}" class="ref">${s.page_ref}</th>`).join('')}</tr>` +
      (v.labels === 'apps'
        ? `<tr><th class="rh">App</th>${cols.map((s) => `<td data-col="${s.step}" class="app">${esc(appName(s.page_ref))}</td>`).join('')}</tr>`
        : '');
    const rows = fr
      .map(
        (i) =>
          `<tr><th class="rh">F${i}</th>${cols
            .map((s) => {
              const c = i === s.hit_or_loaded_slot ? (s.is_hit ? ' hit' : ' loaded') : '';
              return `<td data-col="${s.step}" class="${c}">${cellText(s.frames[i], v.policy)}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('');
    const hm = `<tr><th class="rh">H/M</th>${cols.map((s) => `<td data-col="${s.step}" class="${s.is_hit ? 'h' : 'm'}">${s.is_hit ? 'H' : 'M'}</td>`).join('')}</tr>`;
    const ev = `<tr><th class="rh">Evict</th>${cols.map((s) => `<td data-col="${s.step}" class="ev">${s.evicted_page ?? ''}</td>`).join('')}</tr>`;
    el.innerHTML = `<div class="scroll-x"><table class="matrix">${head}${rows}${hm}${ev}</table></div>`;
  } else if (v.trace === 'exam') {
    const fh = Array.from({ length: sim.frame_count }, (_, i) => `<th>F${i}</th>`).join('');
    el.innerHTML =
      `<div class="scroll-y"><table class="exam"><thead><tr><th>Step</th><th>Ref</th>${fh}<th>Status</th><th>Evicted</th><th>Reason / Queue</th></tr></thead><tbody>` +
      sim.steps
        .map(
          (s) =>
            `<tr data-col="${s.step}"><td>${s.step}</td><td>${L(s.page_ref)}</td>` +
            s.frames.map((f) => `<td>${cellText(f, v.policy)}</td>`).join('') +
            `<td class="${s.is_hit ? 'h' : 'm'}">${s.is_hit ? 'HIT' : 'MISS'}</td><td>${s.evicted_page === null ? '—' : L(s.evicted_page)}</td>` +
            `<td class="reason">${esc(v.explain === 'plain' ? plainWithApps(s.plain_reason, v.labels) : s.tech_reason)}<br><span class="muted">queue [${s.order_queue.join(' ')}]</span></td></tr>`,
        )
        .join('') +
      '</tbody></table></div>';
  } else {
    el.innerHTML =
      `<div class="scroll-y audit"><div class="log-line muted">$ hyprpage --policy ${v.policy} --frames ${sim.frame_count} --refs ${sim.reference.join(',')}</div>` +
      sim.steps
        .map(
          (s) =>
            `<div class="log-line ${s.is_hit ? 'h' : 'm'}" data-col="${s.step}">[t${String(s.step).padStart(2, '0')}] ${esc(s.tech_reason)} <span class="muted">queue=[${s.order_queue.join(',')}] swap=[${s.swap_disk.join(',')}]</span></div>`,
        )
        .join('') +
      `<div class="log-line muted">-- ${sim.hits} hits / ${sim.misses} misses · hit ${pct(sim.hit_ratio)} · miss ${pct(sim.miss_ratio)}${sim.thrashing ? ' · THRASHING' : ''}</div></div>`;
  }
}

// Scroll a child into view inside its own scroll container only (never the page).
function keepVisible(box: HTMLElement, child: HTMLElement): void {
  const b = box.getBoundingClientRect();
  const c = child.getBoundingClientRect();
  if (c.left < b.left + 40) box.scrollLeft -= b.left + 40 - c.left;
  else if (c.right > b.right - 40) box.scrollLeft += c.right - b.right + 40;
  if (c.top < b.top + 30) box.scrollTop -= b.top + 30 - c.top;
  else if (c.bottom > b.bottom) box.scrollTop += c.bottom - b.bottom;
}

// Toggle active / future classes for the cursor without rebuilding the table.
export function syncTrace(cursor: number): void {
  const el = $('trace');
  let first: HTMLElement | null = null;
  for (const c of el.querySelectorAll<HTMLElement>('[data-col]')) {
    const col = Number(c.dataset.col);
    c.classList.toggle('active', col === cursor);
    c.classList.toggle('future', col > cursor);
    if (col === cursor && !first) first = c;
  }
  const box = el.firstElementChild as HTMLElement | null;
  if (box && first) keepVisible(box, first);
}

export function renderStatus(v: View): void {
  const sim = v.sims[v.policy];
  const wins = POLICIES.map(
    (p, i) =>
      `<span class="win${p === v.policy ? ' active' : ''}">${i + 1}:${upper(p)}${p === v.defaultPolicy ? '*' : ''}</span>`,
  ).join('');
  $('status').innerHTML =
    `<span class="sess">[hyprpage]</span>${wins}<span class="spacer"></span>` +
    `<span>engine: rust-wasm | solve: ${v.solveMs.toFixed(2)}ms</span>` +
    `<span>step ${v.cursor}/${sim.reference.length}</span><span>frames ${sim.frame_count}</span>` +
    `<span class="keys">1-4 policy · Space play · ←/→ h/l step · r reset · t theme</span>`;
}

// Vertical exam table as rows of plain cells (shared by Markdown + CSV).
function examRows(sim: Simulation, labels: Labels): string[][] {
  const head = ['Step', 'Ref', ...Array.from({ length: sim.frame_count }, (_, i) => `F${i}`), 'Status', 'Evicted', 'Queue', 'Reason'];
  const body = sim.steps.map((s) => [
    String(s.step),
    pageLabel(s.page_ref, labels),
    ...s.frames.map((f) => (f ? cellText(f, sim.policy) : '-')),
    s.is_hit ? 'HIT' : 'MISS',
    s.evicted_page === null ? '-' : pageLabel(s.evicted_page, labels),
    s.order_queue.join(' '),
    s.tech_reason,
  ]);
  return [head, ...body];
}

export function toMarkdown(sim: Simulation, labels: Labels): string {
  const [head, ...body] = examRows(sim, labels);
  const line = (r: string[]) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;
  return [
    `**${upper(sim.policy)}** · ${sim.frame_count} frames · refs \`${sim.reference.join(', ')}\``,
    '',
    line(head),
    line(head.map(() => '---')),
    ...body.map(line),
    '',
    `**Hits:** ${sim.hits} · **Misses:** ${sim.misses} · **Hit ratio:** ${pct(sim.hit_ratio)} · **Miss ratio:** ${pct(sim.miss_ratio)}`,
  ].join('\n');
}

export function toCsv(sim: Simulation, labels: Labels): string {
  const q = (c: string) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return examRows(sim, labels)
    .map((r) => r.map(q).join(','))
    .join('\n') + '\n';
}
