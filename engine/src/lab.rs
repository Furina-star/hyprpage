//! The Lab experiment: many generated reference strings, faults counted without step snapshots.

use crate::analysis::{optimal_faults, optimal_replay};
use crate::policy::{victim, Policy};
use crate::sim::FrameSlot;
use serde::Serialize;

// Shape of the experiment, fixed so that every visit shows the same numbers.
const LISTS: u32 = 100_000;
const LIST_LEN: usize = 32;
const PAGES: u32 = 8;
const MIN_FRAMES: usize = 2;
const MAX_FRAMES: usize = 6;
const FRAME_COUNTS: usize = MAX_FRAMES - MIN_FRAMES + 1;
// Pages a "reused" list keeps coming back to, and how often (in percent).
const CURRENT: usize = 3;
const SWAP_PERCENT: u32 = 8;
const CURRENT_PERCENT: u32 = 80;
// Count-only runs keep their frames on the stack.
const SLOTS: usize = 8;

// How a list picks its pages.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ListKind {
    Reused,
    Equal,
}

// Splitmix64: tiny, seedable and good enough for generating test lists.
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Rng {
        Rng(seed)
    }

    // Uniform number below `n`.
    fn below(&mut self, n: u32) -> u32 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^= z >> 31;
        (((z >> 32) * u64::from(n)) >> 32) as u32
    }
}

// One reference string of the chosen kind.
pub fn lab_list(kind: ListKind, rng: &mut Rng) -> [u32; LIST_LEN] {
    let mut list = [0u32; LIST_LEN];
    if kind == ListKind::Equal {
        list.fill_with(|| rng.below(PAGES));
        return list;
    }
    // Three different pages are current; now and then one of them is replaced.
    let mut current = [0u32; CURRENT];
    for i in 0..CURRENT {
        current[i] = other_page(&current[..i], rng);
    }
    for slot in &mut list {
        if rng.below(100) < SWAP_PERCENT {
            let i = rng.below(CURRENT as u32) as usize;
            current[i] = other_page(&current, rng);
        }
        *slot = if rng.below(100) < CURRENT_PERCENT {
            current[rng.below(CURRENT as u32) as usize]
        } else {
            rng.below(PAGES)
        };
    }
    list
}

// A random page that is not in `taken`.
fn other_page(taken: &[u32], rng: &mut Rng) -> u32 {
    loop {
        let p = rng.below(PAGES);
        if !taken.contains(&p) {
            return p;
        }
    }
}

// Plays one policy over a list without recording snapshots, ranked exactly like `run`;
// `seen` gets true for every hit and false for every miss, in request order.
pub(crate) fn replay(policy: Policy, frame_count: usize, refs: &[u32], mut seen: impl FnMut(bool)) {
    let mut slots: [Option<FrameSlot>; SLOTS] = [None; SLOTS];
    let frames = &mut slots[..frame_count.clamp(1, SLOTS)];
    for (i, &p) in refs.iter().enumerate() {
        let t = i as u32 + 1;
        if let Some(s) = frames.iter_mut().flatten().find(|s| s.page_id == p) {
            s.last_used_at = t;
            s.freq += 1;
            seen(true);
            continue;
        }
        seen(false);
        let k = frames
            .iter()
            .position(Option::is_none)
            .or_else(|| victim(policy, frames))
            .expect("a free or evictable slot");
        frames[k] = Some(FrameSlot {
            page_id: p,
            loaded_at: t,
            last_used_at: t,
            freq: 1,
        });
    }
}

// Misses of one policy.
pub fn count_faults(policy: Policy, frame_count: usize, refs: &[u32]) -> u32 {
    let mut misses = 0;
    replay(policy, frame_count, refs, |hit| misses += !hit as u32);
    misses
}

// One list of the experiment and, per algorithm (FIFO, LRU, LFU, MFU, OPT), which requests hit.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct LabTrace {
    pub refs: Vec<u32>,
    pub hits: [Vec<bool>; 5],
}

