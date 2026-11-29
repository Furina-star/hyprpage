//! hyprpage engine: deterministic FIFO/LRU/LFU/MFU page replacement with
//! per-step snapshots, EAT calculators and a Belady's anomaly scanner,
//! exposed to JavaScript through wasm-bindgen.

use serde::Serialize;
use std::collections::VecDeque;
use wasm_bindgen::prelude::*;

// Swap this to change the built-in default policy (UI pin and ?default= override it).
pub const DEFAULT_POLICY: Policy = Policy::Fifo;
// Upper frame count swept by the Belady scanner.
pub const BELADY_MAX_FRAMES: usize = 8;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Policy {
    Fifo,
    Lru,
    Lfu,
    Mfu,
}

impl Policy {
    pub const ALL: [Policy; 4] = [Policy::Fifo, Policy::Lru, Policy::Lfu, Policy::Mfu];

    // Parse a case-insensitive policy name.
    pub fn parse(s: &str) -> Option<Policy> {
        match s.trim().to_ascii_lowercase().as_str() {
            "fifo" => Some(Policy::Fifo),
            "lru" => Some(Policy::Lru),
            "lfu" => Some(Policy::Lfu),
            "mfu" => Some(Policy::Mfu),
            _ => None,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Policy::Fifo => "fifo",
            Policy::Lru => "lru",
            Policy::Lfu => "lfu",
            Policy::Mfu => "mfu",
        }
    }

