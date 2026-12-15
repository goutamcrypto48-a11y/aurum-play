# Aurum Play · 14 December 2026 · Staging handover

**Release held.** Protected player and staff previews only. Live UPI collection, settlement and production promotion are disabled. No OTP, genuine payment, user promotion or paid service was initiated. Added cost ₹0. This supersedes the open items in [the store review](UPI-REVIEW-2026-12-14.md) and [payment audit](PAYMENT-AUDIT-2026-12-14.md) where newer evidence is given here.

## Verified builds

| Branch | Tested UI revision | Protected preview |
| --- | --- | --- |
| integration/review-upi | 94a298bd620e02e677f89e1ec2d391b0f25cd199 | [Player](https://aurum-play-coqdddata-goutamcrypto48-7992.vercel.app/) · [Arcade](https://aurum-play-coqdddata-goutamcrypto48-7992.vercel.app/arcade/) |
| integration/verified-staff | de9bc5f181b026cc49e8453e1427b451c6d958f7 | [Staff](https://aurum-play-1p6ju9ya5-goutamcrypto48-7992.vercel.app/) |

Vercel reported both READY. Nine protected fetches returned HTTP 200 with expected content. Checked each root, health scope, practice mode and staging configuration, the two game modules and the staff panel. The player share opened in Chrome. Share URLs expire and must stay out of git. The trees differ only in vercel.json. The follow-up adds the offline server issuer, tests, script and documentation without changing the web bundles.

## Accounting and payment checks

- The owner store previously allowed automatic credit before review and automatic staff enrollment. A separate hosted database hold was applied after checking that transaction history was empty. Recheck confirmed one existing administrator, one configured payee, no purchases or ledger entries, no instant credit or automatic enrollment, pending-only insertion and client submission restrictions. Existing ownership and settings were retained. Automatic approval review rejected publishing the separate store SQL and regression files to its repository. Keep the applied hold in place and reconcile that repository before the next store migration. The managed database change is separate from the published application.
- server/payment-order.mjs runs only in a trusted isolated test harness. Its only client order fields are requestId and coins. It needs an independently verified Supabase session, a pinned merchant, an independent persistent 32-byte retry key and a transactional database connection. It rechecks expiry, identity, session revocation, MFA, account status and staff exclusion. Locking the player serializes order admission. A retry returns the same result even after completion. A conflicting amount fails. The provisional test limits are one pending order and five new orders per hour per player. Confirm these limits before launch. Plan key continuity before any rotation.
- Opening an order never issues coins. Existing reconciliation requires separate authenticated settlement and approval, a matching store review, unique references and a current lease. Verified refunds and reversals refer to the original purchase. The 200 whole coin minimum, free play and purchased balance isolation remain enforced. No server credential, provider endpoint, order route, checkout or timer was added to the browser. Migration 20261213184355 remains in force.
- Actual bank receipt and refund verification, merchant terms, legal acceptance, protected server configuration, real Supabase token verifier, authenticated handoff to the store, independently authorized approval signer, delayed and disputed order operations, merchant sandbox and end-to-end content delivery remain open. Neither a UTR nor a successful local fixture authorizes activation.

## Database, authentication and staff

Project xjhikjtwxucpzewlferh matched all 16 migration versions and body fingerprints. 20261214135527_staff_directory was rehearsed with rollback, applied and retested. The Staff tab allows a separate MFA-authenticated super administrator to change an existing eligible member between support, finance and moderator. The operation records the reason, target, prior role, requested role and revision. It disallows self-promotion, creating staff, granting super and updating player identities. Repeated requests are idempotent and stale revisions fail. No real account was enrolled. Two confirmed accounts, zero provisioned Aurum staff and zero verified authenticators were observed. The external store owner is separate.

Static access checks passed. The latest Supabase health report was clear. Advisors still list [RLS without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) and [leaked password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Retain default denial on private tables. Review indexes against real traffic. The password feature requires Pro or higher. No plan change. Release still requires approved staff enrollment and MFA, sign-up, confirmation, recovery, redirect allowlist, session expiry, owner-run two-account multiplayer, moderation, shutdown and support drills, rate and abuse review, retention, backup and hosted recovery verification.

## Games and interface

60 distinct playable titles include seven account games and 53 free arcade games. Four arcade games have an additional 12 account puzzle levels in total. The seven authenticated games are listed in the [catalog review](RELEASE-2026-12-14.md). A tested result includes a loss or timeout. A launch does not certify every rule or endgame.

- Local Ludo now has two seats, four pieces each, safe stars, blockades, captures, extra turns, three-six handling and exact finish.
- Carrom is a solo 24-shot challenge with a 19-piece rack, queen cover, striker penalty, baseline position, aim and power.
- Fleet Hunt supports an 8×8 solo board and a 10×10 five-ship local two-player game with hidden handovers.
- These modes are local. Full competitive rules, wider account saves, multiplayer coverage, remaining Figma artwork and screen parity, accessibility, extended memory tests and real affordable Android performance still need acceptance. Preserve the authenticated wallet and game APIs. Keep the supplied Figma browser account model and old prototypes out of deployment.

## Test evidence

| Command or check | Result |
| --- | --- |
| npm run verify including npm test | 141/141, syntax, assets, isolated endpoints and byte-identical standalone rebuild |
| npm run build:player and npm run build:staff | Passed |
| npm run test:db | 47/47 in disposable PostgreSQL, including three new order tests |
| npm run test:browser | 10/10 in isolated browser sessions |
| QA_FULL=1 npm run test:arcade | 59/59, 212 launches across 320, 360, 768 and 1366 px, offline recovery and private board handover |
| npm run test:concurrency | Local PostgreSQL, 14 identical opens created one pending order, 10 competing new orders held, 16 deliveries posted one purchase, 12 returns posted one refund, 45 duplicate moves denied, cold restore passed |
| Hosted SQL | Nine rollback fixtures, read-only auth readiness with six checks, 16/16 migration matches |
| python qa/anonymous.py | 10/10 anonymous requests returned 401 including staff_access |
| Separate store QA | 4/4 disposable tests for hold, history, authenticated review and signed cross-check |
| Supplied code.zip | Frozen pnpm install, tsc --noEmit and Vite production build passed. Loopback Chromium loaded four widths with no script errors or broken images. Original layout overflowed at 320 and 360 px. Vite warned about large chunks. |

Use pinned QA dependencies, CHROMIUM_PATH and disposable PostgreSQL binaries via PGBIN. The first new order replay fixture failed with “Unverified payment evidence” because its synthetic evidence omitted order creation time. It now reads the persisted timestamp. No verifier was weakened. npm warned about the environment's http-proxy option.

### Measurements

npm run measure on local Chromium at 360 px compared the previous and current integrated builds. Sign-in rose from 136,691 to 137,303 bytes. Staff sign-in rose from 80,594 to 81,206. Arcade rose from 163,231 to 163,994 with unchanged initial JavaScript of 39,755 bytes. The guide stayed at 39,345 with no JavaScript. All 12 integrated views across 360, 768 and 1366 had no overflow or page exceptions. The source Figma build loaded 740,709 bytes at 360 px. These are different pages. Local 100-read concurrency took 780 ms with p50 630 ms and p95 767 ms during parallel QA. Fifty serial hosted reads in the rollback fixture took 148.40 ms. These figures do not predict production capacity.

## Recovery

Use the previous protected [player](https://aurum-play-r6ji5j38d-goutamcrypto48-7992.vercel.app/) at 301f0f6275cad65bc36ec097d209e4513b7ab1b5 and [staff](https://aurum-play-7cx4d0efq-goutamcrypto48-7992.vercel.app/) at 24f9b6cba8a393b5d83b46ccbc1cf50f593c59f6 if needed. Recheck scope and configuration. Keep deployment protection, store holds, all migrations and ledger history. To suspend directory access, rehearse a forward migration revoking authenticated execution on both staff_access functions. Keep staff revisions and audit events. Restore into isolation first, compare migration bodies, grants, roles, order references, balances and audit totals before recovery. Never restore automatic enrollment or UTR-only credit.
