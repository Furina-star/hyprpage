// Help levels, their presets, one-sentence term definitions and the plain/technical vocabulary.

import type { ExplainMode } from './types';

export type HelpLevel = 'new' | 'algo' | 'skip';

const LEVELS: readonly HelpLevel[] = ['new', 'algo', 'skip'];

// A stored help level, or null for anything else.
export const parseHelp = (value: string | null): HelpLevel | null =>
  LEVELS.includes(value as HelpLevel) ? (value as HelpLevel) : null;

// What each door sets; "just open it" changes nothing.
export function helpPreset(level: HelpLevel): { explain: ExplainMode; hints: boolean } | null {
  if (level === 'new') return { explain: 'plain', hints: true };
  if (level === 'algo') return { explain: 'tech', hints: false };
  return null;
}

// The level on screen: a stored one, else "skip" for visitors who finished the old guide, else null (show the doors).
export const settleHelp = (stored: HelpLevel | null, guideSeen: boolean): HelpLevel | null =>
  stored ?? (guideSeen ? 'skip' : null);

// Choose a help level: its preset wins, "skip" keeps what is current.
export function applyHelp(
  level: HelpLevel,
  current: { explain: ExplainMode; hints: boolean },
): { help: HelpLevel; explain: ExplainMode; hints: boolean } {
  const { explain, hints } = helpPreset(level) ?? current;
  return { help: level, explain, hints };
}

export type TermId = 'page fault' | 'miss' | 'hit' | 'victim' | 'frame' | 'reference string' | 'OPT' | 'thrashing';

// One short sentence per term, shown on hover, focus or tap. No characters that need HTML escaping.
export const DEFINITIONS: Record<TermId, string> = {
  'page fault': 'A page fault is when the page you ask for is not in memory and must be loaded.',
  miss: 'A miss means the page was not in memory and had to be loaded. Also called a page fault.',
  hit: 'A hit means the page was already in memory, so nothing needs loading.',
  victim: 'The victim is the page the algorithm kicks out to make room.',
  frame: 'A frame is one slot of memory that holds one page.',
  'reference string': 'The reference string is the list of pages the program asks for, one per request.',
  OPT: 'OPT kicks out the page needed farthest in the future. It is only a yardstick.',
  thrashing: 'Thrashing is when almost every request misses, so the program mostly waits for loads.',
};

// Longest terms first so "page fault" wins over any shorter word.
const TERM_RE = /\b(page fault|reference string|thrashing|victim|frame|miss|hit|OPT)\b/gi;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

// Escaped text; with hints on, the first use of each term becomes a focusable span with its definition.
export function termHtml(text: string, hints: boolean): string {
  const safe = escapeHtml(text);
  if (!hints) return safe;
  const seen = new Set<string>();
  return safe.replace(TERM_RE, (match) => {
    // OPT is a name, so only capitals count; the word "opt" stays plain.
    if (match.toUpperCase() === 'OPT' && match !== 'OPT') return match;
    const id = (match === 'OPT' ? 'OPT' : match.toLowerCase()) as TermId;
    if (seen.has(id)) return match;
    seen.add(id);
    return `<span class="term" tabindex="0" aria-describedby="termTip" data-tip="${DEFINITIONS[id]}">${match}</span>`;
  });
}

// One word per concept, plain for new visitors and technical for the rest.
export const VOCAB = {
  request: { plain: 'request', tech: 'ref' },
  requests: { plain: 'requests', tech: 'refs' },
  slot: { plain: 'slot', tech: 'F' },
  slots: { plain: 'memory slots', tech: 'frames' },
  kicked: { plain: 'next to be kicked out', tech: 'first in line to evict' },
  miss: { plain: 'miss', tech: 'MISS' },
} as const;

export const word = (key: keyof typeof VOCAB, mode: ExplainMode): string => VOCAB[key][mode];
