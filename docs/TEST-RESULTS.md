# Evidence • 13 December 2026

> [Latest protected staging and recovery](PAYMENT-AUDIT-2026-12-14.md) · 15 migrations, protected payment history and offline reconciliation tests. Production and live payment processing remain on hold. Earlier versions and counts below are historical.

- npm run verify on 09e8e99 passed 61 tests and rebuilt the 2,198,157-byte standalone file byte for byte.
- npm ci --prefix qa followed by npm run test:db runs a disposable PGlite PostgreSQL database with fixture auth users, sessions and claims. Eight scenarios passed plus archived practice_profile_isolation.sql. Covered all six solo result paths, two-player match and invite, replay, isolation, finance transitions, staff permissions, 3% daily compounding to 10,927.27, exclusion, rate and ledger consistency. Single connection, synthetic dates and simulated Auth. No live provider verification.
- npm audit in qa reported zero vulnerabilities. GitHub workflow is manual and no run was found for the starting head. No dispatch or free quota verification available through the connected tools.
- Staging versions 20261213073719 and 20261213073858 applied. The anonymous profile restriction originally returned a permission error. Fixed the handler and reran both SQL fixtures successfully, including zero persisted profiles. Advisors reported only INFO for 16 private tables without direct policies and 8 unused indexes. Local suite now has nine passing database scenarios, including demo isolation and MFA.
- Current client checkpoint passed npm run verify (65), npm run test:db (9), npm run test:browser (2), syntax checks and both static builds. Chromium checked 360, 375, 768 and 1366 pixel widths for horizontal overflow. Simulated signup, OTP and recovery, two independent player contexts, staff MFA simulation, six solo games, two-player tic-tac-toe, invitation, top-up, Compound, completed review, controlled demo, logout and browser error assertions. Browser transport maps fixture identities to real local PostgreSQL RPCs.
- Staging Auth settings returned email enabled, signup enabled, automatic confirmation off. Anonymous requests to practice_profiles, practice_room_action, practice_hub, practice_demo and staff_hub returned 401 with SQLSTATE 42501.
- Activity checkpoint passed 65 tests in npm run verify, 10 PostgreSQL scenarios, 2 browser flows and both builds. Tested rematch and device views. The fixture smoke test runs before tests that change the default task. QA dependency audit returned zero vulnerabilities.
- Local PostgreSQL 17.11, 100 warm simultaneous dashboard reads, one fixture account, 214 ms total, 161 ms median, 212 ms p95. Twelve concurrent enrollments, twelve identical allocations, ten rounds, ten competing holds. One welcome, allocation, reward and hold persisted. A stopped database copy booted separately and matched player, ledger and requests. No hosted restore performance inferred.
- Staging transaction tested two synthetic users and a synthetic finance identity, full invitation and match, standings, denied cross-player cancellation and rejection refund. 50 serial reads in 28.29 ms in the final staging run. Advisors showed INFO only for private RLS tables and unused indexes. No real Auth sessions tested.
- Latest checkpoint 20261213075534 passed 65 standard tests, 12 database scenarios and 3 browser flows. Added six hidden-pick multiplayer scenarios within the challenges suite, queue pairing, spectator consent/revocation, browser private draw, grant, rejection and release, support text escaping at 390px and staff desktop review. Browser sessions use fixture identities. Static builds and syntax checks passed. Separate 100 warm connection rerun completed in 106 ms total with 106 ms p95 on a local disposable database. Cold restore passed again.
- Rehearsed and applied private challenges, then verified all six staging migration bodies against local files after normalization. Two-player fixture rerun tested a sealed pick and draw, tic-tac-toe and request review. 50 serial SQL reads in 27.77 ms. Zero users, staff, challenges or ledger rows after rollback. Both new activity and challenge endpoints returned 401 / 42501 to anonymous requests. Advisors only INFO for 19 private RLS tables without direct policies and 8 unused indexes. CI was not dispatched.
- Email access update passed 66 standard, 12 database and 4 Chromium tests. Simulated link exchange checked the S256 proof, same-origin redirect, query cleanup, reset password mismatch and replay denial. Both static builds passed. No emails sent.
- Player experience checkpoint passed npm run verify (70), test:db (12) and test:browser (4), plus separate static builds. Checked 360px lobby, number selection and Compound preview. The browser moved 1,000 from a 9,800-point balance and verified +30 after play. The 25% shortcut previewed 2,450. Tested rounding at half a hundredth and exclusion of sandbox/promotional balances. The separate 100-connection PostgreSQL run took 174 ms with a 173 ms p95 locally. Cold restore passed. See [mobile screenshots](screens/README.md).

