# Changelog

## Unreleased

### Added

- About Us lists Rinlean (github.com/Rinlean) as a sixth member, with a bundled avatar.

### Fixed

- In Simulate, when a page flies back from OUT while another flies in, the page going in no longer lands one
  cell too far and then snaps back. The gap the returning page leaves now closes the moment it lifts off, and the
  page going to OUT aims straight at its final cell.

## 0.6.0

### Added

- The Lab has two more list types: **hot pages + one-off scans** (three busy pages among a scan of the
  rest) and a **looping scan** (a loop longer than memory). A **who wins where** board below the race
  shows each policy's average per list type at the current slot count, marks the winner, and says in
  words that no policy wins everywhere. FIFO never wins on faults in these lists, and the board says
  so. A run counts four types, so it takes about twice as long as before.
- The Lab has a size picker: 10k, 100k, 1M, 10M or 100M lists of each type (100k by default). A note
  guesses the time on your computer and learns from the last run.
- The Lab runs on every spare core. Each core is a background worker with its own copy of Rust, and
  every list is seeded by its own position, so the numbers are the same on any number of cores. On a
  12-thread machine 100M lists of each type (320 billion page requests) take a few minutes.
- Beside the Lab's race: six tiles (best so far, your main algorithm, its gap to OPT, whether the
  order has settled, speed in lists and page requests per second, workers) and a plain-words read-out
  of who leads, how much it matters and why.
- In Simulate, when a page flies back from OUT, IN's copy of it dims while OUT hands it over, and the
  next request fades in afterwards.
- About Us replaces About Me: the five people behind hyprpage, with GitHub profiles for three of
  them and a lettered placeholder for the two without an account. The avatars ship with the app.
- Main algorithm: FIFO unless you choose another in Settings. Simulate and Table follow it.
- Algorithm switcher in Settings (off by default). Turn it on to get the policy tabs, the pin and the
  1 to 4 keys back.
- The Lab's "How it works" drawer plays one real list of 32 requests through FIFO, LRU, LFU, MFU and OPT
  at once, request by request, with a hit or fault cell for each. The lists are the ones the Lab run
  uses (`lab_example` in the engine), "Next list" shows another, and the totals show who faulted least.
  After a run the Lab shows the main algorithm's average faults.
- The Lab's "race": while Run works, a chart shows each algorithm's running average after 1, 2, 4 ... up
  to the size of the run (log scale), rough at first and steady at the end. The first lists are
  counted one at a time so the early points are real.
- Simulate has an IN tray (the next request) and an OUT tray (the swap disk) either side of the memory
  slots. On a miss the victim leaves its slot for OUT, then the new page travels IN to the slot, in
  straight lines under 0.6 s; a hit only brightens its slot. Stepping back, jumping, fast playback and
  reduced motion skip the travel. On phones the trays stack above and below the slots.
- First-visit doors: "I'm new to this", "I know page replacement, show me the app" and "Just open it".
  They preset the explanation style and term hints, and "Help level" in Settings picks again.
- Purpose box, colour legend and dotted terms on Simulate. Hover, focus or tap a term for a one-line
  meaning. "Term hints" in Settings turns the box and the terms off.
- A "where things are" strip for visitors who know the algorithm.
- Tour tips point at the real control (setup row, Next, the step sentence, edit).

### Changed

- The six picture wallpapers are AVIF instead of JPEG: 2.3 MB became 1.5 MB with the same colours and
  almost the same detail. The small thumbnails in Settings stay JPEG. Every current browser reads AVIF.
- Housekeeping before the project is marked done: removed `activePolicy()` from `prefs.ts` (only tests
  used it; `state.policy` is kept by `actions.ts`), renamed `policy-lock.test.ts` to
  `presets-order.test.ts` to match what it tests, and made the Lab's hot-list test add up the three
  busiest pages in each list so clippy stays quiet and the test checks the hot share.
- The README screenshots are redrawn from the current UI, and the docs no longer mention `activePolicy()`.
- Slot cards keep one design from 2 to 10 slots. Before, the sixth slot switched every card to a slim
  one, and after the first fix the text still shrank card by card. Now the text and icon sizes are
  fixed (head 11 px, page 24 px, app name 12 px) and only the card width changes. A card too narrow
  for its words drops the word "slot" and the Technical details line, both at the same width, so the
  layout changes once and not at every count. The kick-out button always says just the slot, with the
  action in its tooltip. The window swaps to slim cards only when it is under 66 px per card.
