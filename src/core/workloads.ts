// Saved workloads: checking stored entries, editing the list and naming what is on screen; no DOM access.

import { coverPages, parseApps } from './apps.ts';
import { MAX_FRAMES, MAX_PAGE_ID, MAX_REFS, MIN_FRAMES, PRESETS } from './presets.ts';

export interface Workload {
  name: string;
  refs: number[];
  frames: number;
  apps: number[];
}

// Kept apart from the preferences, so resetting them leaves saved workloads alone.
export const WORKLOADS_KEY = 'hyprpage.workloads';
export const MAX_WORKLOADS = 20;
export const MAX_NAME = 32;

// A whole number from min to max.
const within = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

// Stored text is untrusted, so every field is checked before the entry is used.
function valid(entry: unknown): entry is Workload {
  const w = entry as Partial<Workload> | null;
  return (
    typeof w?.name === 'string' &&
    w.name === w.name.trim() &&
    within(w.name.length, 1, MAX_NAME) &&
    Array.isArray(w.refs) &&
    within(w.refs.length, 1, MAX_REFS) &&
    w.refs.every((page) => within(page, 0, MAX_PAGE_ID)) &&
    within(w.frames, MIN_FRAMES, MAX_FRAMES) &&
    Array.isArray(w.apps) &&
    w.apps.every((app) => Number.isInteger(app)) &&
    parseApps(w.apps.join(',')).join() === w.apps.join()
  );
}

// The saved list from storage: bad entries and repeated names are left out, missing apps are filled in.
export function parseWorkloads(stored: string | null): Workload[] {
  let entries: unknown;
  try {
    entries = JSON.parse(stored ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];
  const names = new Set<string>();
  return entries
    .filter((w): w is Workload => valid(w) && !names.has(w.name) && !!names.add(w.name))
    .slice(0, MAX_WORKLOADS)
    .map(({ name, refs, frames, apps }) => ({ name, refs, frames, apps: [...coverPages(apps, refs)] }));
}

// A typed name as it is stored.
export const cleanName = (name: string): string => name.trim().slice(0, MAX_NAME).trim();

// The list with this workload added or replaced under its name, or why it cannot be.
export function saveWorkload(list: readonly Workload[], w: Workload): Workload[] | string {
  const name = cleanName(w.name);
  if (!name) return 'give the workload a name';
  const next = [...list];
  const at = next.findIndex((x) => x.name === name);
  if (at >= 0) next[at] = { ...w, name };
  else if (next.length >= MAX_WORKLOADS) return `max ${MAX_WORKLOADS} saved workloads`;
  else next.push({ ...w, name });
  return next;
}

// The list without the named workload.
export const deleteWorkload = (list: readonly Workload[], name: string): Workload[] => list.filter((w) => w.name !== name);

// The menu value for what is on screen: the chosen entry if it still matches, else another that does.
export function shownEntry(chosen: string, now: Omit<Workload, 'name'>, list: readonly Workload[]): string {
  const same = (a: readonly number[], b: readonly number[]) => a.join() === b.join();
  const entries = [
    ...PRESETS.map((p) => ({ id: p.id, match: same(p.refs, now.refs) && p.frames === now.frames })),
    ...list.map((w) => ({
      id: `saved:${w.name}`,
      match: same(w.refs, now.refs) && w.frames === now.frames && same(w.apps, now.apps),
    })),
  ];
  const matching = entries.filter((e) => e.match);
  return (matching.find((e) => e.id === chosen) ?? matching[0])?.id ?? 'custom';
}
