// localStorage access that never throws (private windows, blocked storage).

export const KEY = {
  def: 'hyprpage.default',
  theme: 'hyprpage.theme',
  labels: 'hyprpage.labels',
};

export function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStore(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preference is lost for next visit; the app keeps working.
  }
}
