//! The plain-English sentences use the shared vocabulary: miss, memory, slot, kicks out.

use hyprpage_engine::*;

const CLASS: [u32; 12] = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3];

#[test]
fn a_hit_says_hit_and_names_the_slot() {
    let s = run(Policy::Fifo, 3, &CLASS);
    assert_eq!(
        s.steps[4].plain_reason,
        "Page 0 is already in memory (slot 1), so that is a hit. FIFO keeps its original arrival order, so nothing moves."
    );
}

#[test]
fn a_miss_into_a_free_slot_says_miss() {
    let s = run(Policy::Fifo, 3, &CLASS);
    assert_eq!(
        s.steps[0].plain_reason,
        "You asked for page 7. It is not in memory, so that is a miss. Slot 0 is free, so it loads there."
    );
}

#[test]
fn a_full_memory_says_who_is_kicked_out_and_why() {
    let s = run(Policy::Fifo, 3, &CLASS);
    assert_eq!(
        s.steps[3].plain_reason,
        "You asked for page 2. It is not in memory, so that is a miss. Memory is full, so FIFO kicks out page 7: it has been in memory the longest (since t1). Page 2 loads into slot 0."
    );
    let s = run(Policy::Lru, 3, &CLASS);
    assert!(s.steps[3]
        .plain_reason
        .contains("so LRU kicks out page 7: it was used least recently (t1)."));
}

#[test]
fn a_frequency_tie_still_names_the_tied_pages() {
    let s = run(Policy::Lfu, 3, &CLASS);
    assert!(s.steps[3].plain_reason.contains(
        "so LFU kicks out page 7: it has the fewest uses (1), tied with page 0, page 1; the one loaded first leaves."
    ));
    let s = run(Policy::Mfu, 3, &CLASS);
    assert!(s.steps[5].plain_reason.contains("it has the most uses (2)"));
}

#[test]
fn no_plain_sentence_uses_the_old_words() {
    for policy in Policy::ALL {
        for st in run(policy, 3, &CLASS).steps {
            for old in ["VRAM", "evict", "frame", "swapped"] {
                assert!(
                    !st.plain_reason.contains(old),
                    "{policy:?} {}",
                    st.plain_reason
                );
            }
        }
    }
}
