# hyprpage

Interactive Operating Systems **page replacement simulator** (FIFO, LRU, LFU, MFU) themed as a
Hyprland Wayland compositor **VRAM workspace cache**. The math runs in a pure **Rust → WebAssembly**
engine; the UI is plain **TypeScript + CSS** (no frameworks) in a Tokyo Night Neo‑TUI look.

## Quick start

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack          # binary lands in ~/.cargo/bin (keep it on PATH)
npm install
npm test                         # cargo test in engine/
npm run wasm                     # builds src/pkg via wasm-pack
npm run dev                      # Vite dev server
npm run build && npm run preview # production bundle in dist/
```

`vite.config.ts` uses `base: './'`, so `dist/` deploys to GitHub Pages as-is.

## Layout

| Path                | Purpose                                                                            |
| ------------------- | ---------------------------------------------------------------------------------- |
| `engine/src/lib.rs` | FIFO/LRU/LFU/MFU, per-step snapshots, compare-all, EAT, Belady scanner, unit tests |
| `src/main.ts`       | State, WASM bridge, events, keyboard shortcuts                                     |
| `src/render.ts`     | DOM rendering, trace tables, Markdown/CSV export                                   |
| `src/presets.ts`    | App catalog (page → app) and workload presets                                      |
| `src/style.css`     | Tokyo Night / Tokyo Day design system                                              |

## Policy rules

| Policy | Evicts          | On hit          | Tie-break                                         |
| ------ | --------------- | --------------- | ------------------------------------------------- |
| FIFO   | oldest arrival  | nothing changes | —                                                 |
| LRU    | oldest last use | last use = now  | —                                                 |
| LFU    | lowest freq     | freq + 1        | FIFO (oldest arrival); counter resets on eviction |
| MFU    | highest freq    | freq + 1        | FIFO (oldest arrival); counter resets on eviction |

Verified totals (`cargo test`), refs `7 0 1 2 0 3 0 4 2 3 0 3`, 3 frames:
FIFO 10M/2H · LRU 9M/3H · LFU 8M/4H · MFU 10M/2H.
Belady string `1 2 3 4 1 2 5 1 2 3 4 5`: FIFO 9 faults at 3 frames, 10 at 4 → anomaly `3 → 4`.

## Formulas

- Demand paging EAT: `(1 - p) * ma + p * t_pf` (`p` = miss ratio, `ma` ns, `t_pf` ms → ns).
- TLB EAT: `alpha * (t_tlb + t_mem) + (1 - alpha) * (t_tlb + 2 * t_mem)`.
- Thrashing flag: miss ratio ≥ 0.75 with at least `frames + 2` references.

## Default policy

Priority: `?default=fifo|lru|lfu|mfu` URL param → pinned choice (`☆ pin` button, `localStorage`)
→ `DEFAULT_POLICY` constant in `engine/src/lib.rs`. All four policies stay selectable.

## Keys

`1-4` policy · `Space` play/pause · `←/→` or `h/l` step · `r` reset · `t` theme.

## Troubleshooting

- `wasm-pack: command not found` → add `~/.cargo/bin` to `PATH`.
- `Failed to resolve ./pkg/hyprpage_engine.js` → run `npm run wasm` first (`src/pkg/` is gitignored).
- First `npm run wasm` downloads the matching `wasm-bindgen` CLI and `wasm-opt`; later builds are offline.
