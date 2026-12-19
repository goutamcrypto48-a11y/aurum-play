# Generated game artwork — 19 December 2026

## What changed

The image audit found 46 title covers that were flat, code-authored diagrams rasterized into WebP. Replaced all 46 with original generated illustrations. Added dedicated covers for Javelin Flight, Hand Duel and Crown Flip, which previously borrowed their host games' pictures. The 72 base titles and seven bonus modes now each reference an appropriate title cover.

All new covers are 512 × 320 WebP images. The 49 updated/new covers total 1,911,700 bytes. The machine-readable asset manifest is `docs/artwork-refresh-2026-12-19.json`.

## Artwork inside games

- Added original action and sports sprite atlases, plus nine environments/material surfaces. The 24 canvas games display them during active play, not only on the start screen.
- Replaced Memory Match SVG faces and card backs with generated objects. The six labels and the hidden/revealed state remain accessible.
- Added ivory/navy chess pieces, board tokens, puzzle crates/explorers/walls, mine/flag graphics, gem/bubble pieces, a reef fish, hand-duel hands, a javelin and a target.
- Added quiet wood, felt, parchment and stone surfaces for DOM boards. Parking vehicles use crops of the existing generated car art; the click cells still control movement.
- Jigsaw now uses a coherent alpine-lake image with distinct spatial landmarks for its actual puzzle pieces.

Card ranks, dice pips, clue numbers, letters, color gates, board coordinates, court markings and collision rules stay functional code. This keeps the information used to play exact and readable. The changes do not alter scoring, RNG, controls, account data or game outcomes.

## Loading and delivery

New artwork uses the existing same-origin route allowlist and versioned static-asset build. Canvas images load for the selected game family, share a decoded cache, refresh on completion and stop callback work after a game is disposed. An image failure retains a visible fallback and permits a retry on the next launch. CSS sprite images are requested only when their selectors are used.

The eight gameplay image files total 1,400,088 bytes. Original generation sheets remain in the saved generated images; the repository contains the optimized files used by the game.

## Validation

- `npm test`: 228 passed, zero failed.
- Existing arcade/gameplay browser suites: 83 passed, zero failed. Covered launch, input, completion, history, replay, interrupted loading, local board handover and bonus modes.
- Existing responsive surface suite: 65 main arcade boards checked at 320, 390, 768 and 1366 CSS pixels; no horizontal overflow or missing artwork responses. Memory faces/back remained visible at every width.
- Hashed production-output smoke test: player and staff bundles resolved their imports and images. Pong measured 60.4 canvas paints/second in the emulated phone test; this is a test-environment measurement, not a promise for every physical device.
- Customer source check/build and standalone-preview reproducibility check passed.
- Independent review found no blocking rule, hitbox, accessibility-state, atlas mapping or lifecycle regression. `git diff --check` passed.
- Transparent sprites were inspected composited over the actual dark background. Colored bands in the raw transparent-image viewer do not appear in normal rendered output.

Validation used isolated local fixtures and the existing browser test harness. Production confirmation is performed against the deployed artwork revision; real-device frame rates are not inferred from desktop emulation.

