// Workload presets, limits, page labels and reference-string parsing.

import { appName, appOf } from './apps.ts';
import type { Labels, PolicyId } from './types';

export const POLICIES: PolicyId[] = ['fifo', 'lru', 'lfu', 'mfu'];

// The main algorithm first, the others after it in their usual order.
export const orderedPolicies = (main: PolicyId): PolicyId[] => [main, ...POLICIES.filter((p) => p !== main)];

export interface Preset {
  id: string;
  label: string;
  refs: number[];
  frames: number;
  note: string;
}

export const PRESETS: Preset[] = [
  {
    id: 'class',
    label: 'Class Notes (12)',
    refs: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3],
    frames: 3,
    note: 'Handout: FIFO 10M/2H, LRU 9M/3H, LFU 8M/4H, MFU 10M/2H',
  },
  {
    id: 'belady',
    label: "Belady's Anomaly",
    refs: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
    frames: 3,
    note: 'FIFO: 9 faults at 3 frames, 10 faults at 4 frames',
  },
  {
    id: 'coding',
    label: 'Coding Session',
    refs: [1, 0, 1, 2, 1, 0, 4, 1, 0, 2, 1, 6, 1, 0, 2, 1],
    frames: 3,
    note: 'Two hot apps, with a few one-off glances',
  },
  {
    id: 'thrash',
    label: 'Workspace Thrash',
    refs: [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3],
    frames: 4,
    note: 'Cycling 6 workspaces through 4 frames: FIFO/LRU miss every time',
  },
];

export const MIN_FRAMES = 2;
export const MAX_FRAMES = 10;
export const MAX_PAGE_ID = 99;
export const MAX_REFS = 64;

// Narrow an untrusted string to a policy ID.
export const isPolicy = (s: string | null): s is PolicyId => !!s && (POLICIES as string[]).includes(s);

// Display name of a policy.
export const upper = (p: PolicyId) => p.toUpperCase();

// Analyze heading: the algorithm the totals below belong to, and how far the run went.
export const scopeLabel = (p: PolicyId, n: number) => `${upper(p)} · final, after all ${n} request${n === 1 ? '' : 's'}`;

// Whether a page is shown with an app: Apps+ID mode and the page has one.
const named = (id: number, labels: Labels) => labels === 'apps' && appOf(id) >= 0;

// Page label honoring the Apps+ID / Raw ID toggle.
export function pageLabel(id: number, labels: Labels): string {
  return named(id, labels) ? `${id}:${appName(id)}` : `${id}`;
}

// Page name as used inside a sentence.
export function spokenName(id: number, labels: Labels): string {
  return named(id, labels) ? `${appName(id)} (${id})` : `page ${id}`;
}

// Parse "7, 0 1;2" into page IDs; returns an error string on bad input.
export function parseRefs(text: string): number[] | string {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) return 'reference string is empty';
  if (parts.length > MAX_REFS) return `max ${MAX_REFS} references`;
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return `"${p}" is not a page id`;
    const n = Number(p);
    if (n > MAX_PAGE_ID) return `page ids must be 0-${MAX_PAGE_ID}`;
    out.push(n);
  }
  return out;
}
