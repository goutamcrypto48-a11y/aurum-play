# Arcade Club · system design note

> [14 December 2026 staging status and recovery](RELEASE-2026-12-14.md) · Use the protected player and staff builds. The current branch has 13 staging migrations. Live payments and production remain disabled. Treat earlier counts, hosting statements and references to retired features below as historical. The gallery now includes 53 free local games and seven account routes. Arcade scores stay in memory.

## Intent
Make Aurum Play feel like a real arcade rather than a form-based dashboard. Keep the established ivory/champagne shell, use distinct game worlds, maintain a clear path back to accounts and classic games.

## Scope and dependencies
The new arcade is a client-only module in account-staging/arcade. The existing route allowlist and player build own its publication. It does not call Supabase, modify the ledger, award wallet points, charge players, or use external game services. Account and classic modules remain independent.

## Gameplay
- Memory Match: six pairs, two open at a time.
- 2048 Merge: directional merges, one merge per tile per move, seeded undo and restart.
- Tile Shift: legal slide scrambling from a solved board, undo and restart.
- Four in a Row: local two-player, gravity, four contiguous discs.
- Signal Sequence: labelled pattern playback and repetition.
- Quick Reflex: wait for the readiness signal, measure response.
- Target Dash: twenty targets, separate elapsed time and misses.
- Word Twist: shuffled English word, optional hint, retry or skip.

## UX and accessibility
Search, category navigation, large touch targets, keyboard arrow controls for Merge, labelled controls, reduced-motion media query, optional sound. Timers cancel on navigation/restart. Personal best scores are local and have no cash value. Test narrow, tablet and desktop layouts and every restart/undo path.

## Verification and release
Pure rule checks, route isolation, existing npm verify and player build. Real device interaction and visual checks are separate acceptance gates. Preview first; preserve production domain protection until final Auth acceptance. The uploaded design-system guide refers to additional phase/lens files that were not supplied; this note is an implementation-oriented design record rather than a claim that the full collaborative GDD workflow was completed.
