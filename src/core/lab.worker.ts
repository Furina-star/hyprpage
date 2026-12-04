// Background thread for the Lab: runs both list types in turns and posts the running totals.

import init, { Lab } from '../pkg/hyprpage_engine.js';
import { batchFor } from './lab';
import type { LabMessage, LabTotals } from './lab';

const post = (message: LabMessage) => postMessage(message);

// Alternate the two list types so switching between them always has numbers.
async function run(): Promise<void> {
  await init();
  const runs = (['reused', 'equal'] as const).map((kind) => ({ kind, engine: new Lab(kind), done: 0 }));
  let more = true;
  while (more) {
    more = false;
    for (const entry of runs) {
      // Single lists first, then growing batches, so the race of the averages starts rough and settles.
      const totals = entry.engine.step(batchFor(entry.done)) as LabTotals;
      entry.done = totals.lists;
      post({ kind: entry.kind, totals });
      if (totals.lists < totals.target) more = true;
    }
  }
}

run().catch((err) => post({ error: String(err) }));
