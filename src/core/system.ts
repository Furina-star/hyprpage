// Chooses the fastfetch logo; the user agent is read only for "Match my system".

import type { DistroChoice, LogoId } from './types';

// Distros that "Random" picks from.
const POOL: LogoId[] = ['arch', 'debian', 'ubuntu', 'fedora', 'mint', 'nixos'];

// Best guess from the user agent; most Linux browsers only say "Linux".
export function detectSystem(ua: string, platform = ''): LogoId {
  const s = `${ua} ${platform}`;
  // Order matters: Android also says Linux, and iOS also says "like Mac OS X".
  if (/android/i.test(s)) return 'android';
  if (/iphone|ipad|ipod|mac(intosh|intel| ?os)/i.test(s)) return 'macos';
  if (/windows|\bwin(32|64)\b/i.test(s)) return 'windows';
  if (/\bcros\b/i.test(s)) return 'tux';
  if (/ubuntu/i.test(s)) return 'ubuntu';
  if (/fedora/i.test(s)) return 'fedora';
  return 'tux';
}

// Logo for a setting; `pick` in [0, 1) drives "Random" and `read` supplies the system.
export function resolveLogo(choice: DistroChoice, pick: number, read: () => { ua: string; platform?: string }): LogoId {
  if (choice === 'random') return POOL[Math.floor(pick * POOL.length)];
  if (choice !== 'match') return choice;
  const { ua, platform } = read();
  return detectSystem(ua, platform);
}
