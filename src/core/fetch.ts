// The label and value rows of the fastfetch pane.

export interface FetchInfo {
  os: string;
  wm: string | null;
  policy: string;
  frames: number;
  // Steps taken so far; the counts live in the status line.
  cursor: number;
  total: number;
}

// Identity and run setup only: hits and misses sit in Simulate's status line, so they are not repeated.
export function fetchRows(i: FetchInfo): [string, string][] {
  const rows: [string, string][] = [['OS', i.os]];
  if (i.wm) rows.push(['WM', i.wm]);
  rows.push(
    ['Engine', 'Rust/WASM'],
    ['Policy', i.policy],
    ['Frames', String(i.frames)],
    ['Step', `${i.cursor} / ${i.total}`],
  );
  return rows;
}
