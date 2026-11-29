//! Replacement policies and how each one ranks resident pages for eviction.

use crate::sim::FrameSlot;
use serde::Serialize;

// Swap this to change the built-in default policy (UI pin and ?default= override it).
pub const DEFAULT_POLICY: Policy = Policy::Fifo;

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

    // Lower-case ID used by the UI.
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
    pub(crate) fn priority(self, s: &FrameSlot) -> (i64, u32) {
        match self {
            Policy::Fifo => (s.loaded_at as i64, 0),
            Policy::Lru => (s.last_used_at as i64, 0),
            Policy::Lfu => (s.freq as i64, s.loaded_at),
            Policy::Mfu => (-(s.freq as i64), s.loaded_at),
        }
    }
}

// Slot that would be evicted on the next miss, only when every frame is full.
pub(crate) fn victim(policy: Policy, frames: &[Option<FrameSlot>]) -> Option<usize> {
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
pub(crate) fn order_queue(policy: Policy, frames: &[Option<FrameSlot>]) -> Vec<u32> {
    let mut resident: Vec<&FrameSlot> = frames.iter().flatten().collect();
    resident.sort_by_key(|s| policy.priority(s));
    resident.iter().map(|s| s.page_id).collect()
}
