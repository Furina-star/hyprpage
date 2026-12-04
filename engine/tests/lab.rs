//! Behaviour tests for the Lab experiment.
use hyprpage_engine::*;

const KINDS: [ListKind; 2] = [ListKind::Reused, ListKind::Equal];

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
        let mut whole = LabRun::new(kind);
        let mut parts = LabRun::new(kind);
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
    let mut lab = LabRun::new(ListKind::Equal);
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
    let mut lab = LabRun::new(ListKind::Reused);
    for row in lab.step(500).faults {
        assert!(row[..4].iter().all(|&f| f >= row[4]), "{row:?}");
        assert!(row[4] >= 500, "every list faults at least once");
    }
}

// The trace is the list a run generates at that position, and its hits add up to the Lab's counts.
#[test]
fn trace_is_the_nth_list_of_the_run() {
    for kind in KINDS {
        let mut rng = Rng::new(match kind {
            ListKind::Reused => 0x0068_7970_7270_6167,
            ListKind::Equal => 0x6571_7561_6C70_6167,
        });
        let lists: Vec<_> = (0..4).map(|_| lab_list(kind, &mut rng)).collect();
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
