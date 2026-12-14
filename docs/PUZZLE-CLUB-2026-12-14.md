# Aurum Play · second staging audit on 14 December 2026

> [Current payment and staging review](PAYMENT-AUDIT-2026-12-14.md) supersedes the earlier deployment and verification details below. Collection remains off.

**Production remains on hold.** This is the current operational checkpoint. It supersedes the earlier release report for the version, game modes, test counts and outstanding gates below. The two immutable protected deployments were verified before the follow-up QA and documentation commit.

| Scope | Branch and tested runtime | Protected deployment |
| --- | --- | --- |
| Player | integration/verified-arcade · 83bc7d8542107c292c5aebd80d01e3e676987e96 | [Account](https://aurum-play-9b935zl0h-goutamcrypto48-7992.vercel.app/) · [Free Arcade](https://aurum-play-9b935zl0h-goutamcrypto48-7992.vercel.app/arcade/) · [Player guide](https://aurum-play-9b935zl0h-goutamcrypto48-7992.vercel.app/guide/) |
| Staff | integration/verified-staff · 671c5aac3e7936ff8f5ec9558167ab6db6f91f85 | [Staff sign-in](https://aurum-play-14jek6mia-goutamcrypto48-7992.vercel.app/) |
| Database | aurum-play-practice-staging · xjhikjtwxucpzewlferh | 14 migrations, latest 20261214094629_cloud_puzzle_club |

Both deployments reported READY on the expected GitHub SHAs, with practice health and matching staging publishable configuration. Authorized HTTP checks passed on seven player paths and four staff paths. The Arcade document retained connect-src 'none'. The two source trees at the runtime commits differ only in vercel.json. Keep the staff-only output separate. Vercel protection remains in place. No production alias, billing, customer balances or real identities were changed. Added spend ₹0. The repository is public.

## Product changes

- There are still 60 distinct titles. Seven original account games and 53 free Arcade implementations remain available. Four of those 53 also have account puzzle modes. Count each title once. No wallet stakes or score-based purchases.
- Sign in and open Puzzles, or choose Puzzle Club from Games. Tile Shift, Maze Escape, Sokoban and Nonogram each have three levels. Tap a level to start or resume. Save progress commits the pending moves. Verify solution checks a finish. Undo applies to unsaved moves. Restart resets one board and keeps its best score. Leaving an unsaved board asks for confirmation. Rank uses the number of better personal bests by active accounts on that level, with ties sharing rank. Earn one medal for each different verified level.
- Each save replays a bounded sequence of moves against the stored board inside PostgreSQL. The client supplies the level, revision and moves. Identity, validity, score, best and rank are computed on the server. No puzzle code issues wallet, task or Compound rewards. A failed retry with the same payload and operation key can safely re-read the result. A conflicting revision returns HTTP 409 and the UI offers Load latest. Sessions, acceptance, suspension, play breaks, maintenance and staff separation are enforced by the database.
- Free Arcade remains browser-only and its transient scores stay separate. Bowling now has ten frames, spare and strike accounting, fill balls, pending scores and a frame sheet. The previous three-frame rule is retired.
- Staff Review requires an authenticated moderator or administrator with MFA. It shows seven-day activity, cumulative level completions and a CSV of aggregate puzzle data. Repeated reports appear for human review only when at least two different players have open reports about the same player in seven days. No automatic sanctions. Super administrators can pause or resume each of the four account modes from Control with a reason. The original free, standalone Arcade is independent.
- The player guide covers support, wallet status, practice terms, privacy and play breaks. Tickets show a timestamp and reply. Break reminders can be switched on and off. The signed-in modules load after authentication. A denied primary workspace read clears the client session. Older background reads cannot replace more recent foreground work.

## Evidence

| Check | Result |
| --- | --- |
| npm test | 130/130 |
| npm run verify | Passed, repeats the same application tests and confirms the archived preview byte match |
| npm run test:db | 30/30 on a disposable database including all 12 legal solutions, invalid moves, retries, role checks and report thresholds |
| CHROMIUM_PATH=/tmp/chromium npm run test:browser | 8/8 with loopback servers, simulated Auth and real isolated PostgreSQL functions. Includes two browser contexts resuming the same puzzle, CSV download and four guide widths |
| QA_FULL=1 CHROMIUM_PATH=/tmp/chromium npm run test:arcade | 58/58 including all 53 local game endings and 212 launches at widths 320, 360, 768 and 1366 |
| npm run test:concurrency | Local PostgreSQL 17.12 passed. Eight competing saves produced one accepted change and seven conflicts. Six repeated finishes recorded one result. Two simultaneous room joins filled one slot. Five valid turns and 45 duplicate rejections produced XXXOO.... with no wallet change. Cold restore recovered the board, puzzle best and ledger |
| npm run build:player and npm run build:staff | Passed independently with the existing preview configuration |
| python qa/anonymous.py | All eight unauthenticated checks including practice_club denied with 401 and SQLSTATE 42501 |
| Supabase checks | 14/14 migration SQL fingerprints matched after boundary whitespace normalization. Six static Auth and access conditions passed. Seven rollback fixtures passed |
| Hosted regression fixtures | cloud_puzzles, hub_smoke, legacy_credit_guard, multiplayer_review, approved_skill_store, staff_expansion, read_batch |

Initial rehearsal submission failed with INVALID_ARGUMENT because a local string substitution consumed PostgreSQL dollar quoting. A literal substitution preserved the SQL. The rollback rehearsal then passed before application. The first HTTP denial run timed out after the first response. The final script used three bounded workers and 40-second per-request timeouts. A mobile screenshot revealed stale overlapping feedback. Status is now in normal document flow and cleared on level selection. Browser QA was repeated.

The database migration adds only restricted puzzle tables, controls, indexes and functions. RLS is enabled and direct table access is revoked. There is no gateway activation, wallet grant or settlement route. The seven hosted fixtures used rollback-only test transactions. No verification code, staff enrollment, customer gameplay or live multiplayer was triggered.

## Measured performance

Run npm run measure with CHROMIUM_PATH set. This uses loopback Chromium, blocks external connections and service workers and sums encoded navigation and resource bodies after network idle. The comparison is within this change set, immediately before and after deferring workspace imports. At 360 × 820, player sign-in fell from 167,119 to 135,207 bytes, including JavaScript from 79,477 to 47,372 bytes. Staff sign-in fell from 94,220 to 79,110 bytes. The current guide was 38,826 bytes with no JavaScript. No overflow or page exception appeared in 12 measured cases across 360, 768 and 1366 widths. These tests do not measure a physical Android device.

The last 100-read local concurrency run took 420 ms, p50 352 ms, p95 419 ms, maximum 420 ms. Fifty sequential hosted test reads took 143.15 ms. Hosted concurrency and hosted restore are unverified.

## Open acceptance gates

1. The provider preflight showed a single confirmed identity and no provisioned staff or verified authenticator. No real OTP work was requested in this pass. Confirm redirect URLs and exercise sign-up, recovery, expiry, separate authorized staff MFA and role operations before production. Owner-run live two-player acceptance is outstanding.
2. Finish remaining design parity, localization, accessible gameplay, device testing, more complete rules for simplified titles such as Ludo, Carrom and Battleships, and longer performance and memory checks. Account persistence currently covers the four new puzzle modes plus existing server features. Other standalone games still lack synchronized progress, global controls and full multiplayer parity.
3. Staff tooling still needs broader moderation and role administration, payment dispute and duplicate alerts, and full operational acceptance. Verify backup recovery, abuse controls, data retention and policy wording. The previously reported compromised-password protection plan limitation remains unresolved.
4. The old store archive remains excluded. Live payments, UTR intake and synchronization are disabled. Independent provider receipt verification, delayed settlement, duplicate UTR protection, reversal and entitlement testing against the actual provider, compliance sign-off and legal review remain outstanding. Do not enable payments or promote this staging project.

## Recovery

For a regression use the preceding protected [player](https://aurum-play-iez0dot64-goutamcrypto48-7992.vercel.app/) and [staff](https://aurum-play-aregw5v44-goutamcrypto48-7992.vercel.app/) deployments. Verify scope and configuration and keep protection enabled. Do not repoint a production domain. Keep all 14 migrations, player saves, audit records and payment restrictions. Pause a problem puzzle through Control. To retire the RPC, use a reviewed forward migration revoking authenticated execution on both public.practice_club and aurum.club. Rehearse any data restore in a separate database and compare roles, grants, balances, requests, finished boards and puzzle bests before recovery.
