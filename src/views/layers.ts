// The layers around Simulate: purpose box, colour legend, "where things are" strip and the setup label.

import { markIcon } from '../core/icons';
import { termHtml, word } from '../core/help';
import { state } from '../core/state';
import { $, setText } from './dom';

const PURPOSE =
  'Memory is small. When a page you ask for is not in memory, that is a page fault. The algorithm decides which page to kick out. Watch it happen, one request at a time.';

// The legend dot classes match the card colours: loaded, next to go, and the plain card.
const LEGEND = {
  plain: [
    ['loaded', 'just loaded'],
    ['hit', 'already in memory'],
    ['victim', 'about to be kicked out'],
    ['stays', 'stays'],
  ],
  tech: [
    ['loaded', 'loaded'],
    ['hit', 'hit'],
    ['victim', 'victim'],
  ],
} as const;

let shown = '';

// Redraw the layers from the help settings; unchanged markup is not written again.
export function renderLayers(): void {
  const key = `${state.hints}|${state.explain}|${state.predict}|${state.help}|${state.cursor === 0}`;
  // The short label keeps the setup row on one line; the full word sits in the tooltip.
  setText($('framesLbl'), state.explain === 'plain' ? 'slots' : word('slots', 'tech'));
  $('framesLbl').title = word('slots', state.explain);
  if (key === shown) return;
  shown = key;
  // It explains the idea once; after the first Next the tour and the cards say the rest.
  const intro = state.hints && state.cursor === 0;
  $('purpose').hidden = !intro;
  $('purpose').innerHTML = intro ? `<b>What is this?</b> ${termHtml(PURPOSE, true)}` : '';
  // The app map is for "Know the algorithm" only; "Just open it" and "New to this" never show it.
  $('where').hidden = state.hints || state.help !== 'algo';
  // Predict mode shows no next victim on the cards, so the legend leaves it out too.
  const entries = LEGEND[state.explain].filter(([kind]) => !(state.predict && kind === 'victim'));
  $('legend').innerHTML = entries
    .map(([kind, label]) => `<span><i class="dot ${kind}"></i>${kind === 'stays' ? '' : `<span class="tag ${kind}">${markIcon(kind)}</span>`}${label}</span>`)
    .join('');
}
