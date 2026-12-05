//! Allocation-free fault counters for the Lab's short lists (pages 0 to 7); tests check them against the step-by-step engine.

use crate::policy::Policy;

// Longest list the counters take, and the "never used again" mark of the optimal policy.
pub const MAX_LIST: usize = 64;
const NEVER: u8 = u8::MAX;

// Misses of one policy. Resident pages live in a bit mask and their times in tables indexed by page, so a hit is one
// bit test and a miss walks only the few resident pages.
pub fn fast_faults(policy: Policy, frame_count: usize, refs: &[u8]) -> u32 {
    match policy {
        Policy::Fifo => fifo(frame_count, refs),
        Policy::Lru => kernel::<1>(frame_count, refs),
        Policy::Lfu => kernel::<2>(frame_count, refs),
        Policy::Mfu => kernel::<3>(frame_count, refs),
    }
}

// FIFO needs no search: pages leave in the order they came, a ring of the resident pages with the oldest at `head`.
fn fifo(frame_count: usize, refs: &[u8]) -> u32 {
    let cap = frame_count.clamp(1, 8);
    let (mut mask, mut head, mut size, mut faults) = (0u8, 0usize, 0usize, 0u32);
    let mut ring = [0u8; 8];
    for &p in refs {
        if mask >> p & 1 == 1 {
            continue;
        }
        faults += 1;
        if size == cap {
            mask &= !(1 << ring[head]);
        } else {
            size += 1;
        }
        ring[head] = p;
        mask |= 1 << p;
        head = if head + 1 == cap { 0 } else { head + 1 };
    }
    faults
}

// LRU for every frame count from 1 to 8 in one pass (entry `n - 1` is the misses with `n` frames): a request misses
// with n frames exactly when its page sits deeper than n in the stack of recently used pages.
pub fn fast_lru_all(refs: &[u8]) -> [u32; 8] {
    let (mut stack, mut len) = ([0u8; 8], 0usize);
    let mut hits_at = [0u32; 8];
    for &p in refs {
        let mut depth = 0;
        while depth < len && stack[depth] != p {
            depth += 1;
        }
        if depth < len {
            hits_at[depth] += 1;
        } else {
            len += 1;
        }
        stack.copy_within(0..depth, 1);
        stack[0] = p;
    }
    let mut out = [0u32; 8];
    let mut hits = 0;
    for (n, miss) in out.iter_mut().enumerate() {
        hits += hits_at[n];
        *miss = refs.len() as u32 - hits;
    }
    out
}

// One policy as a const parameter, so each gets its own tight loop. The smallest key leaves first; the arrival time
// is in the low byte, so frequency ties go to the oldest page like in `Policy::priority`.
fn kernel<const P: u8>(frame_count: usize, refs: &[u8]) -> u32 {
    debug_assert!(refs.len() < usize::from(NEVER) && refs.iter().all(|&p| p < 8));
    let cap = frame_count.max(1);
    let (mut mask, mut size, mut faults) = (0u8, 0usize, 0u32);
    let (mut loaded, mut last, mut freq) = ([0u8; 8], [0u8; 8], [0u8; 8]);
    for (i, &p) in refs.iter().enumerate() {
        let (t, page) = (i as u8 + 1, usize::from(p));
        if mask >> p & 1 == 1 {
            last[page] = t;
            freq[page] += 1;
            continue;
        }
        faults += 1;
        if size == cap {
            let (mut rest, mut out, mut best) = (mask, 0usize, u16::MAX);
            while rest != 0 {
                let q = rest.trailing_zeros() as usize;
                rest &= rest - 1;
                let key = match P {
                    0 => u16::from(loaded[q]),
                    1 => u16::from(last[q]),
                    2 => u16::from(freq[q]) << 8 | u16::from(loaded[q]),
                    _ => u16::from(NEVER - freq[q]) << 8 | u16::from(loaded[q]),
                };
                if key < best {
                    (best, out) = (key, q);
                }
            }
            mask &= !(1 << out);
        } else {
            size += 1;
        }
        mask |= 1 << p;
        (loaded[page], last[page], freq[page]) = (t, t, 1);
    }
    faults
}

// Misses of Belady's optimal policy: the page used farthest ahead leaves, and among pages never used again the
// oldest. Each request knows where its page is requested next, so no scan of the future is needed.
pub fn fast_optimal(frame_count: usize, refs: &[u8]) -> u32 {
    debug_assert!(refs.len() < usize::from(NEVER) && refs.iter().all(|&p| p < 8));
    let cap = frame_count.max(1);
    let mut next = [NEVER; MAX_LIST];
    let mut at = [NEVER; 8];
    for (i, &p) in refs.iter().enumerate().rev() {
        next[i] = at[usize::from(p)];
        at[usize::from(p)] = i as u8;
    }
    let (mut mask, mut size, mut faults) = (0u8, 0usize, 0u32);
    let (mut loaded, mut ahead) = ([0u8; 8], [0u8; 8]);
    for (i, &p) in refs.iter().enumerate() {
        let page = usize::from(p);
        ahead[page] = next[i];
        if mask >> p & 1 == 1 {
            continue;
        }
        faults += 1;
        if size == cap {
            let (mut rest, mut out, mut best) = (mask, 0usize, 0u16);
            while rest != 0 {
                let q = rest.trailing_zeros() as usize;
                rest &= rest - 1;
                let key = u16::from(ahead[q]) << 8 | u16::from(NEVER - loaded[q]);
                if key >= best {
                    (best, out) = (key, q);
                }
            }
            mask &= !(1 << out);
        } else {
            size += 1;
        }
        mask |= 1 << p;
        loaded[page] = i as u8 + 1;
    }
    faults
}
