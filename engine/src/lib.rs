//! hyprpage engine: deterministic FIFO/LRU/LFU/MFU page replacement, exposed to
//! JavaScript through wasm-bindgen.

mod analysis;
mod lab;
mod policy;
mod sim;

pub use analysis::*;
pub use lab::*;
pub use policy::{Policy, DEFAULT_POLICY};
pub use sim::*;

use serde::Serialize;
use wasm_bindgen::prelude::*;

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
extern "C" {
    // Browser high-resolution clock in ms.
    #[wasm_bindgen(js_namespace = performance, js_name = now)]
    fn perf_now() -> f64;
}

// Native builds have no browser clock.
#[cfg(not(target_arch = "wasm32"))]
fn perf_now() -> f64 {
    0.0
}

// Serialize to plain JS objects (None -> null).
fn to_js<T: Serialize>(v: &T) -> Result<JsValue, JsValue> {
    v.serialize(&serde_wasm_bindgen::Serializer::json_compatible())
        .map_err(|e| JsValue::from_str(&e.to_string()))
}

// Built-in default policy for the UI.
#[wasm_bindgen]
pub fn default_policy() -> String {
    DEFAULT_POLICY.name().to_string()
}

// One policy run as a JS object.
#[wasm_bindgen]
pub fn simulate(policy: &str, frames: usize, refs: &[u32]) -> Result<JsValue, JsValue> {
    let p = Policy::parse(policy).ok_or_else(|| JsValue::from_str("unknown policy"))?;
    to_js(&run(p, frames, refs))
}

// All four runs, OPT misses and solve time.
#[wasm_bindgen]
pub fn compare_all(frames: usize, refs: &[u32]) -> Result<JsValue, JsValue> {
    let t0 = perf_now();
    let results = run_all(frames, refs);
    let solve_ms = perf_now() - t0;
    let optimal_misses = optimal_faults(frames, refs);
    to_js(&CompareAll {
        results,
        optimal_misses,
        solve_ms,
    })
}

// Counts for all four policies plus OPT, with no step snapshots.
#[wasm_bindgen]
pub fn solve_counts(frames: usize, refs: &[u32]) -> Result<JsValue, JsValue> {
    to_js(&count_all(frames, refs))
}

// Demand paging effective access time.
#[wasm_bindgen]
pub fn eat_demand(miss_ratio: f64, ma_ns: f64, t_pf_ms: f64) -> f64 {
    demand_eat(miss_ratio, ma_ns, t_pf_ms)
}

// TLB effective access time.
#[wasm_bindgen]
pub fn eat_tlb(alpha: f64, t_tlb: f64, t_mem: f64) -> f64 {
    tlb_eat(alpha, t_tlb, t_mem)
}

// FIFO faults across frame counts, to find Belady's anomaly.
#[wasm_bindgen]
pub fn belady_scan(refs: &[u32]) -> Result<JsValue, JsValue> {
    to_js(&belady(refs))
}

// One list of the Lab experiment, played by every algorithm: its requests and each one's hits.
#[wasm_bindgen]
pub fn lab_example(kind: &str, frames: usize, index: u32) -> Result<JsValue, JsValue> {
    let kind = match kind {
        "reused" => ListKind::Reused,
        "equal" => ListKind::Equal,
        _ => return Err(JsValue::from_str("unknown list type")),
    };
    to_js(&lab_trace(kind, frames, index))
}

// The Lab experiment for one list type ("reused" or "equal"), driven from a Web Worker.
#[wasm_bindgen]
pub struct Lab(LabRun);

#[wasm_bindgen]
impl Lab {
    #[wasm_bindgen(constructor)]
    pub fn new(kind: &str) -> Result<Lab, JsValue> {
        let kind = match kind {
            "reused" => ListKind::Reused,
            "equal" => ListKind::Equal,
            _ => return Err(JsValue::from_str("unknown list type")),
        };
        Ok(Lab(LabRun::new(kind)))
    }

    // Run the next batch and return the totals so far.
    pub fn step(&mut self, lists: u32) -> Result<JsValue, JsValue> {
        to_js(self.0.step(lists))
    }
}