    // Eviction priority key: the smallest key is evicted first.
    // LFU/MFU break frequency ties by arrival time (FIFO).
    fn priority(self, s: &FrameSlot) -> (i64, u32) {
        match self {
            Policy::Fifo => (s.loaded_at as i64, 0),
            Policy::Lru => (s.last_used_at as i64, 0),
            Policy::Lfu => (s.freq as i64, s.loaded_at),
            Policy::Mfu => (-(s.freq as i64), s.loaded_at),
        }
    }
}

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
    pub solve_ms: f64,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct FrameFaults {
    pub frames: usize,
    pub faults: u32,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Anomaly {
    pub from: usize,
    pub to: usize,
    pub faults_from: u32,
    pub faults_to: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct BeladyReport {
    pub faults: Vec<FrameFaults>,
    pub anomalies: Vec<Anomaly>,
    pub detected: bool,
}

// Slot that would be evicted on the next miss, only when every frame is full.
fn victim(policy: Policy, frames: &[Option<FrameSlot>]) -> Option<usize> {
    if frames.iter().any(Option::is_none) {
        return None;
    }
    frames
        .iter()
        .enumerate()
        .filter_map(|(i, f)| f.as_ref().map(|s| (i, policy.priority(s))))
        .min_by_key(|&(_, key)| key)
        .map(|(i, _)| i)
}

// Resident pages ordered from next victim to safest.
fn order_queue(policy: Policy, frames: &[Option<FrameSlot>]) -> Vec<u32> {
    let mut resident: Vec<&FrameSlot> = frames.iter().flatten().collect();
    resident.sort_by_key(|s| policy.priority(s));
    resident.iter().map(|s| s.page_id).collect()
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

// Allocation-light FIFO fault counter used by the Belady sweep.
pub fn fifo_faults(frame_count: usize, refs: &[u32]) -> u32 {
    let fc = frame_count.max(1);
    let mut q: VecDeque<u32> = VecDeque::with_capacity(fc);
    let mut faults = 0;
    for &p in refs {
        if q.contains(&p) {
            continue;
        }
        faults += 1;
        if q.len() == fc {
            q.pop_front();
        }
        q.push_back(p);
    }
    faults
}

// Sweep FIFO over 1..=8 frames and flag any f -> f+1 fault increase.
pub fn belady(refs: &[u32]) -> BeladyReport {
    let faults: Vec<FrameFaults> = (1..=BELADY_MAX_FRAMES)
        .map(|f| FrameFaults {
            frames: f,
            faults: fifo_faults(f, refs),
        })
        .collect();
    let anomalies: Vec<Anomaly> = faults
        .windows(2)
        .filter(|w| w[1].faults > w[0].faults)
        .map(|w| Anomaly {
            from: w[0].frames,
            to: w[1].frames,
            faults_from: w[0].faults,
            faults_to: w[1].faults,
        })
        .collect();
    BeladyReport {
        detected: !anomalies.is_empty(),
        faults,
        anomalies,
    }
}

// Demand paging EAT in ns: (1 - p) * ma + p * t_pf (t_pf given in ms).
pub fn demand_eat(p: f64, ma_ns: f64, t_pf_ms: f64) -> f64 {
    (1.0 - p) * ma_ns + p * t_pf_ms * 1_000_000.0
}

// TLB EAT: alpha * (t_tlb + t_mem) + (1 - alpha) * (t_tlb + 2 * t_mem).
pub fn tlb_eat(alpha: f64, t_tlb: f64, t_mem: f64) -> f64 {
    alpha * (t_tlb + t_mem) + (1.0 - alpha) * (t_tlb + 2.0 * t_mem)
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = performance, js_name = now)]
    fn perf_now() -> f64;
}

#[cfg(not(target_arch = "wasm32"))]
fn perf_now() -> f64 {
    0.0
}

// Serialize to plain JS objects (None -> null).
fn to_js<T: Serialize>(v: &T) -> Result<JsValue, JsValue> {
    v.serialize(&serde_wasm_bindgen::Serializer::json_compatible())
        .map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn default_policy() -> String {
    DEFAULT_POLICY.name().to_string()
}

#[wasm_bindgen]
pub fn simulate(policy: &str, frames: usize, refs: &[u32]) -> Result<JsValue, JsValue> {
    let p = Policy::parse(policy).ok_or_else(|| JsValue::from_str("unknown policy"))?;
    to_js(&run(p, frames, refs))
}

#[wasm_bindgen]
pub fn compare_all(frames: usize, refs: &[u32]) -> Result<JsValue, JsValue> {
    let t0 = perf_now();
    let results = run_all(frames, refs);
    let solve_ms = perf_now() - t0;
    to_js(&CompareAll { results, solve_ms })
}

#[wasm_bindgen]
pub fn eat_demand(miss_ratio: f64, ma_ns: f64, t_pf_ms: f64) -> f64 {
    demand_eat(miss_ratio, ma_ns, t_pf_ms)
}

#[wasm_bindgen]
pub fn eat_tlb(alpha: f64, t_tlb: f64, t_mem: f64) -> f64 {
    tlb_eat(alpha, t_tlb, t_mem)
}

#[wasm_bindgen]
pub fn belady_scan(refs: &[u32]) -> Result<JsValue, JsValue> {
    to_js(&belady(refs))
}

#[cfg(test)]
mod tests {
    use super::*;

    const CLASS: [u32; 12] = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3];
    const BELADY: [u32; 12] = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];

    fn hm(p: Policy, f: usize, r: &[u32]) -> (u32, u32) {
        let s = run(p, f, r);
        (s.misses, s.hits)
    }

    #[test]
    fn class_notes_fifo() {
        assert_eq!(hm(Policy::Fifo, 3, &CLASS), (10, 2));
    }

    #[test]
    fn class_notes_lru() {
        assert_eq!(hm(Policy::Lru, 3, &CLASS), (9, 3));
    }

    #[test]
    fn class_notes_lfu() {
        assert_eq!(hm(Policy::Lfu, 3, &CLASS), (8, 4));
    }

    #[test]
    fn class_notes_mfu() {
        assert_eq!(hm(Policy::Mfu, 3, &CLASS), (10, 2));
    }

    #[test]
    fn belady_fifo_counts_and_scanner() {
        assert_eq!(hm(Policy::Fifo, 3, &BELADY).0, 9);
        assert_eq!(hm(Policy::Fifo, 4, &BELADY).0, 10);
        assert_eq!(fifo_faults(3, &BELADY), 9);
        assert_eq!(fifo_faults(4, &BELADY), 10);
        let r = belady(&BELADY);
        assert!(r.detected);
        assert!(r.anomalies.iter().any(|a| a.from == 3 && a.to == 4));
        assert_eq!(r.faults.len(), BELADY_MAX_FRAMES);
    }

    #[test]
    fn no_anomaly_on_class_notes() {
        assert!(!belady(&CLASS).detected);
    }

    #[test]
    fn fifo_hit_keeps_arrival() {
        let s = run(Policy::Fifo, 3, &[1, 2, 1]);
        let f = s.steps[2].frames[0].unwrap();
        assert_eq!((f.page_id, f.loaded_at, f.last_used_at), (1, 1, 3));
        assert_eq!(s.steps[2].order_queue, vec![1, 2]);
    }

    #[test]
    fn lfu_tie_break_and_reset() {
        // t4: all freq=1 -> evict p=7 via FIFO tie-break.
        let s = run(Policy::Lfu, 3, &CLASS);
        let st = &s.steps[3];
        assert_eq!(st.evicted_page, Some(7));
        assert!(st
            .tech_reason
            .contains("min freq=1; tied with p=0,p=1 -> FIFO tie-break"));
        // Reloaded pages restart at freq 1.
        // t4 evicts p=1 (freq 1), t5 reloads it with a fresh counter.
        let r = run(Policy::Lfu, 2, &[1, 2, 2, 3, 1]);
        assert_eq!(r.steps[3].evicted_page, Some(1));
        let one = r.steps[4]
            .frames
            .iter()
            .flatten()
            .find(|f| f.page_id == 1)
            .unwrap();
        assert_eq!(one.freq, 1);
    }

    #[test]
    fn mfu_evicts_most_frequent() {
        let s = run(Policy::Mfu, 3, &CLASS);
        assert_eq!(s.steps[5].evicted_page, Some(0));
        assert!(s.steps[5].tech_reason.contains("max freq=2"));
    }

    #[test]
    fn snapshots_and_swap_disk() {
        let s = run(Policy::Fifo, 3, &CLASS);
        assert_eq!(s.steps.len(), 12);
        assert!(s.steps.iter().all(|st| st.frames.len() == 3));
        assert_eq!(s.steps[1].next_evict_slot, None);
        assert_eq!(s.steps[2].next_evict_slot, Some(0));
        // t4 evicts 7 to swap; t8 evicts 0... 7 never returns.
        assert_eq!(s.steps[3].swap_disk, vec![7]);
        assert!(s.steps[11].swap_disk.iter().all(|p| !s.steps[11]
            .frames
            .iter()
            .flatten()
            .any(|f| f.page_id == *p)));
    }

    #[test]
    fn thrashing_flag() {
        let r = [0, 1, 2, 3, 0, 1, 2, 3];
        assert!(run(Policy::Fifo, 3, &r).thrashing);
        // FIFO class notes: 10/12 misses >= 0.75; LFU: 8/12 below threshold.
        assert!(run(Policy::Fifo, 3, &CLASS).thrashing);
        assert!(!run(Policy::Lfu, 3, &CLASS).thrashing);
        assert!(!run(Policy::Fifo, 3, &[0, 1, 2, 3]).thrashing);
    }

    #[test]
    fn eat_formulas() {
        assert!((demand_eat(0.0, 200.0, 8.0) - 200.0).abs() < 1e-9);
        assert!((demand_eat(0.001, 200.0, 8.0) - 8199.8).abs() < 1e-6);
        assert!((tlb_eat(0.8, 20.0, 100.0) - 140.0).abs() < 1e-9);
    }

    #[test]
    fn empty_and_parse() {
        let s = run(Policy::Lru, 3, &[]);
        assert_eq!((s.hits, s.misses, s.miss_ratio), (0, 0, 0.0));
        assert_eq!(Policy::parse(" LFU "), Some(Policy::Lfu));
        assert_eq!(Policy::parse("opt"), None);
        assert_eq!(default_policy(), "fifo");
    }
}
