// The app catalog and which app stands for each page; no DOM access.

// Catalog order; icons.ts follows the same order.
export const CATALOG: readonly string[] = [
  'kitty', 'nvim', 'firefox', 'vesktop', 'spotify', 'obs', 'btop', 'thunar',
  'vscode', 'chromium', 'discord', 'telegram', 'steam', 'gimp', 'blender', 'mpv',
];

// Pages 0 to 7 each have an app; this is the choice before anyone changes it.
export const DEFAULT_APPS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7];

const PAGES = DEFAULT_APPS.length;

let current: readonly number[] = DEFAULT_APPS;

// A stored choice like "8,1,2,3,4,5,6,7"; anything invalid gives the default.
export function parseApps(stored: string | null): number[] {
  const parts = (stored ?? '').split(',');
  const apps = parts.map(Number);
  const valid =
    parts.length === PAGES &&
    parts.every((p) => /^\d+$/.test(p)) &&
    apps.every((a) => a < CATALOG.length) &&
    new Set(apps).size === PAGES;
  return valid ? apps : [...DEFAULT_APPS];
}

// Give a page an app; a page already using that app takes the old one in exchange.
export function assignApp(apps: readonly number[], page: number, app: number): number[] {
  const next = [...apps];
  const other = next.indexOf(app);
  if (other >= 0) next[other] = next[page];
  next[page] = app;
  return next;
}

// Eight distinct apps from the whole catalog, never the same line-up as before.
export function shuffleApps(apps: readonly number[], rand: () => number): number[] {
  const pool = CATALOG.map((_, i) => i);
  for (let i = 0; i < PAGES; i++) {
    const j = i + Math.floor(rand() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const next = pool.slice(0, PAGES);
  // Rotating distinct apps always changes the line-up.
  if (next.every((a, i) => a === apps[i])) next.push(next.shift()!);
  return next;
}

// A fresh reference string of 12 requests from the pages that have apps.
export function randomRefs(rand: () => number): number[] {
  return Array.from({ length: 12 }, () => Math.floor(rand() * PAGES));
}

// Make a choice the one the views show.
export function useApps(apps: readonly number[]): void {
  current = [...apps];
}

// Catalog index of a page's app, or -1 for pages without one.
export const appOf = (page: number): number => current[page] ?? -1;

// App name for a page; a page without an app keeps its plain page name.
export const appName = (page: number): string => CATALOG[appOf(page)] ?? `page ${page}`;

// One sentence naming the requested pages that have no app, or '' when all have one.
export function appNote(refs: readonly number[]): string {
  const extra = [...new Set(refs.filter((page) => page >= PAGES))];
  if (extra.length === 0) return '';
  const one = extra.length === 1;
  const shown = extra.slice(0, 5).map(String);
  const last = extra.length > shown.length ? `${extra.length - shown.length} more` : shown.pop();
  const list = one ? last : `${shown.join(', ')} and ${last}`;
  const subject = one ? `Page ${list} has` : `Pages ${list} have`;
  const rest = one ? 'it runs as a plain page' : 'they run as plain pages';
  return `${subject} no app. Apps cover pages 0 to ${PAGES - 1}, so ${rest}.`;
}
