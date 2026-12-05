//! Behaviour tests for the Lab experiment.
use hyprpage_engine::*;

const KINDS: [ListKind; 4] = ListKind::ALL;

// Every count the Lab reports must be what the step-by-step engine would show.
#[test]
fn counts_match_the_step_by_step_engine() {
    for kind in KINDS {
        let mut rng = Rng::new(7);
        for _ in 0..500 {
            let list = lab_list(kind, &mut rng);
            for frames in 2..=6 {
                for policy in Policy::ALL {
                    let expected = run(policy, frames, &list).misses;
                    assert_eq!(count_faults(policy, frames, &list), expected, "{list:?}");
                }
            }
        }
    }
}

#[test]
fn textbook_anomaly_is_three_to_four_frames() {
    let rise = belady_rise(&[1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]).expect("anomaly");
    assert_eq!((rise.from, rise.faults_from, rise.faults_to), (3, 9, 10));
    assert!(belady_rise(&[1, 1, 1, 1]).is_none());
}

#[test]
fn lists_use_pages_zero_to_seven_and_reuse_repeats_more() {
    let distinct = |kind| {
        let mut rng = Rng::new(3);
        (0..1000)
            .map(|_| {
                let mut list = lab_list(kind, &mut rng).to_vec();
                assert_eq!(list.len(), 32);
                assert!(list.iter().all(|&p| p < 8));
                list.sort_unstable();
                list.dedup();
                list.len()
            })
            .sum::<usize>()
    };
    assert!(distinct(ListKind::Reused) < distinct(ListKind::Equal));
}

#[test]
fn totals_do_not_depend_on_batch_size() {
    for kind in KINDS {
        let mut whole = LabRun::new(kind, 100_000);
        let mut parts = LabRun::new(kind, 100_000);
        let a = whole.step(1000).clone();
        for _ in 0..4 {
            parts.step(250);
        }
        assert_eq!(&a, parts.step(0));
        assert_eq!((a.lists, a.target), (1000, 100_000));
    }
}

// The example handed to the simulator must show the anomaly there too.
#[test]
fn example_is_a_real_anomaly() {
    let mut lab = LabRun::new(ListKind::Equal, 100_000);
    let totals = lab.step(3000);
    let ex = totals
        .example
        .as_ref()
        .expect("equal lists show the anomaly");
    assert!(totals.belady > 0);
    assert_eq!(ex.to, ex.from + 1);
    assert_eq!(run(Policy::Fifo, ex.from, &ex.refs).misses, ex.faults_from);
    assert_eq!(run(Policy::Fifo, ex.to, &ex.refs).misses, ex.faults_to);
    assert!(ex.faults_to > ex.faults_from);
}

// Averages are sums over lists: OPT can never fault more than a real policy.
#[test]
fn optimal_never_loses() {
    let mut lab = LabRun::new(ListKind::Reused, 100_000);
    for row in lab.step(500).faults {
        assert!(row[..4].iter().all(|&f| f >= row[4]), "{row:?}");
        assert!(row[4] >= 500, "every list faults at least once");
    }
}

// The trace is the list a run generates at that position, and its hits add up to the Lab's counts.
#[test]
fn trace_is_the_nth_list_of_the_run() {
    for kind in KINDS {
        let lists: Vec<_> = (0..4).map(|n| list_at(kind, n)).collect();
        for (n, list) in lists.iter().enumerate() {
            for frames in [2, 3, 6] {
                let trace = lab_trace(kind, frames, n as u32);
                assert_eq!(trace.refs, list.to_vec());
                let misses = |row: &[bool]| row.iter().filter(|h| !**h).count() as u32;
                for (i, policy) in Policy::ALL.into_iter().enumerate() {
                    assert_eq!(misses(&trace.hits[i]), count_faults(policy, frames, list));
                }
                assert_eq!(misses(&trace.hits[4]), optimal_faults(frames, list));
                assert!(trace.hits.iter().all(|row| row.len() == list.len()));
            }
        }
    }
}

// The allocation-free counters the Lab runs on must give exactly what the step-by-step engine gives.
#[test]
fn fast_counters_match_the_reference_engine() {
    for kind in KINDS {
        for index in 0..4000 {
            let list = list_at(kind, index);
            let refs: Vec<u8> = list.iter().map(|&p| p as u8).collect();
            for frames in 1..=8 {
                for policy in Policy::ALL {
                    assert_eq!(
                        fast_faults(policy, frames, &refs),
                        count_faults(policy, frames, &list),
                        "{policy:?} {frames} {list:?}"
                    );
                }
                assert_eq!(
                    fast_lru_all(&refs)[frames - 1],
                    count_faults(Policy::Lru, frames, &list),
                    "lru all {frames} {list:?}"
                );
                assert_eq!(
                    fast_optimal(frames, &refs),
                    optimal_faults(frames, &list),
                    "opt {frames} {list:?}"
                );
            }
        }
    }
}

