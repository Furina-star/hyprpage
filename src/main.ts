// hyprpage entry: app state, Rust/WASM engine bridge, events and keyboard shortcuts.

import './style.css';
import init, { belady_scan, compare_all, default_policy, eat_demand, eat_tlb } from './pkg/hyprpage_engine.js';
import { MAX_REFS, POLICIES, PRESETS, parseRefs, type PolicyId } from './presets';
import {
  renderDock,
  renderExplain,
  renderFrames,
  renderHeader,
  renderMetrics,
  renderScore,
  renderStatus,
  renderTrace,
  syncTrace,
  toCsv,
  toMarkdown,
  type BeladyReport,
  type CompareAll,
  type Labels,
  type Simulation,
  type TraceTab,
  type View,
} from './render';

const KEY = { def: 'hyprpage.default', theme: 'hyprpage.theme', labels: 'hyprpage.labels' };
const MIN_FRAMES = 2;
const MAX_FRAMES = 6;

const isPolicy = (s: string | null): s is PolicyId => !!s && (POLICIES as string[]).includes(s);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const state = {
  policy: 'fifo' as PolicyId,
  defaultPolicy: 'fifo' as PolicyId,
  frames: 3,
  refs: [] as number[],
  sims: null as Record<PolicyId, Simulation> | null,
  hitPrefix: null as Record<PolicyId, Uint16Array> | null,
  solveMs: 0,
  cursor: 0,
  playing: false,
  speedMs: 800,
  labels: 'apps' as Labels,
  explain: 'plain' as 'plain' | 'tech',
  trace: 'matrix' as TraceTab,
  theme: 'dark' as 'dark' | 'light',
  belady: null as BeladyReport | null,
  beladyOpen: false,
};

let timer = 0;
let traceKey = '';

// Re-run all four policies in Rust; scrubbing afterwards is pure array lookup.
function solve(): void {
  const out = compare_all(state.frames, Uint32Array.from(state.refs)) as CompareAll;
  const sims = {} as Record<PolicyId, Simulation>;
  const prefix = {} as Record<PolicyId, Uint16Array>;
  for (const s of out.results) {
    sims[s.policy] = s;
    const pre = new Uint16Array(s.steps.length + 1);
    s.steps.forEach((st, i) => (pre[i + 1] = pre[i] + (st.is_hit ? 1 : 0)));
    prefix[s.policy] = pre;
  }
  state.sims = sims;
  state.hitPrefix = prefix;
  state.solveMs = out.solve_ms;
  state.belady = state.beladyOpen ? (belady_scan(Uint32Array.from(state.refs)) as BeladyReport) : null;
  state.cursor = Math.min(state.cursor, state.refs.length);
  traceKey = '';
}

