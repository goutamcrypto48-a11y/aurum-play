# Interior visual upgrade — 15 December 2026

Reference: BDG_Game_Interiors_v3 (1).zip. Read MASTER_REPORT.md, 02_All_Game_Analysis/Read-first-HI.md, 10_Technical_Handover/Review-v3.md, 05_Animation_And_Visual_Effects/Visual-samples-v3.md, 04_UI_Component_Specifications/Interior-method.md, and inspected road-board.jpg, road-idle.jpg, mines-first.jpg, ball-intro.jpg, moto-1.jpg, sea-1.jpg, sea-2.jpg and reef-1.jpg. The package records 23 inspected positions, 53 new captures, and no verified free gameplay session. Screenshot intervals and physics are unmeasured. No reference wager, multiplier, money, private history or proprietary graphic is recreated.

## Implemented on existing independent free games
- Minesweeper: layered blue grid, visible covered/flag/number/hit states, short reveal feedback, restored keyboard focus. Keeps its original eight-by-eight board, ten mines, first-click protection and 54 safe squares. Does not recreate the reference 5×5 wagering game.
- Brick Breaker and Pong: beveled bricks/paddles, illuminated ball, bounded short trails and six deterministic impact specks. Existing hit tests, points, speed, physics and life counts unchanged. Inspired by the ball visual sample only, not an observed Bounce Ball game mechanic.
- Traffic Racer, Kart Racing, Drift Challenge: distinct road surface, red/white curbs, scrolling pavement and roadside trees; current camera, hit regions, scoring and simulation unchanged.
- Reef Catch: original fish graphic from 07_Sprites_And_Game_Assets/objects/tide-choir.svg, layered underwater scene, marked timing zone and brief feedback. Original ten casts, 38–62 timing range and score unchanged. The timing game is independent of Jackpot Fishing and has no wagers.
- Reduced motion disables decorative bursts, trails, reveal animation and gate pulse; meaningful movement remains necessary in the skill games.

## Verification and limits
New unit tests cover deterministic effects, bounded presentation state, visible grid-state mapping and preserved local skill controls. Full mobile/browser gameplay and reference comparison remain outstanding; these designs are independent adaptations, not claims of exact reference gameplay. Existing 72 entries and 65 local games remain unchanged. No payment, account security, database, API, build config or deployment settings changed. 
