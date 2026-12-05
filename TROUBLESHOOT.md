# hyprpage troubleshooting

Verified 2026-12-05 (Rust 1.99, wasm-pack 0.15.1, Node 24, Vite 6).

| Symptom                                                 | Fix                                                                                                   |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `wasm-pack: command not found`                          | `cargo install wasm-pack --locked` (`npm run wasm` prepends `~/.cargo/bin` to `PATH`).                |
| `can't find crate for core` (wasm32)                    | `rustup target add wasm32-unknown-unknown`.                                                           |
| Vite: cannot resolve `./pkg/hyprpage_engine.js`         | Run `npm run wasm` (writes gitignored `src/pkg/`).                                                    |
| First `npm run wasm` hangs/fails offline                | It downloads the matching `wasm-bindgen` CLI + `wasm-opt` once into `~/.cache/.wasm-pack`.            |
| wasm-bindgen warns `target_features section is missing` | Do not set `strip = true` in `engine/Cargo.toml`.                                                     |
| `wasm-opt` validation errors                            | Feature flags live in `[package.metadata.wasm-pack.profile.release]`.                                 |
| Totals look wrong                                       | `npm test`; Class Notes must be FIFO 10M/2H, LRU 9M/3H, LFU 8M/4H, MFU 10M/2H.                        |
| Wrong main algorithm                                    | Priority: `?default=` → `localStorage['hyprpage.default']` → `DEFAULT_POLICY` (FIFO) in `engine/src/policy.rs`. |
| Where did the LRU, LFU and MFU tabs go?                 | Settings → Simulation → Algorithm switcher: On brings back the tabs, the pin and keys 1 to 4. Main algorithm sets what Simulate and Table show while it is off. |
| Keys 1 to 4 do nothing                                  | The algorithm switcher is off (Settings → Simulation). They only work while it is on.                 |
| Simulate layout jumps while playing                     | The box `#say` is sized by `fitSay` (`views/simulate.ts`) from every step's text; keep cards, tags and trays at fixed heights (`tests/e2e/app.mjs` "stay put" checks). The intro box at step 0 is the one allowed change. |
| Lab shows 6 slots when Simulate has more                | The Lab counts 2 to 6 only (`labFrames`); Simulate takes up to 10.                                     |
| Lab lists FIFO first (or another algorithm)             | Expected: the main algorithm comes first and says `main`. Change it in Settings → Main algorithm.    |
| Lab "How it works" shows a different list after a setting | Expected: a new list type or main algorithm redraws it; it plays only while the drawer is open. **Next list** shows another. |
| Lab size buttons are greyed out                       | Expected while a run is going; Stop it first. A run keeps the size it began with.                      |
| Lab 100M takes minutes                                  | 100M lists of each of 4 types is 320 billion page requests: about 200k lists per second per core, so 11 workers take roughly 3 min. The note under the controls guesses it. Fewer cores (`navigator.hardwareConcurrency`) take proportionally longer. |
| Lab numbers differ between versions                     | Every list is seeded by its own index (`list_at` in `engine/src/lab.rs`), so a run gives the same numbers on any core count, but not those of the older single-seed version. `engine/tests/lab.rs` checks it. |
| The Lab board says a different policy wins at another slot count | Expected: `labBoard` (`src/core/lab.ts`) reads the averages at the Simulate slot count (2 to 6). On hot and loop lists MFU can win at 6 slots where LFU wins at 3. A tie (all four within 0.2%) shows as `tie`; the "FIFO never wins" sentence only appears when FIFO is in no row's winners. Engine checks: `each_list_type_favours_its_policy` in `engine/tests/lab.rs`. |
| Lab says it could not start its worker                  | Workers load `src/pkg/` wasm on their own; run `npm run wasm` before `npm run build`. The page says `ready` back; an error from `lab_range_totals` (unknown list type) fails the run. |
| Race chart is empty or jagged at first                  | Expected: the first points are 1, 2, 4 ... lists, so early lines zigzag; it settles after thousands. It appears once Run starts. |
| A returning page flies from IN, or OUT jumps when it lands | A page on the swap disk must fly from OUT (`from: 'swap'` in `planMoves`, `src/core/lanes.ts`); `renderLanes` needs the disk before the step (`seen.disk`) so `shownDisk` can show it. The gap closes when the page lifts off (`renderOut` in the `back` branch of `start`), and the victim aims at `children[disk.length - 1]`, its final cell, so it never lands one cell too far and snaps; `tests/e2e/app.mjs` "returning page" and "final OUT cell" checks. |
| IN / OUT trays but no icon flies on Simulate          | Expected when stepping back, jumping, or with reduced motion; a plain Next on a miss, and playback up to 4x (`FLOOR` in `src/core/lanes.ts`), animate. Prev never animates (`.still` on `#view-simulate`, the `animate` flag in `renderSimulate`). |
| Simulate scrolls with many slots, text changes size when adding a slot, or cards look slim | Cards keep one design from 2 to 10 slots: `.frames` is `repeat(var(--n), minmax(0, 1fr))` (`fitCards` in `src/views/simulate.ts` sets `--n`) and text and icon sizes are fixed px in `src/styles/simulate.css` (no `cqw` clamps: they made text shrink card by card). Only the width changes. One `@container (max-width: 90px)` rule hides the word "slot" and the Technical details line. Slim cards (`.frames.many`) appear only under 66 px per card. The lane keeps `min-height: 150px` (`src/styles/lanes.css`) so OUT fits. |
| IN icon sits lower or higher than the slots' icons, or is another size | IN is styled like a card on desktop (`@media (min-width: 701px)` in `src/styles/lanes.css`): padding `10px 8px`, label `min-height: 20px`, and a `::after` spacer (34 px) standing in for the app-name line. Change the spacer if the card's name line changes height. The e2e check `IN icon is level with and as big as a slot icon` guards it. |
| The flying icon lands to the right of its slot or OUT on a wide screen | The window body is zoomed from 1800 px (`zoom: 1.15` in `src/styles/shell.css`); `spot()` in `src/views/lanes.ts` divides by the lane's zoom. `tests/e2e/app.mjs` checks it at 1920 px. |
| The flying icon looks too big or lands off to one side of the slot or OUT | It must be mark-sized by 70% of the flight (`SETTLE` in `src/views/lanes.ts`) and end on the real mark; `tests/e2e/app.mjs` checks the width at 85%. Card rows and tray items are centred (`.card-id`, `.tray-body`). |
| A slot card's name wraps ("slot / 0"), or its page sits lower than the others | Status is icon-only (`markIcon` in `src/core/icons.ts`, words in the tooltip and a `.sr` span), so `.card-head` has one fixed `min-height` (`src/styles/simulate.css`) and `.slot-name` is `nowrap`. Guarded by `a slot name never wraps beside a tag`, `cards keep their page level when a tag wraps` and `each status is an icon ...` in `tests/e2e/app.mjs`. |
| The flying icon has a muddy glow on the light theme       | The glow was removed; `travel()` in `src/views/lanes.ts` uses only a soft grey `drop-shadow`. Do not add a coloured glow back. |
| The tour highlight on the setup row is patchy or brown    | `.guide-target` in `src/styles/base.css` is one blue fill (`--guide-fill`) with a 5 px same-colour `box-shadow`, so it reads as one band around the labels and controls. |
| A slot shows the incoming page while its victim is still marked orange | `renderFrames` draws the post-step cards, so `start()` in `src/views/lanes.ts` calls `showPage(slot, victim)` and swaps in the new page in `restore()` (250 ms after lift-off, or at `arriving`); a same-step redraw re-applies the victim. `tests/e2e/app.mjs` "marked victim card" checks. |
| A slot stays orange or cyan and empty after a step | The lane marks it with `.leaving`, `.lifted` or `.arriving` (`src/views/lanes.ts`, `src/styles/lanes.css`); `hold(slot, null)` clears them when the trip ends or a redraw cancels it. |
| A slot card stays blank on Simulate                     | A ghost was interrupted; press Next or Reset (any redraw clears `.arriving`). Report it with the step number. |
| E2E                                                     | `npm run build && npm run preview -- --port 4173 --strictPort`, then `npm run e2e` (`tests/e2e/app.mjs`; browser setup in `tests/e2e/harness.mjs`, headless Brave, CDP port 9333). |
| README screenshots look stale or wrong                 | `npm run build && npm run preview -- --port 4173 --strictPort`, then `npm run shots` (`tests/e2e/shots.mjs`, writes `docs/images/`). A tour tip left open tints a row brown: the script closes it with `guide-close`. Phone shots grow the viewport to the page height so the fixed tab bar sits at the bottom. |
| About Us avatar missing or e2e `photos load only when chosen` fails | Avatars are files in `src/assets/team/`, bundled by Vite and never fetched from GitHub (the app makes no request to another host). Keep `loading="lazy"` on them so a closed dialog fetches nothing. Replace one with `curl -sL "https://avatars.githubusercontent.com/u/<id>?s=160"`. |
| E2E: `Cannot read properties of null`                   | Preview is serving an old `dist/`; run `npm run build` again.                                         |
| Workload, slots, edit or Predict missing on Analyze, Table or Lab | Expected: the setup row lives on Simulate; the other tabs show a read-only summary. Press `?` or open Simulate. |
| Legend, app dock or "compare algorithms" not showing | They are closed drawers under the playback row on Simulate; click the title to open one. |
| Cards show no in / used / freq line                    | Plain English hides it (hover a card for it); switch to Technical to show it. |
| Purpose box gone                                        | It shows only at step 0 (and when Term hints are on); press Reset to see it again.                   |
| `npm run e2e:calm`                                      | Fast layout check (setup row, status line, drawers, 320 px); needs the preview on :4173 like the other suites. |
| Next / Play / dock missing                              | Predict mode is on: answer with Hit or Miss, or switch `Predict` off.                                 |
| Predict: no Next or Hit/Miss at the last step          | The quiz is finished: press Reset to try again.                                                       |
| First-visit doors never return after a choice | Expected. Reset preferences brings them back. With blocked storage they show on every visit. |
| Doors or tour wrong for you                            | Settings > Simulation > Help level, or press `?`. Keys: `hyprpage.help` is `new`, `algo` or `skip`; `hyprpage.hints` is `on` or `off`. |
| Guide never shows again                                 | Press `?`, or delete the `hyprpage.guideSeen` key from localStorage.                                  |
| Scoreboard shows `NaN over OPT`                         | The wasm package is stale (`src/pkg` is not committed): `npm run wasm`, then `npm run build`.         |
| `Space` does not play                                   | A button or summary has keyboard focus, so `Space` presses it.                                        |
| The app dock stops adding requests                      | The list is at 64: use `edit` to shorten it.                                                          |
| A page shows no app and has no drop-down                | Numbers past the dock have no app by design; add pages with "+ page" in "edit".                     |
| Solve time is larger on the first solve or reads 0.00 ms | The first run warms up the engine; browsers also round their timer (0.1 ms or coarser).               |
| Analyze does not change while stepping                  | Expected: it shows final results; it redraws when an input changes.                                   |
| Lab says it could not start its background worker       | The browser or a content blocker refused the module worker or its wasm: check the console. The other views still work. |
| Lab ignores your references, apps or policy             | Expected: it generates its own lists. "load into simulator" brings one into the other views.          |
| Lab results are gone after a reload                     | Expected: they are not saved. Press Run; the fixed seed gives the same numbers.                       |
| E2E: a Lab table check fails after an engine change     | The checks pin exact averages: run `npm run wasm`, and update them only if the change was meant to alter results. |
| Fastfetch pane is missing                               | The window is narrower than 1100 px (browser zoom counts too).                                        |
| Keyboard shortcuts do nothing                           | The settings dialog is open: close it with `Close` or `Esc`.                                          |
| "Match my system" shows Tux                             | Expected: most Linux browsers report only "Linux". Pick a distro in settings instead.                 |
| `PageDown` or the arrows do not scroll                  | Focus is outside the content, such as on a tab bar button reached by keyboard: `Tab` into the page or click it. |
| Key hints are missing from the tab bar                  | The window is narrower than 1100 px; button tooltips still name the keys.                             |
| `c colours · s settings` missing from the key hints     | The window is narrower than 1280 px; the keys still work.                                             |
| `c` or `s` does nothing                                 | Settings is open, a field or drop-down has focus, or Ctrl, Alt or Meta is held.                       |
| The opening does not play                               | Reduce motion is on (system or browser setting). On a very slow connection the window is shown after 3 s without it. |
| Opening text is cut short or missing                    | It is limited to 40 characters; a narrow screen adds an ellipsis. Blank means `hyprpage`.             |
| A wallpaper thumbnail is blank                          | Pictures need both `src/assets/wallpapers/<id>.avif` and `thumb/<id>.jpg`, plus `.thumb-<id>` in `src/styles/settings.css`. |
| A wallpaper test fails in CI after an image change      | `tests/unit/prefs.test.ts` and `credits.test.ts` check the file names and sizes: full pictures are `<id>.avif` under 300 KB, thumbnails `thumb/<id>.jpg` under 30 KB. Run `npm test` after touching `src/assets/`. |
| Colours went back to Tokyo Night                        | `localStorage['hyprpage.palette']` or `['hyprpage.tune']` was invalid or cleared.                     |
| A picture wallpaper keeps its colours                   | Expected: only the five drawn wallpapers follow the palette.                                          |
| A palette shade differs from the published theme        | Faint shades are darkened or lightened until text reads on every fill (`src/styles/`).                |
| Solve time is missing                                   | Hidden at 700 px and narrower to keep the tab bar on one row.                                         |
| A character renders in another font                     | Only the Latin and Greek woff2 files are declared; add the subset to `src/styles/fonts.css`.          |
| Scrollbar looks like the browser's own                  | `scrollbar-width` or `scrollbar-color` on an element disables the `::-webkit-scrollbar` rules in `src/styles/base.css`. |
| Rows show through a sticky table header                 | Dimmed rows (`.future`) paint over it: the header needs `z-index` in `src/styles/table.css`.          |
| Content shifts sideways when a list gets long           | A scrolling box needs `scrollbar-gutter: stable`; a sideways one needs `overflow-x: scroll`.          |
| An animation replays on every redraw, or never plays    | Step effects need the `fx` class set only on a new step (`src/views/simulate.ts`); the rest live in `src/styles/motion.css`, off under reduced motion. |
| Drawer titles jump down and back when one opens         | The three Simulate drawers are a grid (`.drawers` in `src/styles/simulate.css`): each `details` is `display: contents`, titles stay on row 1 and `::details-content` takes row 2. A flex row that gives the open drawer `flex: 100%` wraps the others. Each drawer has its own content row (2, 3, 4), so two open at once stack instead of overlapping. `calm.mjs` checks both. |
| A Table view hugs the top left corner                   | The matrix and exam table take `width: 100%` (`src/styles/table.css`); the audit log is already full width. |
| The edit panel or the guide closes at once              | Expected with reduced motion. The fold needs `interpolate-size` (Chromium); elsewhere boxes only fade and sections snap. Rules are in `src/styles/motion.css`. |
| A folding box slides, then jumps away at the end       | It is a flex child kept at its content height, or its text was cleared first: it needs `min-height: 0` in the fold rules (`src/styles/motion.css`) and must keep its text while hidden. `npm run e2e` samples the heights. |
| A fold steps back a few pixels at the start or end      | The fold margin must match the header gap: change `--top-gap`, not `gap` (`src/styles/`).             |
| A box scrolled into view sits under the phone tab bar   | `scroll-padding-bottom` in `src/styles/shell.css` must stay taller than the bar.                      |
| A focus ring is cut off in an open section              | Needs `overflow-clip-margin` (`src/styles/motion.css`); Safari does not support it.                   |
| Phone: the page zooms into a field                      | Field text must be 16 px on touch screens (`src/styles/touch.css`).                                  |
| Phone: controls look desktop-sized in device emulation  | Sizes follow `pointer: coarse`: turn on touch emulation, not only a narrow window.                    |
| Narrow window: Tab order differs from the header        | Expected at 700 px and narrower: CSS `order` moves the frame count and the pin.                       |
| The pin takes its own row on a 320 px screen            | It needs the `max-width: 360px` rules in `src/styles/touch.css`.                                      |
| `npm run e2e`: one check after a reload sees start text | The page took over 1.5 s to start (busy machine): run it again.                                       |
| Phone on its side: no repository link under the window  | Expected: the window takes the whole screen. Settings still links the repository.                     |
| An app shows a plain box icon                           | The app has no icon yet. A new app goes in `src/core/apps.ts` and `src/core/icons.ts`, in the same position. |
| Chosen apps went back to the defaults                   | `localStorage['hyprpage.apps']` was invalid or cleared: it needs 2 to 16 distinct catalog numbers (0 to 15). |
| Saved workloads are gone                                | Blocked storage keeps them for the visit only. Otherwise `localStorage['hyprpage.workloads']` was cleared; hand-edited entries with bad values are skipped. |
| The menu shows "Custom" after a change                  | The screen no longer matches the chosen workload: references or frames, or apps for a saved one. Press "save" to update it. |
| Removed pages come back                                 | Loading a workload gives every page it uses (up to 15) an app. The stored app choice is unchanged.    |
| **delete** looks off                                    | The name field does not hold a saved name.                                                            |
| App changes are forgotten after a reload                | The apps on screen came from a saved workload. Choose a preset first, then change them.                |
| Apply did not restart the run                           | The list was unchanged, so only the panel closed: press Reset.                                        |
| The edit panel stays open after Apply                   | The list has an error, shown under the panel: fix it, or press "edit" to close.                       |
| Settings are not remembered                             | The browser blocks storage (private window or blocked site data).                                     |
| Wallpaper or font missing after deploying `dist/`       | Copy all of `dist/`, including `dist/assets/`.                                                        |
| Live site is old or missing                             | Check the latest `Pages` run (`gh run list`); the repo Pages source must be "GitHub Actions".          |
| `npm run bench` reports a failed assertion              | The engine and `bench/engine.js` differ: bring the copy up to date with `engine/src/`.                |
| `npm run bench` cannot find `src/pkg/`                   | Run `npm run wasm` first.                                                                             |
| The "Where things are" strip shows at Just open it | It is meant for Know the algorithm only: `renderLayers()` in `src/views/layers.ts` hides it unless `state.help === 'algo'` and hints are off. |
| Two cards in a row end at different heights | Grids in `src/styles/analyze.css` must not set `align-items: start`; the default stretch keeps a row level when a drawer (Belady scan, TLB EAT) grows one card. `app.mjs` checks `.duo`, `.kpis` and `.frames`. |