// The list a run of this kind generates at position `index` (from 0), played by every algorithm.
pub fn lab_trace(kind: ListKind, frame_count: usize, index: u32) -> LabTrace {
    let mut run = LabRun::new(kind);
    for _ in 0..index {
        lab_list(kind, &mut run.rng);
    }
    let list = lab_list(kind, &mut run.rng);
    let mut hits: [Vec<bool>; 5] = Default::default();
    for (row, policy) in hits.iter_mut().zip(Policy::ALL) {
        replay(policy, frame_count, &list, |hit| row.push(hit));
    }
    optimal_replay(frame_count, &list, |hit| hits[4].push(hit));
    LabTrace {
        refs: list.to_vec(),
        hits,
    }
}

// A list on which FIFO faults more with one frame more.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct LabExample {
    pub refs: Vec<u32>,
    pub from: usize,
    pub to: usize,
    pub faults_from: u32,
    pub faults_to: u32,
}

// The largest such rise within the Lab's frame counts, the smallest frame count on a tie.
fn largest_rise(fifo: &[u32; FRAME_COUNTS]) -> Option<usize> {
    let mut best: Option<(u32, usize)> = None;
    for i in 0..FRAME_COUNTS - 1 {
        let rise = fifo[i + 1].saturating_sub(fifo[i]);
        if rise > best.map_or(0, |(r, _)| r) {
            best = Some((rise, i));
        }
    }
    best.map(|(_, i)| i)
}

// Describe the rise starting at index `i` of the FIFO counts.
fn example(refs: &[u32], fifo: &[u32; FRAME_COUNTS], i: usize) -> LabExample {
    LabExample {
        refs: refs.to_vec(),
        from: MIN_FRAMES + i,
        to: MIN_FRAMES + i + 1,
        faults_from: fifo[i],
        faults_to: fifo[i + 1],
    }
}

// Belady's anomaly in one list, if it has one.
pub fn belady_rise(refs: &[u32]) -> Option<LabExample> {
    let mut fifo = [0; FRAME_COUNTS];
    for (i, faults) in fifo.iter_mut().enumerate() {
        *faults = count_faults(Policy::Fifo, MIN_FRAMES + i, refs);
    }
    largest_rise(&fifo).map(|i| example(refs, &fifo, i))
}

// Running sums; the interface divides them by the number of lists.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct LabTotals {
    pub lists: u32,
    pub target: u32,
    // Per frame count: FIFO, LRU, LFU, MFU, OPT.
    pub faults: [[u32; 5]; FRAME_COUNTS],
    // Lists showing Belady's anomaly, and the one with the largest rise.
    pub belady: u32,
    pub example: Option<LabExample>,
}

// One list type's experiment, advanced in batches.
pub struct LabRun {
    kind: ListKind,
    rng: Rng,
    totals: LabTotals,
}

impl LabRun {
    pub fn new(kind: ListKind) -> LabRun {
        let seed = match kind {
            ListKind::Reused => 0x0068_7970_7270_6167,
            ListKind::Equal => 0x6571_7561_6C70_6167,
        };
        LabRun {
            kind,
            rng: Rng::new(seed),
            totals: LabTotals {
                lists: 0,
                target: LISTS,
                faults: [[0; 5]; FRAME_COUNTS],
                belady: 0,
                example: None,
            },
        }
    }

    // Run up to `lists` more lists, never past the target.
    pub fn step(&mut self, lists: u32) -> &LabTotals {
        for _ in 0..lists.min(LISTS - self.totals.lists) {
            self.one();
        }
        &self.totals
    }

    // Generate one list and add its counts.
    fn one(&mut self) {
        let list = lab_list(self.kind, &mut self.rng);
        let totals = &mut self.totals;
        let mut fifo = [0; FRAME_COUNTS];
        for (i, row) in totals.faults.iter_mut().enumerate() {
            let frames = MIN_FRAMES + i;
            for (col, policy) in Policy::ALL.into_iter().enumerate() {
                let misses = count_faults(policy, frames, &list);
                row[col] += misses;
                if policy == Policy::Fifo {
                    fifo[i] = misses;
                }
            }
            row[4] += optimal_faults(frames, &list);
        }
        totals.lists += 1;
        if let Some(i) = largest_rise(&fifo) {
            totals.belady += 1;
            let rise = fifo[i + 1] - fifo[i];
            // Keep the first list with the largest rise.
            let kept = totals
                .example
                .as_ref()
                .map_or(0, |e| e.faults_to - e.faults_from);
            if rise > kept {
                totals.example = Some(example(&list, &fifo, i));
            }
        }
    }
}
