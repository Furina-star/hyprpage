// Trace cell text and the Markdown / CSV exports of the exam table.

import { pageLabel, upper } from './presets';
import type { FrameSlot, Labels, PolicyId, Simulation } from './types';

// Fraction as a one-decimal percentage.
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

// Frame cell text, adding (freq) for LFU/MFU.
export function cellText(f: FrameSlot | null, policy: PolicyId): string {
  if (!f) return '·';
  return policy === 'lfu' || policy === 'mfu' ? `${f.page_id}(${f.freq})` : `${f.page_id}`;
}

// Vertical exam table as rows of plain cells (shared by Markdown and CSV).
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

// Exam table as a Markdown block for copying.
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

// Exam table as quoted CSV for download.
export function toCsv(sim: Simulation, labels: Labels): string {
  const q = (c: string) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return (
    examRows(sim, labels)
      .map((r) => r.map(q).join(','))
      .join('\n') + '\n'
  );
}
