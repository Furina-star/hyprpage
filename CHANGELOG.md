# Changelog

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
