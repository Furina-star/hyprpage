//! Step-by-step simulation: snapshot types, explanations and the run loop.

use crate::analysis::optimal_faults;
use crate::lab::replay;
use crate::policy::{order_queue, victim, Policy};
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct FrameSlot {
    pub page_id: u32,
    pub loaded_at: u32,
    pub last_used_at: u32,
    pub freq: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct Step {
    pub step: u32,
    pub page_ref: u32,
    pub is_hit: bool,
    pub hit_or_loaded_slot: usize,
    pub evicted_page: Option<u32>,
    pub evicted_from_slot: Option<usize>,
    pub frames: Vec<Option<FrameSlot>>,
    pub next_evict_slot: Option<usize>,
    pub order_queue: Vec<u32>,
    pub swap_disk: Vec<u32>,
    pub plain_reason: String,
    pub tech_reason: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Simulation {
    pub policy: Policy,
    pub frame_count: usize,
    pub reference: Vec<u32>,
    pub steps: Vec<Step>,
    pub hits: u32,
    pub misses: u32,
    pub hit_ratio: f64,
    pub miss_ratio: f64,
    pub thrashing: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct CompareAll {
    pub results: Vec<Simulation>,
    pub optimal_misses: u32,
    pub solve_ms: f64,
}

// Pages tied with the victim on frequency (LFU/MFU tie-break audit).
fn freq_ties(frames: &[Option<FrameSlot>], victim: &FrameSlot) -> Vec<u32> {
    frames
        .iter()
        .flatten()
        .filter(|s| s.page_id != victim.page_id && s.freq == victim.freq)
        .map(|s| s.page_id)
        .collect()
}

// Page list with a prefix on each, for explanation text.
fn join_pages(pages: &[u32], prefix: &str, sep: &str) -> String {
    pages
        .iter()
        .map(|p| format!("{prefix}{p}"))
        .collect::<Vec<_>>()
        .join(sep)
}

// Plain + technical explanation for a hit.
fn hit_reasons(policy: Policy, p: u32, slot: usize, before: &FrameSlot) -> (String, String) {
    let plain_tail = match policy {
        Policy::Fifo => "FIFO keeps its original arrival order, so nothing moves.".to_string(),
        Policy::Lru => "It becomes the most recently used page.".to_string(),
        Policy::Lfu | Policy::Mfu => format!("Its use count rises to {}.", before.freq + 1),
    };
    let tech_tail = match policy {
        Policy::Fifo => format!("queue unchanged (in=t{})", before.loaded_at),
        Policy::Lru => format!("last_used t{} -> now", before.last_used_at),
        Policy::Lfu | Policy::Mfu => format!("freq {} -> {}", before.freq, before.freq + 1),
    };
    (
        format!("Page {p} is already in VRAM (frame {slot}): hit, no swap needed. {plain_tail}"),
        format!("HIT p={p} @f{slot} | {tech_tail}"),
    )
}

// Plain + technical explanation for an eviction.
fn evict_reasons(
    policy: Policy,
    p: u32,
    slot: usize,
    v: &FrameSlot,
    frames: &[Option<FrameSlot>],
) -> (String, String) {
    let ties = match policy {
        Policy::Lfu | Policy::Mfu => freq_ties(frames, v),
        _ => Vec::new(),
    };
    let (plain_why, tech_why) = match policy {
        Policy::Fifo => (
            format!(
                "page {} has been in VRAM the longest (since t{})",
                v.page_id, v.loaded_at
            ),
            format!("oldest arrival in=t{}", v.loaded_at),
        ),
        Policy::Lru => (
            format!(
                "page {} was used least recently (t{})",
                v.page_id, v.last_used_at
            ),
            format!("least recently used=t{}", v.last_used_at),
        ),
        Policy::Lfu | Policy::Mfu => {
            let (word, key) = if policy == Policy::Lfu {
                ("fewest", "min")
            } else {
                ("most", "max")
            };
            let mut plain = format!("page {} has the {word} uses ({})", v.page_id, v.freq);
            let mut tech = format!("{key} freq={}", v.freq);
            if !ties.is_empty() {
                plain.push_str(&format!(
                    ", tied with {}; the one loaded first leaves",
                    join_pages(&ties, "page ", ", ")
                ));
                tech.push_str(&format!(
                    "; tied with {} -> FIFO tie-break",
                    join_pages(&ties, "p=", ",")
                ));
            }
            (plain, tech)
        }
    };
    (
        format!(
            "Page {p} is not in VRAM and all frames are full. Since {plain_why}, it is swapped out and page {p} loads into frame {slot}."
        ),
        format!(
            "MISS p={p} | EVICT p={} @f{slot} ({tech_why}) | LOAD -> f{slot}",
            v.page_id
        ),
    )
}

// Run one policy over a reference string, recording a full snapshot per step.
pub fn run(policy: Policy, frame_count: usize, refs: &[u32]) -> Simulation {
    let fc = frame_count.max(1);
    let mut frames: Vec<Option<FrameSlot>> = vec![None; fc];
    let mut swap: Vec<u32> = Vec::new();
    let mut steps = Vec::with_capacity(refs.len());
    let mut hits = 0u32;

    for (i, &p) in refs.iter().enumerate() {
        let t = i as u32 + 1;
        let resident = frames
            .iter()
            .position(|f| matches!(f, Some(s) if s.page_id == p));

        let (is_hit, slot, evicted_page, evicted_from_slot, plain, tech) = match resident {
            Some(k) => {
                hits += 1;
                let s = frames[k].as_mut().expect("resident slot");
                let (plain, tech) = hit_reasons(policy, p, k, s);
                // Metadata is tracked for every policy; only the policy's key drives eviction.
                s.last_used_at = t;
                s.freq += 1;
                (true, k, None, None, plain, tech)
            }
            None => {
                let new = Some(FrameSlot {
                    page_id: p,
                    loaded_at: t,
                    last_used_at: t,
                    freq: 1,
                });
                swap.retain(|&x| x != p);
                if let Some(k) = frames.iter().position(Option::is_none) {
                    frames[k] = new;
                    (
                        false,
                        k,
                        None,
                        None,
                        format!("Page {p} is not in VRAM. Frame {k} is free, so it loads there."),
                        format!("MISS p={p} | LOAD -> f{k} (free frame)"),
                    )
                } else {
                    let k = victim(policy, &frames).expect("full frames have a victim");
                    let v = frames[k].expect("victim slot");
                    let (plain, tech) = evict_reasons(policy, p, k, &v, &frames);
                    // Counter resets on eviction: the evicted slot is simply replaced.
                    swap.retain(|&x| x != v.page_id);
                    swap.push(v.page_id);
                    frames[k] = new;
                    (false, k, Some(v.page_id), Some(k), plain, tech)
                }
            }
        };

        steps.push(Step {
            step: t,
            page_ref: p,
            is_hit,
            hit_or_loaded_slot: slot,
            evicted_page,
            evicted_from_slot,
            next_evict_slot: victim(policy, &frames),
            order_queue: order_queue(policy, &frames),
            frames: frames.clone(),
            swap_disk: swap.clone(),
            plain_reason: plain,
            tech_reason: tech,
        });
    }

    let n = refs.len() as u32;
    let misses = n - hits;
    let (hit_ratio, miss_ratio) = if n == 0 {
        (0.0, 0.0)
    } else {
        (hits as f64 / n as f64, misses as f64 / n as f64)
    };
    Simulation {
        policy,
        frame_count: fc,
        reference: refs.to_vec(),
        steps,
        hits,
        misses,
        hit_ratio,
        miss_ratio,
        thrashing: refs.len() >= fc + 2 && miss_ratio >= 0.75,
    }
}

// Run all four policies on the same input.
pub fn run_all(frame_count: usize, refs: &[u32]) -> Vec<Simulation> {
    Policy::ALL
        .iter()
        .map(|&p| run(p, frame_count, refs))
        .collect()
}

// Totals of one policy without any step snapshots.
#[derive(Clone, Debug, Serialize)]
pub struct PolicyCounts {
    pub policy: Policy,
    pub hits: u32,
    pub misses: u32,
    pub thrashing: bool,
    // Hits within the first i requests, for i in 0..=refs.len().
    pub hit_prefix: Vec<u16>,
}

#[derive(Clone, Debug, Serialize)]
pub struct SolveCounts {
    pub counts: Vec<PolicyCounts>,
    pub optimal_misses: u32,
}

// Counts for all four policies plus OPT, the cheap half of `compare_all`.
pub fn count_all(frame_count: usize, refs: &[u32]) -> SolveCounts {
    let fc = frame_count.max(1);
    let n = refs.len();
    let counts = Policy::ALL
        .iter()
        .map(|&policy| {
            let mut hit_prefix = Vec::with_capacity(n + 1);
            hit_prefix.push(0u16);
            let mut hits = 0u16;
            replay(policy, fc, refs, |hit| {
                hits += hit as u16;
                hit_prefix.push(hits);
            });
            let misses = n as u32 - hits as u32;
            // Same rule as `run`.
            let miss_ratio = if n == 0 {
                0.0
            } else {
                misses as f64 / n as f64
            };
            PolicyCounts {
                policy,
                hits: hits as u32,
                misses,
                thrashing: n >= fc + 2 && miss_ratio >= 0.75,
                hit_prefix,
            }
        })
        .collect();
    SolveCounts {
        counts,
        optimal_misses: optimal_faults(fc, refs),
    }
}