// Slices counted on their own and added in any order are the whole run, example included.
#[test]
fn slices_add_up_to_the_whole_run() {
    for kind in KINDS {
        let whole = lab_range(kind, 0, 3000, 100_000);
        // An empty slice to merge into.
        let mut parts = lab_range(kind, 0, 0, 100_000);
        let cuts = [0, 1, 2, 700, 701, 1900, 3000];
        let mut slices: Vec<_> = cuts
            .windows(2)
            .map(|w| lab_range(kind, w[0], w[1], 100_000))
            .collect();
        slices.reverse();
        slices.swap(1, 3);
        for slice in &slices {
            parts.merge(slice);
        }
        assert_eq!(parts, whole);
        assert_eq!(whole.example_at.is_some(), whole.example.is_some());
    }
}

#[test]
fn a_list_depends_only_on_its_kind_and_position() {
    assert_eq!(list_at(ListKind::Equal, 41), list_at(ListKind::Equal, 41));
    assert_ne!(list_at(ListKind::Equal, 41), list_at(ListKind::Equal, 42));
    assert_ne!(list_at(ListKind::Equal, 5), list_at(ListKind::Reused, 5));
}

#[test]
fn a_run_never_goes_past_its_target_or_the_limit() {
    assert_eq!(lab_range(ListKind::Equal, 0, 50, 10).lists, 10);
    assert_eq!(
        LabRun::new(ListKind::Equal, u32::MAX).step(0).target,
        MAX_LISTS
    );
}

// Average faults per list and frame count, per algorithm (FIFO, LRU, LFU, MFU, OPT), over the first `lists` lists.
fn averages(kind: ListKind, lists: u32) -> [f64; 5] {
    let totals = LabRun::new(kind, lists).step(lists).clone();
    let mut sum = [0f64; 5];
    for row in totals.faults {
        for (s, f) in sum.iter_mut().zip(row) {
            *s += f64::from(f) / f64::from(lists) / 5.0;
        }
    }
    sum
}

#[test]
fn hot_and_loop_lists_have_their_shape() {
    let mut top = 0;
    for index in 0..300 {
        let hot = list_at(ListKind::Hot, index);
        let mut counts = [0u32; 8];
        for p in hot {
            counts[p as usize] += 1;
        }
        counts.sort_unstable_by(|a, b| b.cmp(a));
        top += counts[..3].iter().sum::<u32>();
        let looped = list_at(ListKind::Loop, index);
        assert!(looped.iter().all(|&p| p < 8));
        let len = looped.iter().max().unwrap() + 1;
        // Every step repeats the page or moves to the next one of the loop.
        assert!(
            looped
                .windows(2)
                .all(|w| w[1] == w[0] || w[1] == (w[0] + 1) % len),
            "{looped:?}"
        );
    }
    // Three pages carry most of a hot list: on average more than half of its 32 requests.
    assert!(top > 300 * 16, "{top}");
}

// What each list type is for: the policy that should win it does, by a clear margin; equal lists tell them apart not at all.
#[test]
fn each_list_type_favours_its_policy() {
    // FIFO, LRU, LFU, MFU, OPT.
    let reused = averages(ListKind::Reused, 5000);
    assert!(
        reused[1] < reused[0] && reused[1] < reused[2] && reused[1] < reused[3],
        "{reused:?}"
    );
    let hot = averages(ListKind::Hot, 5000);
    assert!(
        hot[2] < hot[0] * 0.95 && hot[2] < hot[1] * 0.95 && hot[2] < hot[3] * 0.95,
        "{hot:?}"
    );
    let looped = averages(ListKind::Loop, 5000);
    assert!(
        looped[2] < looped[0] * 0.95 && looped[2] < looped[1] * 0.95,
        "{looped:?}"
    );
    let equal = averages(ListKind::Equal, 5000);
    let (lo, hi) = equal[..4]
        .iter()
        .fold((f64::MAX, 0f64), |(lo, hi), &v| (lo.min(v), hi.max(v)));
    assert!(hi < lo * 1.01, "{equal:?}");
    for avg in [reused, hot, looped, equal] {
        assert!(avg[4] < avg[..4].iter().cloned().fold(f64::MAX, f64::min));
    }
}
