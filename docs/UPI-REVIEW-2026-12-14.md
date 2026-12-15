# Aurum Play and the owner's UPI store · 14 December 2026

Live payments are **off**. This server integration is isolated on integration/review-upi, based on 4256576737f9a16b2e3ef95484a49fa36ea26ab0. The owner's corresponding store changes are on integration/aurum-review-upi. Neither default branch was changed. Keep the existing protected [player and staff previews](PAYMENT-AUDIT-2026-12-14.md) for UI review.

## Verification path

The supplied store still has an instant-credit path on unverified UTRs. In the isolated copy its first unchecked purchase reported credited before any review. Its existing GET feed has no trusted receipt or independent approval and must never be applied to a game wallet. The public store address supplied in the archive returned HTTP 403 on two browser loads here. Its publication and merchant configuration could not be verified.

The new server client uses a POST cross-check **after** validating the independent receipt and approval signatures and matching the order. The approval ID must correspond to the store purchase ID. The store checks a fresh, authenticated challenge before reading one reviewed purchase. The response authenticates the player, whole amount and reference along with the merchant, order, purchase ID, nonce and timestamp. No raw UTR, player ID or key crosses that request or response. The HTTP client disallows redirects and uses a fixed endpoint. Only the approval match is returned. The legacy GET is excluded. A missing review defers credit. Missing evidence, invalid responses, replayed responses and network failures cannot issue coins. The same deadline covers all three checks. The original database lease check and uniqueness constraints still protect posting.

The new exchange is only a corroborating check. The store secret cannot attest bank settlement. A real provider integration, an authenticated order handoff and a separately authorized approval signer are still required. The offline fixture identities, ephemeral keys and signatures are test-only. Never grant the database owner connection to the browser, expose direct payment writes, reuse the sync key, install a fallback that always approves, or use a caller-supplied verification URL.

## Results

- npm run verify passed with 138 application tests and the byte comparison.
- npm run test:db passed 43 of 43 disposable tests. The store adapter also rejects the old entries response, missing or shared key material, mismatched amounts, delayed replies and invalid challenges.
- npm run test:concurrency passed locally, including 16 deliveries of one purchase, one reference across two accounts and 12 refund attempts.
- In the store review checkout, run AURUM_ROOT=/absolute/path/to/aurum-play node --test qa/aurum-review.test.mjs under Node 24 with the game's QA dependencies installed. Both tests passed. Two isolated PostgreSQL databases used six original store and 15 game migrations. One of ten synthetic orders credited 200 test coins. The other nine covered unchecked, rejected, player, amount or reference mismatch, replay, missing bank evidence, missing approval and downtime. The test connects the store handler directly to the client transport in memory. The store helper passed a strict TypeScript check. The full hosted store build and actual HTTP exchange remain unverified.
- Staging still had 15 migrations, zero payment orders, receipts and purchased ledger entries, and no staff identity at preflight. No real transaction, OTP, new credential, live schema change or new paid service. Added spend ₹0.

## Before any live rollout

1. Confirm the owner's acquiring bank or merchant provider and its official settlement-status and refund evidence. Verify merchant ownership, permitted use, fees and policy requirements. Adapt and independently test provider signatures and order references in its sandbox. Establish an authorized approval process and separate staff MFA.
2. In the existing store project retire provisional credits, device fallback and client-selected player binding. Require a server-issued order, protect owner enrollment, preserve prior balances and audit all corrections. The store's managed schema and live settings are unchanged. Do not publish the old QR form as a workaround.
3. Verify the published store origin, protected server secrets, timeout and replay behavior, entitlement delivery, negative states and returns with the actual provider. No scheduler, live signing, payment link or checkout is enabled in this branch. Keep the database activation guard until separate release approval.
4. For rollback, leave both review branches unmerged and retain the previous protected deployments. There is no database rollback for this change. Preserve all 15 game migrations and all wallet and audit history.
