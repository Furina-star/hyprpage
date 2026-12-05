//! The Lab experiment: many generated reference strings, faults counted without step snapshots.

use crate::analysis::optimal_replay;
use crate::fast::{fast_faults, fast_lru_all, fast_optimal};
use crate::policy::{victim, Policy};
use crate::sim::FrameSlot;
use serde::Serialize;

// Shape of the experiment, fixed so that every visit shows the same numbers for the same number of lists. The most
// lists a run may have keeps every sum below `u32::MAX` (at most 32 faults per list).
pub const MAX_LISTS: u32 = 100_000_000;
const LIST_LEN: usize = 32;
const PAGES: u32 = 8;
const MIN_FRAMES: usize = 2;
const MAX_FRAMES: usize = 6;
const FRAME_COUNTS: usize = MAX_FRAMES - MIN_FRAMES + 1;
// Pages a "reused" list keeps coming back to, and how often (in percent).
const CURRENT: usize = 3;
const SWAP_PERCENT: u32 = 8;
const CURRENT_PERCENT: u32 = 80;
// A "hot" list: this many pages are asked for all the time (HOT_PERCENT of requests); the others pass through once
// each, in a fixed order, like a scan.
const HOT: usize = 3;
const HOT_PERCENT: u32 = 60;
// A "loop" list walks the pages 0, 1, 2 ... in order and starts over, now and then (STUTTER_PERCENT) asking for the
// same page twice; its length is picked from this range, always longer than the most frames, so the page needed next
// is the one that was dropped first.
const LOOP_MIN: u32 = 7;
const LOOP_MAX: u32 = 8;
const STUTTER_PERCENT: u32 = 25;
// Count-only runs keep their frames on the stack.
const SLOTS: usize = 8;

// How a list picks its pages.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ListKind {
    Reused,
    Equal,
    Hot,
    Loop,
}

impl ListKind {
    pub const ALL: [ListKind; 4] = [
        ListKind::Reused,
        ListKind::Equal,
        ListKind::Hot,
        ListKind::Loop,
    ];

