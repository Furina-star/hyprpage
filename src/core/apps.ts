// The app catalog and which app stands for each page; no DOM access.

// Catalog order; icons.ts follows the same order.
export const CATALOG: readonly string[] = [
  'kitty', 'nvim', 'firefox', 'vesktop', 'spotify', 'obs', 'btop', 'thunar',
  'vscode', 'chromium', 'discord', 'telegram', 'steam', 'gimp', 'blender', 'mpv',
];

// A choice lists one app per page; this is the one before anyone changes it.
export const DEFAULT_APPS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7];

// Apps are never shared, so the catalog caps the pages.
export const MIN_PAGES = 2;
export const MAX_PAGES = CATALOG.length;

let current: readonly number[] = DEFAULT_APPS;

// A stored choice like "8,1,2,3,4,5,6,7"; anything invalid gives the default.
export function parseApps(stored: string | null): number[] {
  const parts = (stored ?? '').split(',');
  const apps = parts.map(Number);
  const valid =
    parts.length >= MIN_PAGES &&
    parts.length <= MAX_PAGES &&
    parts.every((p) => /^\d+$/.test(p)) &&
    apps.every((a) => a < CATALOG.length) &&
    new Set(apps).size === parts.length;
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

// One more page at the end, with the first app no page uses.
export function addPage(apps: readonly number[]): number[] {
  if (apps.length >= MAX_PAGES) return [...apps];
  return [...apps, CATALOG.findIndex((_, i) => !apps.includes(i))];
}

// Only the last page leaves, so the other page numbers never shift.
export function removePage(apps: readonly number[]): number[] {
  return apps.slice(0, Math.max(MIN_PAGES, apps.length - 1));
}

// Apps up to the highest page used, added at the end; the same list when none is needed.
export function coverPages(apps: readonly number[], refs: readonly number[]): readonly number[] {
  const wanted = Math.min(MAX_PAGES, Math.max(0, ...refs) + 1);
  let next = apps;
  while (next.length < wanted) next = addPage(next);
  return next;
}

// One sentence naming the pages that just got an app, or '' when none did.
export function addedNote(pages: readonly number[]): string {
  if (!pages.length) return '';
  if (pages.length === 1) return `Added an app for page ${pages[0]}.`;
  return `Added apps for pages ${pages[0]} to ${pages[pages.length - 1]}.`;
}

// As many distinct apps as before, drawn from the whole catalog, never the same line-up.
export function shuffleApps(apps: readonly number[], rand: () => number): number[] {
  const pool = CATALOG.map((_, i) => i);
  for (let i = 0; i < apps.length; i++) {
    const j = i + Math.floor(rand() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const next = pool.slice(0, apps.length);
  // Rotating distinct apps always changes the line-up.
  if (next.every((a, i) => a === apps[i])) next.push(next.shift()!);
  return next;
}

// A fresh reference string of 12 requests from the pages that have apps.
export function randomRefs(rand: () => number): number[] {
  return Array.from({ length: 12 }, () => Math.floor(rand() * current.length));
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
  const extra = [...new Set(refs.filter((page) => page >= current.length))];
  if (extra.length === 0) return '';
  const one = extra.length === 1;
  const shown = extra.slice(0, 5).map(String);
  const last = extra.length > shown.length ? `${extra.length - shown.length} more` : shown.pop();
  const list = one ? last : `${shown.join(', ')} and ${last}`;
  const subject = one ? `Page ${list} has` : `Pages ${list} have`;
  const rest = one ? 'it runs as a plain page' : 'they run as plain pages';
  return `${subject} no app. Apps cover pages 0 to ${current.length - 1}, so ${rest}.`;
}
