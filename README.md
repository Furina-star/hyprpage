<div align="center">

# hyprpage

**Watch, predict and compare page replacement, in a terminal window on a Hyprland desktop.**

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-7aa2f7)](LICENSE)
![Version 0.3.0](https://img.shields.io/badge/version-0.3.0-9ece6a)
![Rust](https://img.shields.io/badge/Rust-engine-f7768e?logo=rust&logoColor=white)
![WebAssembly](https://img.shields.io/badge/WebAssembly-wasm--pack-654ff0?logo=webassembly&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-no%20framework-3178c6?logo=typescript&logoColor=white)

[**Open the live app**](https://furina-star.github.io/hyprpage/) · [github.com/Furina-star/hyprpage](https://github.com/Furina-star/hyprpage)

![Simulate view](docs/images/simulate.png)

</div>

An Operating Systems **page replacement simulator** (FIFO, LRU, LFU, MFU) themed as a Hyprland
compositor **VRAM workspace cache**: each page is an app window, each frame a slot in video memory.
The math runs in a pure **Rust → WebAssembly** engine; the UI is plain **TypeScript + CSS**.

## Screenshots

| Analyze                                    | Table                                  |
| ------------------------------------------ | -------------------------------------- |
| ![Analyze view](docs/images/analyze.png)   | ![Table view](docs/images/table.png)   |

| Settings                                      | Light theme                                |
| --------------------------------------------- | ------------------------------------------ |
| ![Settings dialog](docs/images/settings.png)  | ![Light theme](docs/images/light.png)      |

## Features

- Step through a reference string, with a plain-English or technical explanation of each decision.
- Next-up hint, plus a mark on the frame that is first in line to be evicted.
- **Predict mode:** guess hit or miss, and the evicted frame, before each step is shown.
- Compare all four policies on the same input, against the theoretical optimum (OPT).
- Effective access time (demand paging and TLB), thrashing diagnosis, Belady's anomaly scanner.
- Matrix, exam-style table and audit log, with Markdown copy and CSV export.
- Four workload presets, your own reference strings or a random list, 2 to 6 frames.
- Choose which of sixteen apps stands for each page, or shuffle them.
- A kitty-style window with a Fastfetch pane, four wallpapers and a dark and a light theme.
- Five colour palettes, with the primary, secondary, hit and miss colours adjustable.
- A settings dialog with pages about the app and its author, and a three-step guide on first visit.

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

`vite.config.ts` uses `base: './'`, so `dist/` works from any path on a static file server.

## Usage

The top rows are shared by every view: Predict and the `?` guide, then policy, workload, frames
and "edit refs". The window's bottom bar switches between the three views and opens
`⚙ settings`. At 1100 px and wider, a Fastfetch pane beside the app shows the policy, frames and
the steps, hits and faults taken so far.

**Simulate** shows one step at a time. Press **Next** and read the sentence above the frames: it
says what happened and why. The timeline, playback, the app dock and the running counts are here.
Numbers in this view only count the steps taken so far.

Pages 0 to 7 stand for apps. "edit apps" on the dock picks one of sixteen for each page; choosing
an app another page uses swaps the two. "shuffle apps" deals eight new ones, and "reset apps"
restores the first eight. "random list", under the timeline, replaces the references with 12 random
requests from those pages.

**Analyze** holds the final results, after all requests: totals, the policy scoreboard with the OPT
baseline, access times, thrashing and the Belady scanner.

**Table** shows the whole run as a matrix, an exam table or an audit log. The current step stays
highlighted, and clicking a column or line jumps to it.

### Predict mode

Turn on **Predict** and answer **Hit** or **Miss** for each request. When the frames are full, a
miss also asks which frame leaves. A miss counts as right only if that frame is right too. Play, the
app dock and every hint that would give the answer away are hidden. The score restarts on Reset and
when the policy, frames or references change. Analyze and Table stay open.

## Settings

Open `⚙ settings` in the bottom bar; close it with its button or `Esc`. Opening it pauses playback.
Every choice applies at once and is remembered in `localStorage`. The app chosen for each page is
remembered there too.

| Setting           | Choices                                                                         |
| ----------------- | ------------------------------------------------------------------------------- |
| Theme             | Dark, Light (follows the system until you choose)                               |
| Colours           | Tokyo Night (default), Catppuccin, Gruvbox, Nord, Rosé Pine; see below          |
| Labels            | Apps+ID, Raw ID                                                                 |
| Wallpaper         | Flat ridges (default), Page frames, The Great Wave off Kanagawa, Night Rain at Karasaki |
| Distro            | Arch (default), Debian, Ubuntu, Fedora, Mint, NixOS, Random, Match my system    |
| Explanation style | Plain English, Technical                                                        |
| Playback speed    | 0.5×, 1×, 2×, 4×                                                                |
| Default policy    | FIFO, LRU, LFU, MFU                                                             |
| Guide             | Show again                                                                      |
| Saved preferences | Reset (forgets every `hyprpage.*` key)                                          |

**Colours** apply to the window, the text, the controls, the dark theme's halo and the two drawn
wallpapers; the photographs and the light theme's black halo stay as they are. Under the palettes,
primary, secondary, hit and miss each take one of eight accents. That fine-tuning is kept for each
palette, in both themes. "reset colours" returns to Tokyo Night and forgets it.

**Distro** changes the Fastfetch logo. Random picks one of the six distros once per page load.
Match my system can show Windows, macOS, Android, Ubuntu or Fedora when the browser says so, and
Tux otherwise: most Linux browsers report only "Linux".

## Keys

| Key                | Action                                                     |
| ------------------ | ---------------------------------------------------------- |
| `1` to `4`         | FIFO, LRU, LFU, MFU                                        |
| `Space`            | play / pause (not in Predict), or press the focused button |
| `←` `→` or `h` `l` | previous / next step                                       |
| `r`                | reset                                                      |
| `t`                | dark / light theme                                         |
| `c`                | next colour palette                                        |
| `s`                | open settings                                              |
| `Esc`              | close settings or the guide, or leave a field              |

The other shortcuts do nothing while settings is open.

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

The first of these wins: the `?default=fifo|lru|lfu|mfu` URL parameter, the saved choice (`☆ pin`
or the Default policy setting, kept in `localStorage`), then `DEFAULT_POLICY` in
`engine/src/policy.rs`.

## Privacy

Everything runs in your browser and nothing is sent anywhere: the font and images ship with the
app, and the page makes no request to another host. Preferences stay on this device. The system
name is read only when you choose Match my system, and is never stored.

## Project structure

| Path                 | Purpose                                                       |
| -------------------- | ------------------------------------------------------------- |
| `engine/src/`        | Rust engine: policies, simulation, OPT, Belady scanner, EAT   |
| `engine/tests/`      | Engine behaviour tests                                        |
| `src/core/`          | State, actions, presets, apps, preferences, Predict, export    |
| `src/views/`         | DOM rendering: the views, Fastfetch pane, settings and guide  |
| `src/styles/`        | Colour tokens, base layout, window shell and one file per view |
| `src/assets/`        | The two photographic wallpapers                               |
| `src/main.ts`        | Startup, click and keyboard handling                          |
| `tests/unit/`        | Node tests for the DOM-free TypeScript                        |
| `tests/e2e/app.mjs`  | Browser checks through the Chrome DevTools Protocol           |
| `docs/`              | [Architecture](docs/ARCHITECTURE.md) and screenshots          |

## Testing

```bash
npm test                    # engine tests and unit tests
npm run build               # type check and bundle
npm run preview -- --port 4173 --strictPort   # keep running in one terminal
npm run e2e                 # in another; needs `brave` on PATH, screenshots go to /tmp
```

## Troubleshooting

See [TROUBLESHOOT.md](TROUBLESHOOT.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Credits

- Hokusai, [*The Great Wave off Kanagawa*](https://commons.wikimedia.org/wiki/File:Katsushika_Hokusai_-_Thirty-Six_Views_of_Mount_Fuji-_The_Great_Wave_Off_the_Coast_of_Kanagawa_-_Google_Art_Project.jpg) (public domain), via Wikimedia Commons.
- Hiroshige, [*Night Rain at Karasaki*](https://commons.wikimedia.org/wiki/File:%E8%BF%91%E6%B1%9F%E5%85%AB%E6%99%AF%E4%B9%8B%E5%86%85_%E5%94%90%E5%B4%8E%E5%A4%9C%E9%9B%A8-Night_Rain_at_Karasaki,_from_the_series_Eight_Views_of_%C5%8C-mi_MET_DP122118.jpg) (CC0, The Met), via Wikimedia Commons.
- ASCII logos from [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT).
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (OFL).
- Colour palettes from [Tokyo Night](https://github.com/folke/tokyonight.nvim), [Catppuccin](https://github.com/catppuccin/catppuccin), [Gruvbox](https://github.com/morhetz/gruvbox), [Nord](https://github.com/nordtheme/nord) and [Rosé Pine](https://github.com/rose-pine/rose-pine-theme), some shades adjusted to stay readable.

Full notices are in [THIRD-PARTY.md](THIRD-PARTY.md). Distribution names and logos are trademarks of their owners. hyprpage is not affiliated with them.

## Licence

[MIT](LICENSE), Copyright (c) 2026 Michael Bello.
