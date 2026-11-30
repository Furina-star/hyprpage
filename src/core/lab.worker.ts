// Background thread for the Lab: runs both list types in turns and posts the running totals.

import init, { Lab } from '../pkg/hyprpage_engine.js';
import type { LabMessage, LabTotals } from './lab';

// Lists per message: small enough for live progress, large enough to cost little.
const BATCH = 1000;
const post = (message: LabMessage) => postMessage(message);

// Alternate the two list types so switching between them always has numbers.
async function run(): Promise<void> {
  await init();
  const runs = (['reused', 'equal'] as const).map((kind) => ({ kind, engine: new Lab(kind) }));
  let more = true;
  while (more) {
    more = false;
    for (const { kind, engine } of runs) {
      const totals = engine.step(BATCH) as LabTotals;
      post({ kind, totals });
      if (totals.lists < totals.target) more = true;
    }
  }
}

run().catch((err) => post({ error: String(err) }));
