# hyprpage

An Operating Systems **page replacement simulator** (FIFO, LRU, LFU, MFU) themed as a Hyprland
compositor **VRAM workspace cache**. The math runs in a pure **Rust → WebAssembly** engine; the UI
is plain **TypeScript + CSS** with no framework, in a Tokyo Night look.

![Simulate view](docs/images/simulate.png)

## Features

- Step through a reference string, with a plain-English or technical explanation of each decision.
- Next-up hint, plus a mark on the frame that is first in line to be evicted.
- **Predict mode:** guess hit or miss, and the evicted frame, before each step is shown.
- Compare all four policies on the same input, against the theoretical optimum (OPT).
- Effective access time (demand paging and TLB), thrashing diagnosis, Belady's anomaly scanner.
- Matrix, exam-style table and audit log, with Markdown copy and CSV export.
- Four workload presets, your own reference strings, 2 to 6 frames, dark and light themes.
- A three-step guide on first visit.

## Quick start

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --locked   # lands in ~/.cargo/bin
npm install
npm run wasm                       # builds src/pkg from engine/
npm run dev                        # Vite dev server with live reload
```

For a production bundle in `dist/`, served locally:

```bash
npm run build && npm run preview
```

`vite.config.ts` uses `base: './'`, so `dist/` deploys to GitHub Pages as it is.

## Using the three views

The top rows are shared: view tabs, Predict, `?` guide, labels, theme, then policy, workload,
frames and "edit refs".

**Simulate** shows one step at a time. Press **Next** and read the sentence above the frames: it
says what happened and why. The timeline, playback, the app dock and the running counts are here.
Numbers in this view only count the steps taken so far.

**Analyze** holds the final results, after all requests: totals, the policy scoreboard with the OPT
baseline, access times, thrashing and the Belady scanner.

![Analyze view](docs/images/analyze.png)

**Table** shows the whole run as a matrix, an exam table or an audit log. The current step stays
highlighted, and clicking a column or line jumps to it.

![Table view](docs/images/table.png)

### Predict mode

Turn on **Predict** and answer **Hit** or **Miss** for each request. When the frames are full, a
miss also asks which frame leaves. A miss counts as right only if that frame is right too. Play, the
app dock and every hint that would give the answer away are hidden. The score restarts on Reset and
when the policy, frames or references change. Analyze and Table stay open.

## Keys

| Key                | Action                                                     |
| ------------------ | ---------------------------------------------------------- |
| `1` to `4`         | FIFO, LRU, LFU, MFU                                        |
| `Space`            | play / pause (not in Predict), or press the focused button |
| `←` `→` or `h` `l` | previous / next step                                       |
| `r`                | reset                                                      |
| `t`                | dark / light theme                                         |
| `Esc`              | close the guide or leave a field                           |

## Policy rules

| Policy | Evicts          | On hit          | Tie-break                                         |
| ------ | --------------- | --------------- | ------------------------------------------------- |
| FIFO   | oldest arrival  | nothing changes | none needed                                       |
| LRU    | oldest last use | last use = now  | none needed                                       |
| LFU    | lowest freq     | freq + 1        | FIFO (oldest arrival); counter resets on eviction |
| MFU    | highest freq    | freq + 1        | FIFO (oldest arrival); counter resets on eviction |

**OPT** (Belady's optimal) evicts the page whose next use is farthest away; among pages never used
again, the oldest loaded leaves. It needs the future, so it is shown only as a baseline.

Checked by `npm test`, for `7 0 1 2 0 3 0 4 2 3 0 3` in 3 frames:

| FIFO   | LRU   | LFU   | MFU    | OPT   |
| ------ | ----- | ----- | ------ | ----- |
| 10M/2H | 9M/3H | 8M/4H | 10M/2H | 7M/5H |

For `1 2 3 4 1 2 5 1 2 3 4 5`, FIFO has 9 faults with 3 frames and 10 with 4 (Belady's anomaly).

## Formulas

- Demand paging EAT: `(1 - p) * ma + p * t_pf` (`p` = miss ratio, `ma` in ns, `t_pf` in ms).
- TLB EAT: `alpha * (t_tlb + t_mem) + (1 - alpha) * (t_tlb + 2 * t_mem)`.
- Thrashing: miss ratio of 75% or more, with at least `frames + 2` references.

## Default policy

The first of these wins: the `?default=fifo|lru|lfu|mfu` URL parameter, the pinned choice (`☆ pin`,
kept in `localStorage`), then `DEFAULT_POLICY` in `engine/src/policy.rs`.

## Project structure

| Path                 | Purpose                                                       |
| -------------------- | ------------------------------------------------------------- |
| `engine/src/`        | Rust engine: policies, simulation, OPT, Belady scanner, EAT   |
| `engine/tests/`      | Engine behaviour tests                                        |
| `src/core/`          | State, actions, presets, Predict rules, export, storage       |
| `src/views/`         | DOM rendering: shared chrome, the three views, the guide      |
| `src/styles/`        | Colour tokens, base layout and one file per view              |
| `src/main.ts`        | Startup, click and keyboard handling                          |
| `tests/unit/`        | Node tests for the DOM-free TypeScript                        |
| `tests/e2e/app.mjs`  | Browser checks through the Chrome DevTools Protocol           |
| `docs/`              | [Architecture](docs/ARCHITECTURE.md), design spec and plan    |

## Testing

```bash
npm test                    # engine tests and unit tests
npm run build               # type check and bundle
npm run preview -- --port 4173 --strictPort   # keep running in one terminal
npm run e2e                 # in another; needs `brave` on PATH, screenshots go to /tmp
```

## Troubleshooting

See [TROUBLESHOOT.md](TROUBLESHOOT.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).
