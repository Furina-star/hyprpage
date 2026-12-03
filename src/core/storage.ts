// localStorage access that never throws (private windows, blocked storage).

export const KEY = {
  def: 'hyprpage.default',
  switcher: 'hyprpage.switcher',
  theme: 'hyprpage.theme',
  labels: 'hyprpage.labels',
  explain: 'hyprpage.explain',
  speed: 'hyprpage.speed',
  wallpaper: 'hyprpage.wallpaper',
  distro: 'hyprpage.distro',
  apps: 'hyprpage.apps',
  palette: 'hyprpage.palette',
  tune: 'hyprpage.tune',
  title: 'hyprpage.title',
  guide: 'hyprpage.guideSeen',
  help: 'hyprpage.help',
  hints: 'hyprpage.hints',
};

// Read a preference; null when storage is blocked.
export function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Save a preference; failure is ignored.
export function writeStore(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preference is lost for next visit; the app keeps working.
  }
}

// Forget every saved preference; failure is ignored.
export function resetStore(): void {
  for (const key of Object.values(KEY)) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Blocked storage holds nothing to forget.
    }
  }
}