## Live practice after 10a53e0

- npm run verify 70 passed. Both clients built. npm audit --prefix qa returned zero findings.
- npm run test:db 17 passed. npm run test:browser 5 passed including mock socket delivery with no manual refresh and refusal to enroll unassigned staff. Browser transport and claims are simulated.
- Local PostgreSQL concurrency 100 reads, p50 116 ms and p95 138 ms, plus a cold restore and duplicate write tests. Timings are local.
- Rehearsed live_practice on isolated staging in a rollback transaction. After applying once, multiplayer_review.sql passed again with 50 sequential reads in 27.13 ms. Confirmed zero auth users, zero staff and zero counters afterwards and one publication entry. Advisors returned informational findings for unused indexes and RLS without a policy. Private tables deny direct client access.

## Daily Cup after d2dbde5

npm run verify 70 passed including byte-identical archived runtime. npm run test:db 20 passed including new variants against game-rules.js, tied ranking, timeout, forged score rejection and replay. npm run test:browser 5 passed with profile insert/update, isolation, colour and 5D choices, More menu and a perfect tournament entry. Separate builds passed. Local PostgreSQL 100 reads p50 103 ms, p95 125 ms and successful cold restore. Rehearsal and post-apply rollback test passed on staging including counters, staff notification isolation and rejection of a falsified tournament score. Post-apply 50 serial reads took 33.41 ms inside the database. No Auth, staff or signal fixtures remained. Only informational advisor results. See screens/README.md.

## Timed practice after a1d02c3

- npm run verify 73 passed. Both builds and module syntax checks passed. Client coverage includes 17 timer choices, a blocked WebSocket, heartbeat loss, stale messages and stop on sign-out.
- npm run test:db 22 passed. npm run test:browser 5 passed. Tested a locked choice, restored countdown, early and duplicate reveal, cancellation, refusal of cross-user access and the correct server pick. Browser timer test advanced a disposable database timestamp. No external messages or account changes.
- PostgreSQL 17 concurrency and cold restore passed. Local 100 reads in 135 ms wall time, p50 102 ms, p95 132 ms. These timings are not hosted measurements.
- Isolated staging read_batch.sql ran four times with 25 reads each. Durations ranged from 23 to 53 ms per batch inside PostgreSQL. Server timestamps did not overlap. No users, players or ledger entries persisted. The ninth migration passed the expanded rollback scenario before and after application. The post-apply 50 serial reads took 56.65 ms. Zero Auth users, staff or signal fixtures remained. Advisor results were informational only.
- python3 qa/anonymous.py confirmed HTTP 401 with permission denial 42501 on the actual player, Cup, notification, staff eligibility and staff hub endpoints. Live email, authenticator, signed-in subscriptions and physical devices remain unverified. The manual GitHub workflow was not dispatched.

## Independent live staging checks after c657536

- The committed read-only auth readiness query returned true for expected RPC presence, invoker/security execution model, RLS coverage, anonymous table access denial and private-schema direct access denial.
- The real staging SQL smoke fixture returned hub-ok and rolled back.
- The full multiplayer review fixture passed and rolled back; 50 sequential practice_hub reads took 59.11 ms inside PostgreSQL.
- The staging read batch passed; 25 sequential reads took 25.15 ms. This batch is sequential, not a concurrent load test.
- The profile isolation fixture reported zero persisted profiles.
- A follow-up count check found zero auth users, identities, players, staff, ledger rows, requests, challenges, social rooms, profiles, signals and Auth audit events in the last 24 hours.
- Supabase warning-level issue checks returned no findings. Performance advisors reported ten unused indexes at INFO level only. No indexes were removed.
- GitHub main tree was checked recursively. PR #1 is merged and all original V3 modules/assets, editable source, player/staff clients, migrations, templates and QA files are present. The current main commit is c65753695d2aab611f0b048deb2903e2a6a55729.
- No GitHub status checks or manual workflow run were returned for this commit. The workflow is manual-only and no dispatch was available.
- These SQL checks do not verify SMTP delivery, signup, recovery, real MFA, two-device Realtime, mobile visual behavior, hosted concurrency/restore or deployment.
