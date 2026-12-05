<div align="center">

# hyprpage

**Watch, predict and compare page replacement, in a terminal window on a Hyprland desktop.**

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-7aa2f7)](LICENSE)
![Version 0.6.0](https://img.shields.io/badge/version-0.6.0-9ece6a)
![Rust](https://img.shields.io/badge/Rust-engine-f7768e?logo=rust&logoColor=white)
![WebAssembly](https://img.shields.io/badge/WebAssembly-wasm--pack-654ff0?logo=webassembly&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-no%20framework-3178c6?logo=typescript&logoColor=white)

[**Open the live app**](https://furina-star.github.io/hyprpage/)

![Simulate: a miss with a full memory, explained in plain English](docs/images/simulate.png)

</div>

An Operating Systems **page replacement simulator** (FIFO, LRU, LFU, MFU) themed as a Hyprland
compositor **VRAM workspace cache**: each page is an app window, each frame a slot in video memory.
The math runs in a pure **Rust → WebAssembly** engine; the UI is plain **TypeScript + CSS**.

## Features

- Step through a reference string, with a plain-English or technical explanation of each decision.
- Next-up hint, plus a mark on the frame that is first in line to be evicted.
- **Predict mode:** guess hit or miss, and the evicted frame, before each step is shown.
- FIFO is the main algorithm; LRU, LFU and MFU are compared against it in Analyze and the Lab, and an
  optional switcher in Settings gives them tabs.
- Compare all four policies on the same input, against the theoretical optimum (OPT).
- Effective access time (demand paging and TLB), thrashing diagnosis, Belady's anomaly scanner.
- Matrix, exam-style table and audit log, with Markdown copy and CSV export.
- **Lab:** one real list played by all five algorithms side by side, then the policies averaged over
  200,000 generated reference strings, a live chart of the averages settling, and how often Belady's
  anomaly turns up.
- Four workload presets, your own reference strings or a random list, 2 to 10 frames (the Lab counts up to 6).
- Save your own workloads by name, with their frames and apps.
- Choose which of sixteen apps stands for each page, add or remove pages, or shuffle the apps.
- A kitty-style window with a Fastfetch pane, eleven wallpapers and a dark and a light theme.
- Eleven colour palettes, with the primary, secondary, hit and miss colours adjustable.
- An opening animation that types your own title, and short motion that respects reduce motion.
- Works on phones, upright or sideways: the same layout packed tighter, with larger controls on
  touch screens.
- A settings dialog with a side menu, pages about the app and the team.
- A first-visit question with three doors ("I'm new to this", "I know page replacement, show me the
  app", "Just open it") that only preset settings, then a short tour whose tips point at the real
  controls. Simulate has a purpose box until the first Next, a colour legend in a drawer and dotted
  terms that show a one-line meaning on hover, focus or tap.
- A calm layout: one bar for the setup, one status line, and rarely used parts (the app dock, the
  comparison, the legend, the access-time inputs, the Lab's explanation) folded into closed drawers.
- One vocabulary on every tab: request (reference string), miss (page fault), memory slot (frame),
  kicked out (victim) and hit. Plain English uses the first word, Technical the second.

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

The top bar holds the title, the workload, the memory slots and "edit" on the left and Predict and the
`?` guide on the right. With the algorithm switcher on, the policy tabs sit on a row below it. Only
Simulate shows the workload, slots, "edit" and Predict; Analyze, Table and Lab show the same run as one
read-only line such as "FIFO · 3 slots · Custom", and `?` takes you back to Simulate for the tour. Typed
page numbers can go up to 99. Pages up to 15 that a workload uses get an app; a note under the top bar
names the new ones and any page without one, which runs as a plain page. The window's bottom bar
switches between the four views and opens `⚙ settings`. At 1100 px and wider, a Fastfetch pane beside
the app shows the distro art, the policy, the frames and the step; the hits and misses are in
Simulate's status line.

**First visit.** A question asks how much you know and only presets settings: *I'm new to this*
turns on plain-English explanations and term hints, *I know page replacement* keeps the technical
text, and *Just open it* changes nothing. A short tour then points at the real controls. Settings →
System → Guide shows it again.

![First visit: three doors](docs/images/doors.png)

**Simulate** shows one step at a time. Press **Next** and read the sentence above the frames: it
says what happened and why. The timeline, the cards, one status line, playback and three drawers are
here. Each card shows its slot, a short status, the page number and the app; the loaded-at, last-used
and use-count line shows in Technical mode, and in a tooltip otherwise. The status line reads
`queue [1 2 3] · swap disk: empty · so far: 1 hits · 3 misses · miss ratio 75%`, and the line under it
says how a page moved between the swap disk and a slot on a miss. Either side of the slots, an IN
tray holds the next request and an OUT tray the pages sent to the swap disk. The drawers, closed at first, hold
the app dock, the comparison with the other algorithms so far and the legend. The purpose box shows
until the first Next. Numbers in this view only count the steps taken so far.

Motion stays quiet, like a terminal redraw. As you step, the sentence fades in, and a slot that just
loaded or hit starts a little brighter and settles. On a miss the kicked-out page moves from its slot to the
OUT tray and the new page moves from IN into the slot, in straight lines; a page that was swapped out
earlier flies back from OUT instead. Nothing else slides, and it
all stops when your system asks for reduced motion.

Each page on the dock (the "open an app" drawer) stands for an app. "edit" opens one panel for the references and the apps:

- Type a list and press **Apply** or Enter. The panel closes and the run restarts; an unchanged
  list only closes the panel, and a list with an error keeps it open.
- "random list" replaces the references with 12 random requests from the current pages.
- Each page has a drop-down with sixteen apps; choosing an app another page uses swaps the two.
- "+ page" and "− page" add or drop the last page, from 2 to 16 pages.
- "shuffle apps" deals new apps to the same pages, and "reset apps" restores the first eight.
- A name and **save** (or Enter in the name field) keep the references, frames and apps as a
  workload in the menu, under "my workloads". The same name overwrites; there is room for 20.
- **delete** removes the named workload on a second press. What is on screen stays.

The menu shows "Custom" once the screen no longer matches the chosen workload; the name field keeps
the name, so **save** updates it. App changes made on a saved workload stay with it and do not
replace your own app choice, which presets use.

![The edit panel: references, apps and saved workloads](docs/images/edit.png)

**Analyze** holds the final results, after all requests: totals, the policy scoreboard with the OPT
baseline, thrashing, the Belady scanner and, in a drawer that shows its value, the access times. The
two cards in the last row, the access times and the scanner, always end on the same edge, whichever
is open.

![Analyze: totals, scoreboard against OPT, thrashing and access time](docs/images/analyze.png)

**Table** shows the whole run as a matrix, an exam table or an audit log. The current step stays
highlighted, and clicking a column or line jumps to it. The small **i** beside the style switch
explains the rows in a tooltip.

![Table: the horizontal matrix, with later steps dimmed](docs/images/table.png)

**Lab** shows how the policies do on average, not on one list. The page opens on its controls; the
"How it works" drawer above them explains a page fault and plays one real list of 32 requests through
all five algorithms at once (**Next list** shows another). Pick a **size** (10k, 100k, 1M, 10M or 100M
lists of each type; 100k by default) and press **Run**. Rust counts faults for FIFO, LRU, LFU, MFU and
OPT on that many lists of 32 requests each (pages 0 to 7), with 2 to 6 frames, split over one
background worker per spare core, so the page stays smooth. A note under the controls guesses the time
on your computer; on a 12-thread machine 100k takes about a second and 100M (320 billion page
requests) a few minutes. **Stop** keeps what was counted. While it runs, a chart shows each
algorithm's average settling as the lists pile up, and beside it six tiles (best so far, your main
algorithm, its gap to OPT, whether the order has settled, speed in lists and page requests per second,
workers) and a few plain sentences say what the numbers mean. After a run, a line gives the main
algorithm's average faults per list at the current frame count, and the table, bars and lines list the
main algorithm first. The Lab generates its own lists and ignores your references and apps.

- **reused pages:** three pages are current at a time and 80% of requests ask for one of them, like
  a program working in one area. Here the policies separate.
- **equally likely:** every request picks any of the eight pages. Here the four policies tie.
- **hot pages + one-off scans:** three pages get 60% of the requests and the rest walk through the
  other pages one after another, like a scan of a big file. LFU counts uses, so it keeps the busy
  pages and wins at most slot counts.
- **looping scan:** pages 0, 1, 2 ... in order and round again, in a loop of 7 or 8 pages (longer than
  memory), with a page asked twice now and then. FIFO and LRU throw out the page needed next, so they
  fault almost every time; LFU wins at 2 to 5 slots and MFU at 6.

A board below the race shows, per list type, the average faults of each policy at the current slot
count, the winner, and a sentence on the pattern ("No policy wins everywhere ... FIFO never wins on
faults here"). Click a list type there to see its race, tiles and table. All four types run together
in one Run, so a run takes about twice as long as with two. The numbers above are what this fixed seed
gives; they say which policy suits which kind of workload, not how real programs behave.

"show" switches between a table (the best policy filled, and any within 0.2% of it), bars for the
frame count set in the top rows, and lines against the frame count. The seed is fixed, so every
visit gives the same numbers, on any number of cores (every list is seeded by its own position). Below, the Lab reports the share of lists where FIFO gets more faults
with one more frame, and "load into simulator" opens the clearest one in Analyze.

![Lab: 100,000 lists per type, averaged, with the race, tiles, plain-words read-out and Belady's anomaly count](docs/images/lab.png)

### Predict mode

Turn on **Predict** and answer **Hit** or **Miss** for each request. When the frames are full, a
miss also asks which frame leaves. A miss counts as right only if that frame is right too. Play, the
app dock and every hint that would give the answer away are hidden. The score restarts on Reset and
when the policy, frames or references change. Analyze and Table stay open.

![Predict mode: guess before each step is shown](docs/images/predict.png)

### On a phone

The same four views pack into one column, with larger controls on touch screens. The tab bar sits
at the bottom of the window.

| Simulate | Analyze | Table | Lab |
| -------- | ------- | ----- | --- |
| ![Simulate on a phone](docs/images/phone.png) | ![Analyze on a phone](docs/images/phone-analyze.png) | ![Table on a phone](docs/images/phone-table.png) | ![Lab on a phone](docs/images/phone-lab.png) |

## Settings

Open `⚙ settings` in the bottom bar; close it with its button or `Esc`. Opening it pauses playback.
A side menu (a row on narrow screens) holds Appearance, Simulation, System, About the app and About
Us. Every choice applies at once and is remembered in `localStorage`. The app chosen for each page
is remembered there too. Saved workloads
are kept there as well, and resetting preferences keeps them.

![Settings: the colour palette picker and wallpapers](docs/images/settings.png)

| Page       | Setting           | Choices                                                                      |
| ---------- | ----------------- | ---------------------------------------------------------------------------- |
| Appearance | Theme             | Dark, Light (follows the system until you choose)                            |
| Appearance | Colours           | Tokyo Night (default), Catppuccin, Gruvbox, Nord, Rosé Pine, Dracula, Everforest, Kanagawa, Solarized, One, Flexoki |
| Appearance | Wallpaper         | Drawn: Flat ridges (default), Page frames, Tiled windows, Night sky, Contours. Pictures: The Great Wave off Kanagawa, Night Rain at Karasaki, Red Fuji, Evening Snow at Kanbara, Wheat Field with Cypresses, Heart of the Andes |
| Appearance | Opening text      | Up to 40 characters; blank means `hyprpage`. "Replay" plays the opening      |
| Simulation | Labels            | Apps+ID, Raw ID                                                              |
| Simulation | Explanation style | Plain English, Technical                                                     |
| Simulation | Help level        | New to this, Know the algorithm, Just open it (presets style and hints)     |
| Simulation | Term hints        | On (default for New to this), Off: no purpose box or dotted terms; the app map shows only at Know the algorithm |
| Simulation | Playback speed    | 0.5×, 1×, 2×, 4× (1× is one step every 1.2 s)                                                                   |
| Simulation | Main algorithm    | FIFO (default), LRU, LFU, MFU                                                |
| Simulation | Algorithm switcher | Off (default), On: policy tabs, pin and keys 1 to 4                          |
| System     | Distro            | Arch (default), Debian, Ubuntu, Fedora, Mint, NixOS, Random, Match my system |
| System     | Guide             | Show again (the doors come back only after Reset)                            |
| System     | Saved preferences | Reset (forgets every `hyprpage.*` key)                                       |

**Colours** apply to the window, the text, the controls, the dark theme's halo and the drawn
wallpapers; the pictures and the light theme's black halo stay as they are. Under the palettes,
primary, secondary, hit and miss each take one of eight accents. That fine-tuning is kept for each
palette, in both themes. "reset colours" returns to Tokyo Night and forgets it.

![The light theme with the Nord palette](docs/images/light.png)

**Opening text** is what types after `❯` when the app opens, and stays as the window's title. It is
shown as plain text and saved only in this browser. The opening takes about a second; a click or key
finishes it. With reduce motion on there is no animation and no Replay button.

**Distro** changes the Fastfetch logo. Random picks one of the six distros once per page load.
Match my system can show Windows, macOS, Android, Ubuntu or Fedora when the browser says so, and
Tux otherwise: most Linux browsers report only "Linux".

## Keys

| Key                | Action                                                     |
| ------------------ | ---------------------------------------------------------- |
| `1` to `4`         | FIFO, LRU, LFU, MFU (algorithm switcher on)                |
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

## Main algorithm

The first of these wins: the `?default=fifo|lru|lfu|mfu` URL parameter, the saved choice (`☆ pin`
with the switcher on, or the Main algorithm setting, kept in `localStorage`), then `DEFAULT_POLICY`
(FIFO) in `engine/src/policy.rs`. With the algorithm switcher off, Simulate and Table always show the
main algorithm.

## Privacy

Everything runs in your browser and nothing is sent anywhere: the font and images ship with the
app, and the page makes no request to another host. Preferences and saved workloads stay on this
device. The system name is read only when you choose Match my system, and is never stored.

## Project structure

| Path                 | Purpose                                                       |
| -------------------- | ------------------------------------------------------------- |
| `engine/src/`        | Rust engine: policies, simulation, OPT, Belady, EAT, the Lab  |
| `engine/tests/`      | Engine behaviour tests                                        |
| `src/core/`          | State, actions, presets, apps, catalogs, preferences, export  |
| `src/views/`         | DOM rendering: the views, Fastfetch pane, settings and guide  |
| `src/styles/`        | Colour tokens, base layout, window shell, motion, touch rules |
| `src/assets/`        | Picture wallpapers and their thumbnails                       |
| `src/main.ts`        | Startup, click and keyboard handling                          |
| `bench/`             | The engine timed against a plain JavaScript copy              |
| `tests/unit/`        | Node tests for the DOM-free TypeScript                        |
| `tests/e2e/`         | Browser checks over the Chrome DevTools Protocol: `app.mjs` (suite), `harness.mjs` (Brave setup), `shots.mjs` (README images) |
| `docs/`              | [Architecture](docs/ARCHITECTURE.md) and the README screenshots |
| `.github/workflows/` | `pages.yml`: test, build and deploy the live site on push to `main` |
| `CHANGELOG.md`, `TROUBLESHOOT.md`, `THIRD-PARTY.md` | Release notes, known problems and fixes, licence notices |

## Testing

```bash
npm test                    # engine tests and unit tests
npm run build               # type check and bundle
npm run bench               # engine against JavaScript; run `npm run wasm` first
npm run preview -- --port 4173 --strictPort   # keep running in one terminal
npm run e2e                 # in another; needs `brave` on PATH, screenshots go to /tmp
npm run shots               # redraws docs/images from the running preview
```

`npm run shots` drives headless Brave through each view on a fresh profile, so the README images
always show the current UI. Run it after a visual change and commit the new files.

## Troubleshooting

See [TROUBLESHOOT.md](TROUBLESHOOT.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Credits

Artwork, all from Wikimedia Commons:

- Katsushika Hokusai, [*The Great Wave off Kanagawa*](https://commons.wikimedia.org/wiki/File:Katsushika_Hokusai_-_Thirty-Six_Views_of_Mount_Fuji-_The_Great_Wave_Off_the_Coast_of_Kanagawa_-_Google_Art_Project.jpg), c. 1831 (public domain).
- Utagawa Hiroshige, [*Night Rain at Karasaki*](https://commons.wikimedia.org/wiki/File:%E8%BF%91%E6%B1%9F%E5%85%AB%E6%99%AF%E4%B9%8B%E5%86%85_%E5%94%90%E5%B4%8E%E5%A4%9C%E9%9B%A8-Night_Rain_at_Karasaki,_from_the_series_Eight_Views_of_%C5%8C-mi_MET_DP122118.jpg), c. 1834 (CC0, The Met).
- Katsushika Hokusai, [*South Wind, Clear Sky (Red Fuji)*](https://commons.wikimedia.org/wiki/File:%E5%86%A8%E5%B6%BD%E4%B8%89%E5%8D%81%E5%85%AD%E6%99%AF_%E5%87%B1%E9%A2%A8%E5%BF%AB%E6%99%B4-South_Wind,_Clear_Sky_(Gaif%C5%AB_kaisei),_also_known_as_Red_Fuji,_from_the_series_Thirty-six_Views_of_Mount_Fuji_(Fugaku_sanj%C5%ABrokkei)_MET_DP141053.jpg), c. 1830 (CC0, The Met).
- Utagawa Hiroshige, [*Evening Snow at Kanbara*](https://commons.wikimedia.org/wiki/File:%E6%9D%B1%E6%B5%B7%E9%81%93%E4%BA%94%E5%8D%81%E4%B8%89%E6%AC%A1%E4%B9%8B%E5%86%85_%E8%92%B2%E5%8E%9F_%E5%A4%9C%E3%81%AE%E9%9B%AA-Evening_Snow_MET_DP123229.jpg), c. 1833–34 (CC0, The Met).
- Vincent van Gogh, [*Wheat Field with Cypresses*](https://commons.wikimedia.org/wiki/File:Wheat-Field-with-Cypresses-(1889)-Vincent-van-Gogh-Met.jpg), 1889 (public domain).
- Frederic Edwin Church, [*Heart of the Andes*](https://commons.wikimedia.org/wiki/File:Heart_of_the_Andes_MET_DT78.jpg), 1859 (CC0, The Met).

Colour palettes, MIT unless noted, some shades adjusted to stay readable:

- [Tokyo Night](https://github.com/enkia/tokyo-night-vscode-theme), Copyright (c) 2018-present Enkia.
- [Catppuccin](https://github.com/catppuccin/catppuccin), Copyright (c) 2021 Catppuccin.
- [Gruvbox](https://github.com/morhetz/gruvbox), Pavel Pertsev (MIT/X11).
- [Nord](https://github.com/nordtheme/nord), Copyright (c) 2016-present Sven Greb.
- [Rosé Pine](https://github.com/rose-pine/rose-pine-theme), Copyright (c) 2023 Rosé Pine.
- [Dracula](https://github.com/dracula/dracula-theme), Copyright (c) 2023 Dracula Theme.
- [Everforest](https://github.com/sainnhe/everforest), Copyright (c) 2019 sainnhe.
- [Kanagawa](https://github.com/rebelot/kanagawa.nvim), Copyright (c) 2021 Tommaso Laurenzi.
- [Solarized](https://github.com/altercation/solarized), Copyright (c) 2011 Ethan Schoonover.
- [One](https://github.com/atom/atom), Copyright (c) 2016 GitHub Inc.
- [Flexoki](https://github.com/kepano/flexoki), Copyright (c) 2023 Steph Ango.
- The light Tokyo theme is the Day style of [folke/tokyonight.nvim](https://github.com/folke/tokyonight.nvim) (Apache-2.0).

Also used:

- ASCII logos from [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT).
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (OFL).

Full notices are in [THIRD-PARTY.md](THIRD-PARTY.md). Distribution names and logos are trademarks of their owners. hyprpage is not affiliated with them.

## Licence

[MIT](LICENSE), Copyright (c) 2026 Michael Bello.
