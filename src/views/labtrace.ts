// The Lab's explanation: one real list played by all five algorithms, request by request, hit or fault.
import { LAB_NAMES, TRACE_FRAMES, faultCounts, fewestFaults, lab } from '../core/lab';
import type { LabTrace } from '../core/lab';
import { upper } from '../core/presets';
import type { PolicyId } from '../core/types';
import { state } from '../core/state';
import { lab_example } from '../pkg/hyprpage_engine.js';
import { $, setText } from './dom';

// What each algorithm throws out when memory is full, in one line.
const RULE: Record<PolicyId, string> = {
  fifo: 'FIFO throws out the oldest page loaded.',
  lru: 'LRU throws out the page that was used longest ago.',
  lfu: 'LFU throws out the page used the fewest times.',
  mfu: 'MFU throws out the page used the most times.',
};

// Time per request while the list is swept, and how long the result stays before the next list.
const SWEEP_MS = 70;
const HOLD_MS = 2600;

let index = 0;
let drawn = '';
let trace: LabTrace | null = null;
// Bumped to cancel a sweep in progress.
let token = 0;
let timer = 0;

// Stop the sweep; the next time the drawer is open and the Lab is shown, the list is drawn afresh.
function halt(): void {
  token++;
  clearTimeout(timer);
  drawn = '';
}

const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const cells = (n: number): string => '<i></i>'.repeat(n);

// The empty rows: the requests on top, then one row per algorithm.
function build(t: LabTrace): void {
  const main = LAB_NAMES.indexOf(upper(state.defaultPolicy));
  const rows = LAB_NAMES.map(
    (name, i) =>
      `<div class="lt-row${i === main ? ' main' : ''}"><span class="lt-name">${name}</span><div class="lt-cells" data-row="${i}">${cells(t.refs.length)}</div><span class="lt-n"></span></div>`,
  ).join('');
  const req = `<div class="lt-row lt-req"><span class="lt-name">list</span><div class="lt-cells" data-row="req">${t.refs.map((p) => `<i>${p}</i>`).join('')}</div><span class="lt-n"></span></div>`;
  $('labDemo').innerHTML = `<div class="lab-trace" role="img" aria-label="One list of 32 requests played by FIFO, LRU, LFU, MFU and OPT; the caption below gives the result">${req}${rows}</div>`;
}

const row = (name: string): HTMLElement => $('labDemo').querySelector<HTMLElement>(`[data-row="${name}"]`)!;

// Mark request `t` in every row.
function reveal(t: number): void {
  const data = trace!;
  data.hits.forEach((hits, i) => {
    const cell = row(String(i)).children[t] as HTMLElement;
    cell.className = hits[t] ? 'h' : 'm';
    cell.textContent = hits[t] ? 'H' : 'M';
  });
  const req = row('req').children;
  req[t].classList.add('on');
  if (t) req[t - 1].classList.remove('on');
}

// The totals once the list has been played.
function finish(): void {
  const data = trace!;
  const counts = faultCounts(data.hits);
  counts.forEach((n, i) => {
    const out = row(String(i)).nextElementSibling as HTMLElement;
    out.textContent = `${n} faults`;
    out.classList.toggle('best', fewestFaults(counts).includes(i));
  });
  row('req').lastElementChild?.classList.remove('on');
  const best = fewestFaults(counts).map((i) => LAB_NAMES[i]).join(', ');
  setText(
    $('labDemoCaption'),
    `List ${index + 1} of the real run: ${data.refs.length} requests, ${TRACE_FRAMES} memory slots. Every algorithm got the same requests. ${RULE[state.defaultPolicy]} H is a hit, M is a miss (page fault). Fewest faults: ${best}. OPT knows the future, so it is only a yardstick. The Lab does this for 100,000 lists and averages.`,
  );
}

// Sweep the list across the rows, hold the result, then take the next list.
function play(): void {
  const me = ++token;
  clearTimeout(timer);
  const data = trace!;
  if (reduced()) {
    data.refs.forEach((_, t) => reveal(t));
    finish();
    return;
  }
  setText($('labDemoCaption'), `List ${index + 1} of the real run: the same ${data.refs.length} requests go to all five algorithms…`);
  let t = 0;
  const tick = (): void => {
    if (me !== token) return;
    if (state.view !== 'lab') return halt();
    if (t < data.refs.length) {
      reveal(t++);
      timer = window.setTimeout(tick, SWEEP_MS);
    } else {
      finish();
      timer = window.setTimeout(() => {
        if (me !== token) return;
        if (state.view !== 'lab') return halt();
        index++;
        show();
      }, HOLD_MS);
    }
  };
  tick();
}

// Load list `index` of the chosen type and start it.
function show(): void {
  trace = lab_example(lab.kind, TRACE_FRAMES, index) as LabTrace;
  build(trace);
  drawn = `${lab.kind}|${state.defaultPolicy}`;
  play();
}

// The next list, by hand.
export function nextTrace(): void {
  index++;
  show();
}

// Start when the drawer is open; a change of list type or main algorithm redraws it.
export function renderTrace(open: boolean): void {
  if (!open) return halt();
  if (trace && drawn === `${lab.kind}|${state.defaultPolicy}`) return;
  show();
}
