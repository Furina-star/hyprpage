//! Whole-string analysis: optimal baseline, Belady anomaly sweep and access time formulas.

use serde::Serialize;
use std::collections::VecDeque;

// Upper frame count swept by the Belady scanner.
pub const BELADY_MAX_FRAMES: usize = 8;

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

// Belady's optimal policy (needs the future, so it is only a yardstick): evict the page
// whose next use is farthest; among pages never used again, the oldest loaded leaves.
// `seen` gets true for every hit and false for every miss, in request order.
pub(crate) fn optimal_replay(frame_count: usize, refs: &[u32], mut seen: impl FnMut(bool)) {
    let fc = frame_count.max(1);
    // Resident pages in load order, oldest first.
    let mut resident: Vec<u32> = Vec::with_capacity(fc);
    for (i, &p) in refs.iter().enumerate() {
        if resident.contains(&p) {
            seen(true);
            continue;
        }
        seen(false);
        if resident.len() == fc {
            let rest = &refs[i + 1..];
            let next_use = |page: u32| rest.iter().position(|&r| r == page).unwrap_or(usize::MAX);
            // Reversed so that `max_by_key`, which keeps the last maximum, picks the oldest.
            let out = (0..fc)
                .rev()
                .max_by_key(|&k| next_use(resident[k]))
                .expect("full frames have a victim");
            resident.remove(out);
        }
        resident.push(p);
    }
}

// Misses of the optimal policy.
pub fn optimal_faults(frame_count: usize, refs: &[u32]) -> u32 {
    let mut faults = 0;
    optimal_replay(frame_count, refs, |hit| faults += !hit as u32);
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
