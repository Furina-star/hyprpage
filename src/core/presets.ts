// Hyprland app catalog (page ID to app), workload presets and reference-string parsing.

import type { Labels, PolicyId } from './types';

export const POLICIES: PolicyId[] = ['fifo', 'lru', 'lfu', 'mfu'];

export interface App {
  name: string;
  glyph: string;
}

// Glyphs are plain Unicode so they render without Nerd Fonts installed.
export const APPS: App[] = [
  { name: 'kitty', glyph: '❯' },
  { name: 'nvim', glyph: '✎' },
  { name: 'firefox', glyph: '◍' },
  { name: 'vesktop', glyph: '◈' },
  { name: 'spotify', glyph: '♫' },
  { name: 'obs', glyph: '●' },
  { name: 'btop', glyph: '▤' },
  { name: 'thunar', glyph: '▣' },
];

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
    note: 'nvim + kitty hot set, firefox docs, spotify and btop glances',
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
export const MAX_FRAMES = 6;
export const MAX_PAGE_ID = 99;
export const MAX_REFS = 64;

// Narrow an untrusted string to a policy ID.
export const isPolicy = (s: string | null): s is PolicyId => !!s && (POLICIES as string[]).includes(s);

// Display name of a policy.
export const upper = (p: PolicyId) => p.toUpperCase();

// App name for a page ID; IDs beyond the catalog become app-{id}.
export function appName(id: number): string {
  return APPS[id]?.name ?? `app-${id}`;
}

// App icon for a page ID, with a fallback box.
export function appGlyph(id: number): string {
  return APPS[id]?.glyph ?? '□';
}

// Page label honoring the Apps+ID / Raw ID toggle.
export function pageLabel(id: number, labels: Labels): string {
  return labels === 'apps' ? `${id}:${appName(id)}` : `${id}`;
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
