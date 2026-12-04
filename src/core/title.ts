// The visitor's own title text: how typed or stored text is cleaned; no DOM access.

export const TITLE_MAX = 40;
const characters = new Intl.Segmenter();

// The longest start of whole characters within the limit, counted in code points, so emoji
// sequences and accents are never split.
export function fitTitle(raw: string): string {
  let out = '';
  let left = TITLE_MAX;
  for (const { segment } of characters.segment(raw)) {
    left -= Array.from(segment).length;
    if (left < 0) break;
    out += segment;
  }
  return out;
}

// Stored or typed text as the title shows it: no control characters or outer spaces, within the limit.
export function cleanTitle(raw: string | null): string {
  return fitTitle((raw ?? '').replace(/\p{Cc}/gu, '').trim()).trim();
}
