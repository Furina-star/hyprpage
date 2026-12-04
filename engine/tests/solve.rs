//! Behaviour tests for the cheap per-policy counts the app solves with.
use hyprpage_engine::*;

const CLASS: [u32; 12] = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3];

// Counts must equal what the step-by-step run reports, for every policy.
fn assert_matches_runs(frames: usize, refs: &[u32]) {
    let out = count_all(frames, refs);
    assert_eq!(out.counts.len(), 4);
    for (c, policy) in out.counts.iter().zip(Policy::ALL) {
        let sim = run(policy, frames, refs);
        assert_eq!(c.policy, policy, "{refs:?} @{frames}");
        assert_eq!(
            (c.hits, c.misses, c.thrashing),
            (sim.hits, sim.misses, sim.thrashing),
            "{policy:?} {refs:?} @{frames}"
        );
        let prefix: Vec<u32> = std::iter::once(0)
            .chain(sim.steps.iter().scan(0u32, |h, s| {
                *h += s.is_hit as u32;
                Some(*h)
            }))
            .collect();
        assert_eq!(c.hit_prefix, prefix, "{policy:?} {refs:?} @{frames}");
    }
    assert_eq!(out.optimal_misses, optimal_faults(frames, refs));
}

#[test]
fn counts_match_full_runs_on_the_class_list() {
    for frames in 2..=6 {
        assert_matches_runs(frames, &CLASS);
    }
}

#[test]
fn counts_match_full_runs_on_random_lists() {
    // Small deterministic generator, so this test does not depend on the Lab's.
    let mut seed = 11u64;
    let mut next = move || {
        seed = seed
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        (seed >> 33) as u32
    };
    for _ in 0..200 {
        let len = (next() % 65) as usize;
        let refs: Vec<u32> = (0..len).map(|_| next() % 10).collect();
        for frames in 2..=6 {
            assert_matches_runs(frames, &refs);
        }
    }
}

#[test]
fn counts_handle_empty_and_single_lists() {
    for frames in [2, 6] {
        assert_matches_runs(frames, &[]);
        assert_matches_runs(frames, &[4]);
        assert_matches_runs(frames, &[4, 4, 4, 4]);
    }
}

// The app caps lists at 64, but the exported function takes any length.
#[test]
fn counts_survive_lists_longer_than_u16() {
    let refs = vec![4u32; 70_000];
    let out = count_all(3, &refs);
    for c in &out.counts {
        assert_eq!((c.hits, c.misses), (69_999, 1), "{:?}", c.policy);
        assert_eq!(c.hit_prefix.len(), 70_001);
        assert_eq!(c.hit_prefix[70_000], 69_999);
    }
}