- The IN tray is built like a slot card: same padding, same head height, same icon and number size, so
  the next request's icon sits level with the slots' icons and flies without changing size.
- The flying icon has no coloured glow any more: it looked muddy on the light theme. A soft grey
  shadow lifts it and it is still clear on both themes (it is big, on an arc, and its card is tinted).
- 4x playback now plays the trip, squeezed into the 300 ms step, instead of skipping it. The card
  fades and the restore step follow the trip's pace.
- The next request's icon fades into IN (about 170 ms by hand, shorter while playing) instead of
  popping in.
- The "?" tour's highlight on the setup row is one even blue band, not orange patches behind the
  labels.
- Slot cards show their status as a small icon in the top-right corner instead of a word: an arrow
  into a tray for a loaded page, a tick for a hit, an arrow out of a box for the next victim. The words
  stay in the tooltip and as hidden text for screen readers, and the legend under the cards shows each
  icon with its colour. The cards are shorter and nothing wraps, on phones too.
- Slim slot cards (6 or more slots) no longer have a coloured strip along their top; the tint alone marks
  a hit, a loaded page or the next victim.
- The Lab counts faults with allocation-free Rust kernels built with `opt-level = 3`, about three
  times faster per core than before. Its lists now come from per-list seeds, so averages differ in
  the second decimal from earlier versions (FIFO 12.54, LRU 11.74 with 3 slots on 100k lists).
- Playback speeds are 1× one step every 1.2 s (0.5× 2.4 s, 2× 0.6 s, 4× 0.3 s), snappy but still
  readable. The fades and the hit wash last about 0.25 to 0.3 s. The lane motion is skipped at 4×.
- The page that travels between IN, a slot and OUT is now only its icon (its number without apps),
  large, with a glow and a soft shadow, and no box. The victim's slot turns orange, its icon lifts
  out of the card and flies to OUT on a gentle arc, and the new page leaves IN while the first is
  still on its way. The icon ends at exactly the size and place of the icon on the card, which is
  shown in the same frame, so nothing fades or pops on arrival. Cards now show the app icon big beside
  the page number; trays show bare icons with the page number small beside them, and IN keeps showing
  the page that is about to fly until it leaves.
- The flying icon now shrinks to the size of the icon it lands on by 70% of the flight, instead of
  staying large over the middle of the card and the OUT panel until the last moment, and the card
  contents and tray items are centred, so the arrival is one smooth glide into the slot or the tray.
- The OUT tray keeps every swapped page as a small icon in a grid (the newest glows, the page number is in
  the tooltip) with the count after its label, instead of showing only the last three.
- A page that was swapped out and is asked for again now flies back from the OUT tray to its slot, instead of
  coming from IN. Its cell in OUT stays empty during the flight, IN sends no icon (the next request just
  fades in), and afterwards the gap closes. A first-time page still flies from IN.
- Six or more slots no longer wrap to a second row that makes the page scroll: when roomy cards would not fit
  on one row they become slim columns (status bar on top, icon over the number) that stay on one row.
- On screens 1800 px wide and up the flying icon no longer lands to the right of its slot or past the OUT
  panel: the window is zoomed there and the icon's position now accounts for it.
- Clear colours instead of grey: IN is blue, OUT is red, a slot waiting for its page is cyan, the
  slot being emptied is orange, empty slots are darker than filled ones, and hit, loaded and kick-out
  tints are stronger.
- The explanation box keeps one height for the whole run, and the frame cards and phone trays keep one
  height too, so the layout no longer jumps when the description changes.
- Simulate takes 2 to 10 memory slots (was 6). The Lab counts 2 to 6 and shows its last column for more.
- Motion is quiet. The old page flights are gone; the one thing that travels is a page between the
  IN and OUT trays and its slot (see Added), and a loaded or hit slot starts a little brighter and
  settles. Views, panels and the dock no longer slide
  or scale in; they fade. Still off under reduced motion.
- A calmer layout on every tab, with every feature kept. The title, workload, slots and "edit" share
  one bar with Predict and `?`; Analyze, Table and Lab show a read-only "FIFO · 3 slots · Custom" line
  instead of the setup row. Simulate has one status line (queue, swap disk, counts) in place of three
  lines, and three closed drawers (open an app, compare algorithms, legend) in one row. Cards show the
  slot, a short status, the page and the app, and the loaded-at, last-used and use-count line only in
  Technical mode or in the tooltip. The purpose box shows until the first Next. The Fastfetch pane no
  longer repeats hits and faults. In Analyze the access-time card is a drawer that shows its value
  closed, the Table's helper sentence is a tooltip, and the Lab's explanation folds into "How it
  works". `npm run e2e:calm` checks it.
