# Aurum Play payment and Supabase checkpoint · 14 December 2026

**Protected staging only. Collection, provider sync and production release remain disabled.** No OTP was sent, no paid service was added, no real UPI payment was requested or taken. Added cost ₹0. This report updates the [game and account review](PUZZLE-CLUB-2026-12-14.md).

## Verified builds

| Component | Preview and branch | Runtime SHA |
| --- | --- | --- |
| Player | [Wallet and games](https://aurum-play-l6uezjot2-goutamcrypto48-7992.vercel.app/) · integration/verified-arcade | e379c468d99748fb5ba541649cd8b3e579ea166f |
| Admin | [Staff sign-in](https://aurum-play-a4f710z83-goutamcrypto48-7992.vercel.app/) · integration/verified-staff | a08073d108076cc3de34b7f6beafedd2ca0368df |
| Supabase | aurum-play-practice-staging · xjhikjtwxucpzewlferh | 15 of 15 migrations match through 20261214101907_payment_evidence |

Both runtime deployments reported READY at the listed commits. Authorized reads returned HTTP 200 on /, /health.json, /config.json, /payments.mjs and /panel.mjs for each build. The scope, practice mode, staging origin and publishable configuration matched the local outputs. Anonymous health requests redirected to vercel.com with HTTP 302. Protection stays on. The follow-up change contains this handover, an offline refund importer and its regression test. Neither the importer nor the signing fixtures are shipped by the static builds.

## What changed

- Open Wallet → Coin packs and payment history. The amount selector uses the supplied store's ₹1 estimate, 200 to 100,000 whole coins. It creates no order and accepts no UTR. Review pending, approved, rejected, failed, refunded and reversed orders or fixed-price skill access. History has manual refresh, status filters and 25 rows per page. Wallet retains its 30-second tab refresh throttle. The existing optional arithmetic access costs one purchased coin at start regardless of score. All free modes remain available. No purchased balance enters practice, promotions, Compound, rooms or predictions.
- Staff Payments requires a separate finance or super identity with AAL2. It shows counts, delayed approvals, duplicates, review alerts, order versus ledger differences, linked returns, usage and CSV export. Reports read internal records. No staff action can approve a purchase here.
- Supabase migration 15 adds private orders, immutable receipts and events, protected fixed-price debits and an authenticated history RPC. Direct table access and client payment writers remain revoked. The original 20261213184355 disconnected store guard remains in force. The legacy apply path cannot add a ledger entry without matching receipt evidence. Server-side order ownership, merchant, whole amount in INR paise, unique settlement, receipt, approval and keyed UTR digest are checked. Exact replays return the original accounting effect. Returns reference one full original purchase. Unsupported partial or unlinked refunds fail.
- The offline reference in server/payment-proof.mjs authenticates separate Ed25519 receipt and approval packets, binds the approval to the receipt hash and original account, and sends only a keyed UTR digest to SQL. SQL checks normalized bindings and uniqueness. It relies on the privileged caller to authenticate the provider. Do not grant these functions to app roles or expose a generic SQL writer.
- server/payment-reconciliation.mjs has no network client, credentials, schedule or public endpoint. A test adapter checks both evidence sources under a timeout. Claims are limited to 20 per batch and one batch per 30 seconds with increasing retry intervals and review after 12 attempts. Missing evidence stays pending. Timeouts and stale responses cannot post credit. The return importer resolves the original purchase from the database and can safely retry the exact signed pair after a lost response. These are isolated reference implementations.

## Evidence

| Command or check | Result |
| --- | --- |
| npm test | 138/138 |
| npm run verify | Passed including the same 138 tests, customer checks, build and archived preview byte comparison |
| npm run build:player and npm run build:staff | Both passed |
| npm run test:db | 41/41 on disposable PostgreSQL, including 11 payment cases in qa/payments.test.mjs |
| npm run test:browser | 9/9 loopback Chromium with isolated database and simulated Auth, including wallet outages, session expiry, payment status, two account contexts, finance reports and CSV |
| QA_FULL=1 npm run test:arcade | 58/58 including 60 cover decodes, 53 local result paths and 212 launches at widths 320, 360, 768 and 1366 |
| npm run test:concurrency | Local PostgreSQL passed. 16 deliveries produced one credit. Two accounts shared one UTR in the test and only one succeeded. 12 returns produced one debit. Concurrent saves, rooms, task claims, wallet separation and cold restore passed |
| python qa/anonymous.py | 9/9 denied with 401 and SQLSTATE 42501 including practice_payments |
| Hosted rollback SQL | 8/8 passed. payment_evidence, approved_skill_store, cloud_puzzles, hub_smoke, legacy_credit_guard, multiplayer_review, staff_expansion and read_batch |
| Hosted auth_readiness | Six static checks passed including RPC grants, RLS, private table isolation and disabled demo |
| After rollback | Store inactive. Zero orders, receipts, payment events, purchased ledger entries and paid skill sessions |

Set CHROMIUM_PATH to the local Chromium binary for browser checks. Use disposable databases for write tests. During initial rehearsal the store fixture raised “Purchase credit failed” and subsequent checks saw “current transaction is aborted”. Reading a stable balance in the posting statement used an older snapshot. Splitting the assertion into a new statement fixed it. An edit-denial fixture used an absent timestamp column and now targets the receipt ID. No grant was relaxed. npm warned about the environment's http-proxy configuration.

At 360 px, loopback npm run measure recorded player sign-in at 136,691 bytes versus 135,207 previously, including 48,337 JavaScript bytes versus 47,372. Staff sign-in was 80,594 bytes versus 79,110. Payments loads on demand. All 12 measured combinations at 360, 768 and 1366 had no overflow or script error. The final 100-read local concurrency run took 335 ms, p50 264 ms, p95 330 ms and maximum 333 ms. Fifty sequential hosted fixture reads took 159.86 ms. These are test environment measurements.

## Remaining gates

1. The v2 archive was based on 0e255b3. Its proposed feed issues value immediately on a reference, with later clawbacks and insufficient original-purchase information. It cannot establish settlement. The supplied store page returned HTTP 403 here. The independent merchant receipt, approval, refund and reconciliation protocol has not been confirmed with the provider. No private key or gateway credential belongs in chat, application bundles or Git. Before considering collection, independently validate the provider's authenticated sandbox, merchant and key ownership, replay and rotation rules, delayed and final negative events, refund identifiers, entitlement delivery, provider terms, fees and legal requirements. Rehearse recovery from an ambiguous commit. Keep collection disabled until these checks and a separate release review pass.
2. The live email and recovery redirects, separate staff enrollment and MFA, owner-run live multiplayer and hosted recovery still require acceptance. No real staff workflow was exercised. Review retention, abuse controls and operational backups. Health advisors were clear. Security advisors reported 34 RLS tables without policies and a leaked-password warning. Direct table access is intentionally closed under the RPC model. [Supabase password security](https://supabase.com/docs/guides/auth/password-security) lists leaked-password checking on Pro and above. No plan change. Performance advisors flagged 17 unused indexes. Preserve integrity and low-traffic indexes until representative workloads are available.
3. There are 60 playable implementations, seven account games and 53 standalone games. Four standalone titles also have 12 account puzzle levels between them. Ludo, Carrom and Battleships still use simplified rules. Wider account saves, full multiplayer coverage, device and accessibility tests, remaining design parity, staff role management and dispute workflows are outstanding. The earlier game report lists the detailed scope.

## Recovery

Return to the previous protected [player](https://aurum-play-9b935zl0h-goutamcrypto48-7992.vercel.app/) and [staff](https://aurum-play-14jek6mia-goutamcrypto48-7992.vercel.app/) builds if needed. Confirm role, practice health and Supabase configuration before use. Do not change a production alias. Keep migration 15 and the store lock. If history access needs to be withdrawn, use a reviewed forward migration to revoke authenticated execution on public.practice_payments and aurum.payment_history together. Preserve all order, receipt, debit, settlement and audit records. Restore only into an isolated database first and compare ownership, grants, order totals, full reversals, balances and duplicate protections. Rerun the rollback fixtures and client tests before reinstatement.
