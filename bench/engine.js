// Plain JavaScript copy of the Rust engine, used only to measure the WebAssembly build against it.

const POLICIES = ['fifo', 'lru', 'lfu', 'mfu'];
const BELADY_MAX_FRAMES = 8;

// Eviction order of two resident pages: the smaller one leaves first.
const KEYS = {
  fifo: (a, b) => a.loaded_at - b.loaded_at,
  lru: (a, b) => a.last_used_at - b.last_used_at,
  lfu: (a, b) => a.freq - b.freq || a.loaded_at - b.loaded_at,
  mfu: (a, b) => b.freq - a.freq || a.loaded_at - b.loaded_at,
};

// Slot that would be evicted on the next miss, only when every frame is full.
function victim(policy, frames) {
  let best = null;
  for (let i = 0; i < frames.length; i++) {
    if (frames[i] === null) return null;
    if (best === null || KEYS[policy](frames[i], frames[best]) < 0) best = i;
  }
  return best;
}

// Resident pages ordered from next victim to safest.
const orderQueue = (policy, frames) =>
  frames
    .filter((s) => s !== null)
    .sort(KEYS[policy])
    .map((s) => s.page_id);

// Plain and technical explanation for a hit.
function hitReasons(policy, p, slot, before) {
  const counted = policy === 'lfu' || policy === 'mfu';
  const plainTail =
    policy === 'fifo'
      ? 'FIFO keeps its original arrival order, so nothing moves.'
      : counted
        ? `Its use count rises to ${before.freq + 1}.`
        : 'It becomes the most recently used page.';
  const techTail =
    policy === 'fifo'
      ? `queue unchanged (in=t${before.loaded_at})`
      : counted
        ? `freq ${before.freq} -> ${before.freq + 1}`
        : `last_used t${before.last_used_at} -> now`;
  return [`Page ${p} is already in memory (slot ${slot}), so that is a hit. ${plainTail}`, `HIT p=${p} @f${slot} | ${techTail}`];
}

// Plain and technical explanation for an eviction.
function evictReasons(policy, p, slot, v, frames) {
  let plain;
  let tech;
  if (policy === 'fifo') {
    plain = `it has been in memory the longest (since t${v.loaded_at})`;
    tech = `oldest arrival in=t${v.loaded_at}`;
  } else if (policy === 'lru') {
    plain = `it was used least recently (t${v.last_used_at})`;
    tech = `least recently used=t${v.last_used_at}`;
  } else {
    const [word, key] = policy === 'lfu' ? ['fewest', 'min'] : ['most', 'max'];
    plain = `it has the ${word} uses (${v.freq})`;
    tech = `${key} freq=${v.freq}`;
    const ties = frames.filter((s) => s !== null && s.page_id !== v.page_id && s.freq === v.freq).map((s) => s.page_id);
    if (ties.length) {
      plain += `, tied with ${ties.map((t) => `page ${t}`).join(', ')}; the one loaded first leaves`;
      tech += `; tied with ${ties.map((t) => `p=${t}`).join(',')} -> FIFO tie-break`;
    }
  }
  return [
    `You asked for page ${p}. It is not in memory, so that is a miss. Memory is full, so ${policy.toUpperCase()} kicks out page ${v.page_id}: ${plain}. Page ${p} loads into slot ${slot}.`,
    `MISS p=${p} | EVICT p=${v.page_id} @f${slot} (${tech}) | LOAD -> f${slot}`,
  ];
}