    // The name the page uses for this kind.
    pub fn parse(name: &str) -> Option<ListKind> {
        match name {
            "reused" => Some(ListKind::Reused),
            "equal" => Some(ListKind::Equal),
            "hot" => Some(ListKind::Hot),
            "loop" => Some(ListKind::Loop),
            _ => None,
        }
    }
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
    match kind {
        ListKind::Equal => {
            list.fill_with(|| rng.below(PAGES));
            return list;
        }
        ListKind::Hot => return hot_list(rng),
        ListKind::Loop => return loop_list(rng),
        ListKind::Reused => {}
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

// A few hot pages with a stream of one-off pages between them.
fn hot_list(rng: &mut Rng) -> [u32; LIST_LEN] {
    let mut hot = [0u32; HOT];
    for i in 0..HOT {
        hot[i] = other_page(&hot[..i], rng);
    }
    let mut cold = [0u32; PAGES as usize - HOT];
    let mut next = 0;
    for page in 0..PAGES {
        if !hot.contains(&page) {
            cold[next] = page;
            next += 1;
        }
    }
    // Shuffle the scan order so lists differ.
    for i in (1..cold.len()).rev() {
        cold.swap(i, rng.below(i as u32 + 1) as usize);
    }
    let mut scan = rng.below(cold.len() as u32) as usize;
    let mut list = [0u32; LIST_LEN];
    for slot in &mut list {
        *slot = if rng.below(100) < HOT_PERCENT {
            hot[rng.below(HOT as u32) as usize]
        } else {
            scan = (scan + 1) % cold.len();
            cold[scan]
        };
    }
    list
}

// Pages 0, 1, 2 ... in order and round again, from a random place in the loop, with an odd repeat now and then.
fn loop_list(rng: &mut Rng) -> [u32; LIST_LEN] {
    let len = LOOP_MIN + rng.below(LOOP_MAX - LOOP_MIN + 1);
    let start = rng.below(len);
    let mut list = [0u32; LIST_LEN];
    let mut at = start;
    for (i, slot) in list.iter_mut().enumerate() {
        if i > 0 && rng.below(100) >= STUTTER_PERCENT {
            at = (at + 1) % len;
        }
        *slot = at;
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

// Where a run of this kind starts its generator.
fn base_seed(kind: ListKind) -> u64 {
    match kind {
        ListKind::Reused => 0x0068_7970_7270_6167,
        ListKind::Equal => 0x6571_7561_6C70_6167,
        ListKind::Hot => 0x686F_7473_6361_6E73,
        ListKind::Loop => 0x6C6F_6F70_7363_616E,
    }
}

// The list at position `index` of a run (from 0). Each list is seeded from its kind and position alone, so any slice
// of a run can be made on its own, on any thread, and still gives the same lists.
pub fn list_at(kind: ListKind, index: u32) -> [u32; LIST_LEN] {
    let seed = base_seed(kind) ^ u64::from(index).wrapping_mul(0xD1B5_4A32_D192_ED03);
    lab_list(kind, &mut Rng::new(seed))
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
    let list = list_at(kind, index);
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
    // Lists showing Belady's anomaly, and the one with the largest rise (and its position in the run).
    pub belady: u32,
    pub example: Option<LabExample>,
    pub example_at: Option<u32>,
}

impl LabTotals {
    fn empty(target: u32) -> LabTotals {
        LabTotals {
            lists: 0,
            target: target.min(MAX_LISTS),
            faults: [[0; 5]; FRAME_COUNTS],
            belady: 0,
            example: None,
            example_at: None,
        }
    }

    // Faults the kept example adds with its extra frame.
    fn rise(&self) -> u32 {
        self.example
            .as_ref()
            .map_or(0, |e| e.faults_to - e.faults_from)
    }

    // Add another slice of the same run. The kept example is the largest rise, the earliest list on a tie, so the
    // result is the same whatever the slicing and the order.
    pub fn merge(&mut self, other: &LabTotals) {
        self.lists += other.lists;
        self.belady += other.belady;
        for (row, add) in self.faults.iter_mut().zip(&other.faults) {
            for (sum, n) in row.iter_mut().zip(add) {
                *sum += n;
            }
        }
        let (mine, theirs) = (self.rise(), other.rise());
        if theirs > mine || (theirs == mine && theirs > 0 && other.example_at < self.example_at) {
            self.example = other.example.clone();
            self.example_at = other.example_at;
        }
    }
}

// Count list number `index` into `totals`.
fn tally(kind: ListKind, totals: &mut LabTotals, index: u32) {
    let list = list_at(kind, index);
    let mut refs = [0u8; LIST_LEN];
    for (to, &page) in refs.iter_mut().zip(&list) {
        *to = page as u8;
    }
    let mut fifo = [0; FRAME_COUNTS];
    // LRU for every frame count comes from one pass.
    let lru = fast_lru_all(&refs);
    for (i, row) in totals.faults.iter_mut().enumerate() {
        let frames = MIN_FRAMES + i;
        for (col, policy) in Policy::ALL.into_iter().enumerate() {
            let misses = if policy == Policy::Lru {
                lru[frames - 1]
            } else {
                fast_faults(policy, frames, &refs)
            };
            row[col] += misses;
            if policy == Policy::Fifo {
                fifo[i] = misses;
            }
        }
        row[4] += fast_optimal(frames, &refs);
    }
    totals.lists += 1;
    if let Some(i) = largest_rise(&fifo) {
        totals.belady += 1;
        let rise = fifo[i + 1] - fifo[i];
        // Keep the first list with the largest rise.
        if rise > totals.rise() {
            totals.example = Some(example(&list, &fifo, i));
            totals.example_at = Some(index);
        }
    }
}

// The totals of lists `from` up to `to` (never past `target`) of one kind, counted on their own.
pub fn lab_range(kind: ListKind, from: u32, to: u32, target: u32) -> LabTotals {
    let mut totals = LabTotals::empty(target);
    for index in from..to.min(totals.target) {
        tally(kind, &mut totals, index);
    }
    totals
}

// One list type's experiment from the first list on, advanced in batches.
pub struct LabRun {
    kind: ListKind,
    totals: LabTotals,
}

impl LabRun {
    pub fn new(kind: ListKind, target: u32) -> LabRun {
        LabRun {
            kind,
            totals: LabTotals::empty(target),
        }
    }

    // Run up to `lists` more lists, never past the target.
    pub fn step(&mut self, lists: u32) -> &LabTotals {
        let from = self.totals.lists;
        let to = from.saturating_add(lists).min(self.totals.target);
        for index in from..to {
            tally(self.kind, &mut self.totals, index);
        }
        &self.totals
    }
}
