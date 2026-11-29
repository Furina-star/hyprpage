// The label and value rows of the fastfetch pane.

export interface FetchInfo {
  os: string;
  wm: string | null;
  policy: string;
  frames: number;
  // Steps taken so far, and the hits among them.
  cursor: number;
  total: number;
  hits: number;
}

// Counts cover only the steps taken, so Predict mode is not spoiled.
export function fetchRows(i: FetchInfo): [string, string][] {
  const rows: [string, string][] = [['OS', i.os]];
  if (i.wm) rows.push(['WM', i.wm]);
  rows.push(
    ['Engine', 'Rust/WASM'],
    ['Policy', i.policy],
    ['Frames', String(i.frames)],
    ['Step', `${i.cursor} / ${i.total}`],
    ['Hits', String(i.hits)],
    ['Faults', String(i.cursor - i.hits)],
  );
  return rows;
}
