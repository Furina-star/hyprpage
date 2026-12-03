// The fastfetch side pane: distro logo, rows for the current run and palette swatches.

import { fetchRows } from '../core/fetch';
import { LOGOS } from '../core/logos';
import { upper } from '../core/presets';
import { state } from '../core/state';
import { resolveLogo } from '../core/system';
import { $, esc } from './dom';

// "Random" keeps one distro for the whole page load.
const pick = Math.random();
let paneKey = '';

const SWATCHES = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue'];

// Rebuilt only when something it shows has changed.
export function renderPane(): void {
  // The user agent is read inside the callback, so only "Match my system" touches it.
  const id = resolveLogo(state.distro, pick, () => ({ ua: navigator.userAgent, platform: navigator.platform }));
  const key = `${id}|${state.policy}|${state.frames}|${state.cursor}|${state.version}`;
  if (key === paneKey) return;
  paneKey = key;
  const logo = LOGOS[id];
  const rows = fetchRows({
    os: logo.name,
    wm: logo.wm,
    policy: upper(state.policy),
    frames: state.frames,
    cursor: state.cursor,
    total: state.refs.length,
    hits: state.solved!.counts[state.policy].hit_prefix[state.cursor],
  });
  const pane = $('pane');
  pane.hidden = false;
  pane.innerHTML =
    '<p class="ff-prompt"><span>❯</span> fastfetch</p>' +
    `<pre class="ff-logo" style="color:${logo.color}" aria-hidden="true">${esc(logo.art.join('\n'))}</pre>` +
    '<p class="ff-user">guest@hyprpage</p>' +
    `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` +
    `<div class="ff-swatches" aria-hidden="true">${SWATCHES.map((c) => `<span style="background:var(--${c})"></span>`).join('')}</div>`;
}