// Run one policy over a reference string, recording a full snapshot per step.
function run(policy, frameCount, refs) {
  const fc = Math.max(frameCount, 1);
  const frames = new Array(fc).fill(null);
  let swap = [];
  const steps = [];
  let hits = 0;

  for (let i = 0; i < refs.length; i++) {
    const p = refs[i];
    const t = i + 1;
    let slot = frames.findIndex((s) => s !== null && s.page_id === p);
    let evicted = null;
    let evictedSlot = null;
    let plain;
    let tech;
    const isHit = slot !== -1;

    if (isHit) {
      hits++;
      const s = frames[slot];
      [plain, tech] = hitReasons(policy, p, slot, s);
      s.last_used_at = t;
      s.freq++;
    } else {
      const loaded = { page_id: p, loaded_at: t, last_used_at: t, freq: 1 };
      swap = swap.filter((x) => x !== p);
      slot = frames.indexOf(null);
      if (slot !== -1) {
        plain = `You asked for page ${p}. It is not in memory, so that is a miss. Slot ${slot} is free, so it loads there.`;
        tech = `MISS p=${p} | LOAD -> f${slot} (free frame)`;
      } else {
        slot = victim(policy, frames);
        const v = frames[slot];
        [plain, tech] = evictReasons(policy, p, slot, v, frames);
        swap = swap.filter((x) => x !== v.page_id);
        swap.push(v.page_id);
        evicted = v.page_id;
        evictedSlot = slot;
      }
      frames[slot] = loaded;
    }

    steps.push({
      step: t,
      page_ref: p,
      is_hit: isHit,
      hit_or_loaded_slot: slot,
      evicted_page: evicted,
      evicted_from_slot: evictedSlot,
      frames: frames.map((s) => s && { ...s }),
      next_evict_slot: victim(policy, frames),
      order_queue: orderQueue(policy, frames),
      swap_disk: swap.slice(),
      plain_reason: plain,
      tech_reason: tech,
    });
  }

  const n = refs.length;
  const misses = n - hits;
  const missRatio = n ? misses / n : 0;
  return {
    policy,
    frame_count: fc,
    reference: Array.from(refs),
    steps,
    hits,
    misses,
    hit_ratio: n ? hits / n : 0,
    miss_ratio: missRatio,
    thrashing: n >= fc + 2 && missRatio >= 0.75,
  };
}

// Belady's optimal miss count: evict the resident page whose next use is farthest.
function optimalFaults(frameCount, refs) {
  const fc = Math.max(frameCount, 1);
  const resident = [];
  let faults = 0;
  for (let i = 0; i < refs.length; i++) {
    const p = refs[i];
    if (resident.includes(p)) continue;
    faults++;
    if (resident.length === fc) {
      let out = 0;
      let farthest = -1;
      for (let k = 0; k < fc; k++) {
        let next = refs.indexOf(resident[k], i + 1);
        if (next === -1) next = Infinity;
        // Strictly farther only, so a tie keeps the page loaded first.
        if (next > farthest) {
          farthest = next;
          out = k;
        }
      }
      resident.splice(out, 1);
    }
    resident.push(p);
  }
  return faults;
}

// FIFO fault count without snapshots.
function fifoFaults(frameCount, refs) {
  const queue = [];
  let faults = 0;
  for (let i = 0; i < refs.length; i++) {
    const p = refs[i];
    if (queue.includes(p)) continue;
    faults++;
    if (queue.length === frameCount) queue.shift();
    queue.push(p);
  }
  return faults;
}

// All four runs and the optimal miss count; `solve_ms` is left to the caller.
export function compareAll(frames, refs) {
  return { results: POLICIES.map((p) => run(p, frames, refs)), optimal_misses: optimalFaults(frames, refs) };
}

// FIFO over 1 to 8 frames, flagging any rise in faults when a frame is added.
export function beladyScan(refs) {
  const faults = [];
  for (let f = 1; f <= BELADY_MAX_FRAMES; f++) faults.push({ frames: f, faults: fifoFaults(f, refs) });
  const anomalies = [];
  for (let i = 1; i < faults.length; i++) {
    const [a, b] = [faults[i - 1], faults[i]];
    if (b.faults > a.faults) anomalies.push({ from: a.frames, to: b.frames, faults_from: a.faults, faults_to: b.faults });
  }
  return { faults, anomalies, detected: anomalies.length > 0 };
}
