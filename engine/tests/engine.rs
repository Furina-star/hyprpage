//! Behaviour tests for the public engine API.

use hyprpage_engine::*;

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

#[test]
fn optimal_baseline() {
    assert_eq!(optimal_faults(3, &CLASS), 7);
    assert_eq!(optimal_faults(3, &BELADY), 7);
    assert_eq!(optimal_faults(4, &BELADY), 6);
    assert_eq!(optimal_faults(3, &[]), 0);
}

#[test]
fn optimal_never_worse() {
    for f in 1..=8 {
        for s in run_all(f, &CLASS) {
            assert!(optimal_faults(f, &CLASS) <= s.misses);
        }
    }
}