// Read a numeric input, falling back when blank or invalid.
function num(id: string, fallback: number): number {
  const v = Number($<HTMLInputElement>(id).value);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

function view(): View {
  const sim = state.sims![state.policy];
  const ma = num('ma', 200);
  return {
    policy: state.policy,
    defaultPolicy: state.defaultPolicy,
    sims: state.sims!,
    hitPrefix: state.hitPrefix!,
    cursor: state.cursor,
    labels: state.labels,
    explain: state.explain,
    trace: state.trace,
    playing: state.playing,
    solveMs: state.solveMs,
    eat: {
      ma,
      demand: eat_demand(sim.miss_ratio, ma, num('tpf', 8)),
      tlb: eat_tlb(Math.min(1, num('alpha', 0.8)), num('ttlb', 20), num('tmem', 100)),
    },
    belady: state.belady,
  };
}

function render(): void {
  const v = view();
  renderHeader(v, state.refs.length);
  renderFrames(v);
  renderExplain(v);
  renderMetrics(v);
  renderScore(v);
  renderStatus(v);
  // Rebuild the trace only when its content changes; steps just toggle classes.
  const key = `${state.policy}|${state.trace}|${state.labels}|${state.explain}`;
  if (key !== traceKey) {
    renderTrace(v);
    traceKey = key;
  }
  syncTrace(state.cursor);
  $<HTMLOutputElement>('framesVal').value = String(state.frames);
}

function setRefsInput(): void {
  $<HTMLInputElement>('refs').value = state.refs.join(', ');
}

function showError(msg: string | null): void {
  const el = $('refsError');
  el.hidden = !msg;
  el.textContent = msg ? `refs: ${msg}` : '';
  $('refs').classList.toggle('bad', !!msg);
}

function stop(): void {
  state.playing = false;
  clearTimeout(timer);
}

// setTimeout chain so speed changes apply on the next tick and nothing runs when paused.
function tick(): void {
  if (!state.playing) return;
  if (state.cursor >= state.refs.length) {
    stop();
    render();
    return;
  }
  state.cursor++;
  render();
  timer = window.setTimeout(tick, state.speedMs);
}

function togglePlay(): void {
  if (state.playing) {
    stop();
    render();
    return;
  }
  if (state.cursor >= state.refs.length) state.cursor = 0;
  state.playing = true;
  render();
  timer = window.setTimeout(tick, state.speedMs);
}

function go(cursor: number): void {
  state.cursor = Math.max(0, Math.min(state.refs.length, cursor));
  render();
}

function setPolicy(p: PolicyId): void {
  state.policy = p;
  render();
}

function setFrames(f: number): void {
  const next = Math.max(MIN_FRAMES, Math.min(MAX_FRAMES, f));
  if (next === state.frames) return;
  state.frames = next;
  solve();
  render();
}

function loadPreset(id: string): void {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  stop();
  state.refs = [...p.refs];
  state.frames = p.frames;
  state.cursor = 0;
  $<HTMLSelectElement>('preset').value = id;
  $<HTMLSelectElement>('preset').title = p.note;
  setRefsInput();
  showError(null);
  solve();
  render();
}

function applyRefs(): void {
  const parsed = parseRefs($<HTMLInputElement>('refs').value);
  if (typeof parsed === 'string') {
    showError(parsed);
    return;
  }
  stop();
  showError(null);
  state.refs = parsed;
  state.cursor = 0;
  $<HTMLSelectElement>('preset').value = PRESETS.find((p) => p.refs.join() === parsed.join())?.id ?? 'custom';
  setRefsInput();
  solve();
  render();
}

// Dock click: append the app's page and jump straight to that step.
function dockRef(page: number): void {
  if (state.refs.length >= MAX_REFS) {
    showError(`max ${MAX_REFS} references, press Reset or edit the list`);
    return;
  }
  stop();
  showError(null);
  state.refs.push(page);
  state.cursor = state.refs.length;
  $<HTMLSelectElement>('preset').value = 'custom';
  setRefsInput();
  solve();
  render();
}

function setTheme(t: 'dark' | 'light'): void {
  state.theme = t;
  document.documentElement.dataset.theme = t;
  $('themeBtn').textContent = t === 'dark' ? 'Dark (T)' : 'Light (T)';
  localStorage.setItem(KEY.theme, t);
}

// Clipboard with a textarea fallback for non-secure contexts.
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

function flash(btn: HTMLElement, text: string): void {
  const prev = btn.dataset.label ?? btn.textContent ?? '';
  btn.dataset.label = prev;
  btn.textContent = text;
  window.setTimeout(() => (btn.textContent = prev), 1200);
}

function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// One delegated click handler for every [data-action] control.
function onClick(e: MouseEvent): void {
  const target = e.target as HTMLElement;
  const col = target.closest<HTMLElement>('#trace [data-col]');
  if (col) {
    stop();
    go(Number(col.dataset.col));
    return;
  }
  const btn = target.closest<HTMLElement>('[data-action]');
  if (!btn) return;
  // Mouse clicks drop focus so Space keeps meaning play/pause instead of re-clicking.
  if (e.detail > 0) btn.blur();
  const v = btn.dataset.v ?? '';
  const sim = state.sims![state.policy];
  switch (btn.dataset.action) {
    case 'policy':
      if (isPolicy(v)) setPolicy(v);
      break;
    case 'pin':
      state.defaultPolicy = state.policy;
      localStorage.setItem(KEY.def, state.policy);
      render();
      break;
    case 'labels':
      state.labels = v === 'raw' ? 'raw' : 'apps';
      localStorage.setItem(KEY.labels, state.labels);
      render();
      break;
    case 'theme':
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
      break;
    case 'apply':
      applyRefs();
      break;
    case 'frames-dec':
      setFrames(state.frames - 1);
      break;
    case 'frames-inc':
      setFrames(state.frames + 1);
      break;
    case 'reset':
      stop();
      go(0);
      break;
    case 'prev':
      stop();
      go(state.cursor - 1);
      break;
    case 'next':
      stop();
      go(state.cursor + 1);
      break;
    case 'play':
      togglePlay();
      break;
    case 'dock':
      dockRef(Number(v));
      break;
    case 'explain':
      state.explain = v === 'tech' ? 'tech' : 'plain';
      render();
      break;
    case 'trace':
      state.trace = v === 'exam' || v === 'audit' ? v : 'matrix';
      render();
      break;
    case 'belady':
      state.beladyOpen = !state.beladyOpen;
      state.belady = state.beladyOpen ? (belady_scan(Uint32Array.from(state.refs)) as BeladyReport) : null;
      render();
      break;
    case 'copy-md':
      void copyText(toMarkdown(sim, state.labels)).then((ok) => flash(btn, ok ? 'Copied ✓' : 'Copy failed'));
      break;
    case 'csv':
      download(`hyprpage-${sim.policy}-${sim.frame_count}f.csv`, toCsv(sim, state.labels), 'text/csv');
      flash(btn, 'Saved ✓');
      break;
  }
}

function onKey(e: KeyboardEvent): void {
  const t = e.target;
  // Target can be the document itself (synthetic events), not only Elements.
  if (t instanceof HTMLElement && t.matches('input, select, textarea')) {
    if (e.key === 'Enter' && t.id === 'refs') applyRefs();
    if (e.key === 'Escape') t.blur();
    if (t.id !== 'scrub') return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k >= '1' && k <= '4') setPolicy(POLICIES[Number(k) - 1]);
  else if (k === ' ') {
    e.preventDefault();
    togglePlay();
  } else if (k === 'ArrowLeft' || k === 'h') {
    e.preventDefault();
    stop();
    go(state.cursor - 1);
  } else if (k === 'ArrowRight' || k === 'l') {
    e.preventDefault();
    stop();
    go(state.cursor + 1);
  } else if (k === 'r') {
    stop();
    go(0);
  } else if (k === 't' || k === 'T') setTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function bind(): void {
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  $('scrub').addEventListener('input', (e) => {
    stop();
    go(Number((e.target as HTMLInputElement).value));
  });
  $('preset').addEventListener('change', (e) => loadPreset((e.target as HTMLSelectElement).value));
  $('speed').addEventListener('change', (e) => (state.speedMs = Number((e.target as HTMLSelectElement).value)));
  // EAT inputs only refresh the metrics pane.
  for (const id of ['ma', 'tpf', 'alpha', 'ttlb', 'tmem'])
    $(id).addEventListener('input', () => renderMetrics(view()));
}

async function main(): Promise<void> {
  await init();
  // Default policy priority: ?default= URL param > pinned localStorage > Rust DEFAULT_POLICY.
  const url = new URLSearchParams(location.search).get('default');
  const stored = localStorage.getItem(KEY.def);
  const builtin = default_policy();
  state.defaultPolicy = isPolicy(url) ? url : isPolicy(stored) ? stored : isPolicy(builtin) ? builtin : 'fifo';
  state.policy = state.defaultPolicy;
  state.labels = localStorage.getItem(KEY.labels) === 'raw' ? 'raw' : 'apps';
  const theme = localStorage.getItem(KEY.theme);
  setTheme(theme === 'light' || theme === 'dark' ? theme : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');

  $('preset').innerHTML =
    PRESETS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('') + '<option value="custom" disabled>Custom</option>';
  renderDock();
  bind();
  loadPreset('class');
}

main().catch((err) => {
  document.body.innerHTML = `<pre class="fatal">hyprpage: failed to load the Rust/WASM engine\n${String(err)}</pre>`;
});