- The policy tabs, the pin and the `1-4 policy` hint are hidden until the switcher is on.
- Analyze and the Lab list the main algorithm first and mark it; the scoreboard rows are plain text
  while the switcher is off. Analyze, Simulate's "so far" line and the Lab still show every algorithm.
- The Analyze heading names the algorithm its totals belong to ("FIFO · final, after all 12
  requests"), so a Lab example loaded under another main algorithm is not read as FIFO's numbers.
- Lab, About and help text rewritten in plain words: what a page fault is, what a row, a column and a
  number mean, and what OPT is.
- Solving is 3.8× faster (1.10 ms to 0.29 ms at 64 references): the engine returns counts for every
  policy and the full run for the one on screen only.

- The plain-English step sentence and Simulate labels use one vocabulary: memory slot, kicked out,
  requests. Analyze, Table, Lab and About write each pair once, such as "memory slot (frame)".
- The tour replaces the old three-tip guide. Visitors who finished it before see nothing new.
- The README shows every view with fresh screenshots (first visit, edit panel, Predict, Lab, phone).
- The e2e browser setup moved to `tests/e2e/harness.mjs`, shared by the suite and the screenshot script.

- `npm run shots` redraws the README screenshots from the running preview.

### Fixed

- Prev plays no animation: no flash on the slot, no fade on the sentence, swap disk, chip or IN.
- In Simulate, the slot's name ("slot 0") no longer breaks onto two lines beside a long status tag in a
  narrow card, and a card with two status marks no longer pushes its page below the other cards.
- A slot whose page is evicted right after a hit no longer shows the incoming page before the OUT
  flight: its card keeps the evicted page while it is marked, empties as the icon lifts off, and the
  new page only appears as it arrives.
- Slim slot cards no longer have a coloured strip along their top.
- Opening a drawer under Simulate no longer makes the other drawer titles jump down and back; the
  titles stay on one row and the content opens below them.
- Two Simulate drawers open at once no longer draw over each other; each has its own row.
- The Table views spread over the window instead of sitting in the top left corner.
- The opening text takes up to 40 characters (was 24), and its field is wider.
- The "where things are" strip no longer shows at *Just open it*; it belongs to *Know the algorithm*.
- Cards that share a row in Analyze now end on the same edge, also when the Belady scan opens one.
- The cumulative-hit counters in `solve_counts` were 16-bit and overflowed on a list longer than
  65,535 requests. They are 32-bit now. The app caps lists at 64, so only direct callers of the
  engine could meet it.
- Turning the algorithm switcher off while the main algorithm was already on screen left the old
  tabs drawn until the next change.

## 0.5.0

### Fixed

- Dimmed rows no longer show through the header of the vertical exam table.
- The layout no longer shifts when a scrollbar appears or disappears.
- The edit panel, the guide and the editor's messages no longer jump at the end of opening or
  closing.
- The Belady scan and the collapsible sections no longer snap open or shut.
- Clearing storage in another tab refreshes the saved workloads.
- Holding Space, T or C acts once instead of flickering.
- A memory access time of 0 no longer shows a meaningless "× slower than ma".
- A second press of copy or export keeps its full feedback.
- Adding a page from the dock drops a half-made delete and an old save error.
- The settings menu announces its new direction when the screen turns while it is open.

### Added

- "+ page" and "− page" for the apps, from 2 to 16 pages.
- Short animations for switching the table style, the current step, new text and pages, opened
  panels, and closing settings. All are off with reduced motion.
- `npm run bench`: times the engine against a plain JavaScript copy.
- A note under the top rows names the pages that have no app.
- A Lab tab: average page faults over 100,000 generated reference strings of each of two types, as a
  table, bars or lines, with the share that shows Belady's anomaly and one example to load. It runs
  in a background worker, with progress and Stop.
- The edit panel and the guide open and close with motion, and new choices in the Lab rise into
  place. All are off with reduced motion.
- About the app explains the Lab and how its lists are generated.
- Saved workloads: name the references, frames and apps in the edit panel, keep up to 20, and pick
  them from the workload menu. Resetting preferences keeps them.
- Pages up to 15 that a workload uses get an app, and a note names the new ones.
- Phone support: a compact header, 40 px controls and no zoom on field focus on touch screens, and
  a full-screen window when a phone is on its side.

### Changed

- One "edit" panel holds the references, the apps and "random list", and works in every view. It
  replaces "edit refs" and "edit apps".
- Apply and Enter close the panel. Applying an unchanged list keeps the current step.
- The workload menu shows "Custom" once the screen no longer matches the chosen workload, also
  after changing the frame count.
- The opening types the title at half the speed.
- Switching views and settings pages slides the new one in.
- A page above 7 is called `page 8` instead of the made-up `app-8`.
- The status bar's solve time now includes handing the results back, not only the simulation.
- Hover styles apply only where there is a pointer that can hover, so taps leave nothing lit.
- A redraw that changes nothing leaves the explanation and some labels alone.

## 0.4.0

### Added

- "edit apps" on the dock: choose which of sixteen apps stands for each page, shuffle them or
  restore the defaults. The choice is remembered and cleared by "reset preferences".
- "random list": a new reference string of 12 requests.
- Eleven colour palettes in settings: Tokyo Night (default), Catppuccin, Gruvbox, Nord, Rosé Pine,
  Dracula, Everforest, Kanagawa, Solarized, One and Flexoki, with the primary, secondary, hit and
  miss colours adjustable.
- Seven more wallpapers, eleven in all: Red Fuji, Evening Snow at Kanbara, Wheat Field with
  Cypresses and Heart of the Andes, plus drawn tiled windows, night sky and contours. Settings shows
  each as a thumbnail.
- An opening animation: the window pops in, the title types itself and the rest settles into place.
  A click or key finishes it. "Replay" in settings plays it again.
- "Opening text": your own title of up to 24 characters.
- Short motion for the dialog, views, buttons, frames and colour changes. Reduce motion turns all
  animation off.
- Every palette and artwork is credited in About the app and in THIRD-PARTY.md.
- Keys: `c` for the next palette, `s` for settings.

### Changed

- Settings is organised into a side menu: Appearance, Simulation, System, About the app, About Me.
- The window and the settings dialog have square corners.
- The window floats on a soft halo: accent blue in the dark theme, black in the light one.
- Scrollbars are a slim square thumb on a clear track that turns blue under the pointer.
- App icons are drawn SVG instead of Unicode characters, so they line up with their names.
- The app is published on GitHub Pages and updates on every push to `main`.
- Faint accents are a shade darker or lighter and the current-row tint is paler, so coloured text
  reads on every fill.

## 0.3.0

The app now looks like a terminal window on a desktop, with one place for preferences.

### Added

- Kitty-style window on a wallpaper, with the views and `⚙ settings` in its bottom bar.
- Fastfetch side pane (1100 px and wider) with a choice of distro logo, random or your system's.
- Four wallpapers: Flat ridges, Page frames, The Great Wave off Kanagawa, Night Rain at Karasaki.
- Settings dialog with About the app and About Me; arrow keys move between its tabs.
- Link to the repository under the window.
- MIT licence and third-party notices.

### Changed

- Theme and labels moved from the header to settings.
- Explanation style and playback speed are remembered.
- The setup controls wrap as one group.
- Key hints show from 1100 px wide; the phone tab bar leaves out the solve time.

### Fixed

- The font is bundled with the app instead of being loaded from Google Fonts.

## 0.2.0

Redesign for navigation: less on screen, and a clearer "what happened, what next".

### Added

- Three views: Simulate, Analyze and Table.
- Next-up hint and a mark on the frame that is first in line to be evicted.
- Predict mode with a score.
- First-run guide, reopened with `?`.
- Optimal (OPT) baseline in the policy scoreboard.
- Unit tests for the TypeScript rules.
- Pressed state for assistive tech, and H/M marks on the timeline so results do not rely on colour.
- Keyboard focus is kept across redraws and follows the Predict question.

### Changed

- Final results are kept in Analyze, apart from the live step data.
- Panels are separated by fill and spacing instead of outlines.
- The source is split into `src/core/`, `src/views/` and `src/styles/`.

### Removed

- The step slider. Step with Prev, Next, the arrow keys, or by clicking the timeline or a table column.
- The status bar's session name, policy list, and step and frame counts. The same information is in
  the rows at the top. Key hints and solve time remain in the footer.

## 0.1.0

First version: FIFO, LRU, LFU and MFU in Rust and WebAssembly, step playback, trace tables,
effective access time, thrashing flag and Belady scanner.
