# Aurum Play · Game and payment review · 14 December 2026

**Protected staging only.** Production promotion, UPI collection and wallet synchronization remain disabled. No real account, OTP, transfer, external subscription or billing change. Added spend ₹0. No customer data backup was requested or made. Live two-account multiplayer acceptance belongs to the owner.

## Web builds

| Scope | Branch | Runtime commit | Protected site |
| --- | --- | --- | --- |
| Player | integration/review-upi | 28f6e8665863bd38a4379ece84cfa673b24b7710 | [Player hub](https://aurum-play-ca8zuzn7b-goutamcrypto48-7992.vercel.app/) · [Game catalog](https://aurum-play-ca8zuzn7b-goutamcrypto48-7992.vercel.app/arcade/) |
| Staff | integration/verified-staff | a0c756e1a81a989e59510842e94c8396b5930c04 | [Staff console](https://aurum-play-493bt1s5x-goutamcrypto48-7992.vercel.app/) |

The follow-up documentation commit preserves these bundles. Do not commit temporary share parameters or secrets. See the [previous checkpoint](STAFF-AND-GAMES-2026-12-14.md) for payment boundaries and open release gates.

## What changed

- All 60 catalog covers decoded in Chromium. Seven games use account APIs and 53 launch in Free Arcade. The account gallery keeps square studio images intact and the solo arena uses a separate landscape cover. The mobile arcade shows a title image, a Rules control and extra guidance. Canvas games show their own artwork before starting. Opening rules pauses real-time play. Unavailable artwork retries once and can recover when connectivity returns.
- The jigsaw previously repeated the upper-left fragment across the board because the shared button background overrode each piece position. All 12 background positions now differ. Chess uses contrasting pieces, text rendering and accessible square names. Ludo uses equal-size board rows. These local modes have distinct simplifications described in the previous report. The gallery count does not imply online saves or full tournament rules for every game.
- Under Puzzles, Sudoku, Jigsaw Puzzle, Word Search and Crossword join Tile Shift, Maze Escape, Sokoban and Nonogram. Each has three account levels. Use Save progress, then select the same account level on the next device. Use Verify solution to submit a finished board. One-off Free Arcade rounds do not migrate. The database replays moves, checks owner, revision, fixed clues, completion and pause state, and keeps rankings independent of all balances. The existing API still returns 12 levels to older player builds. Updated clients request trail version 2 and get 24.
- On Supabase staging xjhikjtwxucpzewlferh, 20261214141900_expand_puzzle_trail was rehearsed in a rollback transaction, installed and retested. All 17 versions and normalized SQL fingerprints matched. The post-install rollback fixture resumed Sudoku, verified the solution and detected no wallet change. Six auth preflight checks passed. The preflight reported two confirmed accounts, zero staff records and zero verified MFA factors. No automatic promotion is allowed.

## First staff account

The owner creates a separate identity in [Supabase Authentication → Users](https://supabase.com/dashboard/project/xjhikjtwxucpzewlferh/auth/users) using Add user → Create new user. Use an owner-controlled address and a unique password. Leave automatic confirmation off and complete genuine email verification. Do not use the player signup or an existing player identity. Never send the password or authenticator material through chat.

A trusted operator must check the confirmed identity and explicit owner designation, ensure the user has no player record, then provision the initial staff role with an audit record. Merely registering does not grant staff privileges. No account was provisioned here. Existing administrators can manage only eligible non-administrator staff. Sign in at the staff preview. Select Show setup key, add a time-based entry to the owner's authenticator, hide the key and enter the current code on that page. The app clears the setup material on success and logout. Verify actual MFA, role isolation and revocation before launch.

## UPI status and statement comparison

The identified store has only a UPI ID and UTR flow. It has no independent settlement API. Keep the disconnected payment migration, separate store hold and the previous review restrictions intact. There is no public checkout, manual balance edit or automatic UTR approval. The separate store repository hold update remains unpublished as described in the prior report.

Authorized finance staff can open Payments → Orders → Compare receiver statement on a page with order rows. This local aid only compares a normalized receiver-side CSV with the current page of database orders. It never uploads the file, posts ledger entries or verifies a bank signature. The file must have the following exact header.

```csv
order_id,utr,amount_inr,direction,status,at
```

Use the original order ID carried by the payment, a 12-digit UTR, decimal INR with exactly two places, CR or DR, POSTED, PENDING, REVERSED or FAILED and a UTC ISO timestamp with milliseconds. Omit all personal and account data. Files are limited to 512 KiB and 2,000 records. Unmatched orders, duplicate references within the file, contradictory rows, unposted payments, debits, reversals, incorrect timing and amount mismatches cannot be treated as receipts. A bank export lacking the original order ID cannot be safely joined by amount alone. An apparent match remains unverified. The original approval, entitlement, provider and legal conditions still apply. A trusted receipt source, order binding, distinct authorized approval and real refund testing remain outstanding.

## Reproducible checks

| Check | Result |
| --- | --- |
| npm run verify including npm test | 155/155 and standalone integrity passed |
| npm run build:player and npm run build:staff | Passed |
| npm run test:db | 49/49 disposable database tests |
| QA_CAPTURE=1 npm run test:browser | 11/11 isolated browser flows including synthetic first MFA enrollment and statement masking |
| QA_FULL=1 npm run test:arcade | 59/59 and 212 local launches at 320, 360, 768 and 1366 pixels |
| npm run test:concurrency | Disposable PostgreSQL passed including stale saves, 14 repeated opens, 16 deliveries, 12 returns and cold restore of synthetic data |
| python qa/anonymous.py | 10/10 expected HTTP 401 responses |
| npm run measure | 12 local layout samples without horizontal overflow or script errors |

At 360 px the sign-in page rose from 137,303 to 139,316 bytes and the arcade from 163,994 to 175,299 bytes including the extra guidance and visuals. Initial arcade JS rose from 39,755 to 47,675 bytes. Staff sign-in measured 82,175 bytes. The 100-read local run took 490 ms with p50 411 ms and p95 479 ms. These figures cover loopback Chromium and disposable PostgreSQL. Real Android memory, sustained play and a production workload remain unverified.

The initial MFA test looked for a path missing the RPC segment and failed its request-order assertion. The corrected test checks the complete endpoint and only one eligibility lookup. The first combined hosted rehearsal returned INVALID_ARGUMENT. Isolated rollback DDL and a compact combined rehearsal passed before installation. SQL comparison trims outer whitespace to account for trailing line breaks. No grants or checks were relaxed. npm warned about the environment http-proxy option.

## Recovery

Use the preceding protected [player build](https://aurum-play-p6j901t9j-goutamcrypto48-7992.vercel.app/) at a02b7e57394daf12101ecae1373e8f3b63717134 or [staff build](https://aurum-play-ayuymvjr3-goutamcrypto48-7992.vercel.app/) at 2721f3d27297b236fe2b94566f49f8124bd8ce49. Verify practice scope and Supabase origin. Leave migration 17 and all player saves in place. If necessary pause the affected club game using authorized Control. Keep payment collection off and audit events intact.
