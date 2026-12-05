// Saved preferences: their allowed values, defaults and order of precedence.

import { parseApps } from './apps.ts';
import { parsePalette, parseTune, type PaletteId, type Tune } from './colours.ts';
import { parseHelp, settleHelp, type HelpLevel } from './help.ts';
import { isPolicy } from './presets.ts';
import { KEY } from './storage.ts';
import { cleanTitle } from './title.ts';
import { CATALOG } from './wallpapers.ts';
import type { DistroChoice, ExplainMode, Labels, PolicyId, Theme, WallpaperId } from './types';

export const WALLPAPERS: WallpaperId[] = CATALOG.map((w) => w.id);
export const DISTROS: DistroChoice[] = ['arch', 'debian', 'ubuntu', 'fedora', 'mint', 'nixos', 'random', 'match'];
// Milliseconds per step, slowest first.
export const SPEEDS = [3600, 1800, 900, 450];

export interface Prefs {
  // The main algorithm: what Simulate and Table show unless the switcher is on.
  defaultPolicy: PolicyId;
  // Whether the other algorithms get tabs and 1-4 keys.
  switcher: boolean;
  labels: Labels;
  theme: Theme;
  explain: ExplainMode;
  speedMs: number;
  wallpaper: WallpaperId;
  distro: DistroChoice;
  // Catalog index of the app on each page; the length is the page count.
  apps: number[];
  palette: PaletteId;
  // Fine-tuned role colours, kept per palette.
  tune: Tune;
  // Own title text; empty shows the default.
  title: string;
  // The visitor's help level; null until the doors are answered.
  help: HelpLevel | null;
  // Whether hard terms get hover definitions.
  hints: boolean;
}

// A stored value when it is one of the allowed ones, else the fallback.
const oneOf = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

// The policy Simulate and Table follow: the picked one with the switcher on, else the main algorithm.
export const activePolicy = (s: { defaultPolicy: PolicyId; switcher: boolean; policy: PolicyId }): PolicyId =>
  s.switcher ? s.policy : s.defaultPolicy;

// Main algorithm priority: ?default= URL param > stored choice > Rust DEFAULT_POLICY.
export function loadPrefs(
  read: (key: string) => string | null,
  env: { urlDefault: string | null; builtin: string; prefersLight: boolean },
): Prefs {
  const stored = read(KEY.def);
  const speed = Number(read(KEY.speed));
  return {
    defaultPolicy: isPolicy(env.urlDefault) ? env.urlDefault : isPolicy(stored) ? stored : isPolicy(env.builtin) ? env.builtin : 'fifo',
    switcher: read(KEY.switcher) === 'on',
    labels: oneOf<Labels>(read(KEY.labels), ['apps', 'raw'], 'apps'),
    // An unset theme keeps following the system.
    theme: oneOf<Theme>(read(KEY.theme), ['dark', 'light'], env.prefersLight ? 'light' : 'dark'),
    explain: oneOf<ExplainMode>(read(KEY.explain), ['plain', 'tech'], 'plain'),
    speedMs: SPEEDS.includes(speed) ? speed : 1800,
    wallpaper: oneOf(read(KEY.wallpaper), WALLPAPERS, 'ridges'),
    distro: oneOf(read(KEY.distro), DISTROS, 'arch'),
    apps: parseApps(read(KEY.apps)),
    palette: parsePalette(read(KEY.palette)),
    tune: parseTune(read(KEY.tune)),
    title: cleanTitle(read(KEY.title)),
    help: settleHelp(parseHelp(read(KEY.help)), read(KEY.guide) !== null),
    hints: read(KEY.hints) !== 'off',
  };
}
