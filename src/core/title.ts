// The visitor's own title text: how typed or stored text is cleaned; no DOM access.

export const TITLE_MAX = 24;

// Plain text of at most TITLE_MAX code points; an empty result means the default title.
export function cleanTitle(raw: string | null): string {
  const text = (raw ?? '').replace(/\p{Cc}/gu, '').trim();
  return Array.from(text).slice(0, TITLE_MAX).join('').trim();
}
