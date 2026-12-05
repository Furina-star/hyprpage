// Background thread for the Lab: counts the slices of lists it is given and posts each slice's totals.

import init, { lab_range_totals } from '../pkg/hyprpage_engine.js';
import type { LabJob, LabMessage, LabTotals } from './lab';

const post = (message: LabMessage) => postMessage(message);

// Start the engine, say so, then count every slice that comes in.
init()
  .then(() => {
    onmessage = ({ data }: { data: LabJob }) => {
      try {
        post({ kind: data.kind, totals: lab_range_totals(data.kind, data.from, data.to, data.target) as LabTotals });
      } catch (err) {
        post({ error: String(err) });
      }
    };
    post({ ready: true });
  })
  .catch((err) => post({ error: String(err) }));
