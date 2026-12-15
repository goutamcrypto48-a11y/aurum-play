# Aurum Play UPI checkout

## Direct UPI with post-payment review

This is the requested checkout for Aurum Play. The direct merchant mode runs on the existing Aurum database. It has no aggregator, bank webhook, or separate Lovable account requirement. The earlier signed receipt path is isolated from direct orders. The operative status is **collection off**. The owner requires a separate staff account and verified MFA before activation. No recipient or key is committed.

### Player flow

- Use Wallet → Buy Coins (UPI QR) or the arcade wallet link. A signed-out player must authenticate before ordering. While collection is off, the button opens the pack picker and review page with no payment destination.
- A permitted order is bound to the active player and the merchant snapshot. One pending native order can be resumed. Submit the 12-digit UTR on that order. The separate Report UTR screen handles older transfers without an order and cannot issue coins.
- Eligible users receive a provisional credit immediately on reference submission. The UI distinguishes it from receipt confirmation. A credible-looking number can be false. A pending claim can also prevent a later legitimate claim to the same reference. Resolve conflicts against the receiving statement.
- The store sync call reads the existing ledger only for the player code resolved from the authenticated session. An arbitrary account UUID or another player's code fails. Provisional balances can fund fixed-price skill content only. They cannot be wagered, withdrawn, transferred, or compounded.

### Merchant review

After staff provisioning, MFA and restoration of the protected staff interface, open Payments → Orders. Match the player, amount, order, recipient and UTR to the receiving statement. The queue displays the last four digits. Confirmation requires the full matching UTR from the statement. Do not paste full references into notes.

- **Confirm received payment** retains the advance or posts a deferred credit once.
- **Reject UTR** reverses the advance against the original order. **Revoke credited coins** reverses an already confirmed credit.
- Rejected or revoked accounts receive no instant credit on subsequent claims. Manual confirmation is still possible. If the advance was spent, a shortfall is carried into future purchased balances. Other point ledgers remain untouched.
- The review_coin_purchase RPC requires a separate finance or super role at AAL2. Review events, reasons and compensating entries are append-only. The older provider ledger receives no fabricated receipts. A reversal of coins does not send a bank refund.

### Current release conditions

The switch requires an explicitly enabled merchant and a separate confirmed, unbanned super or finance identity with a verified TOTP factor. Losing all eligible reviewers closes new checkout. Existing orders remain available for reporting and review. The code never turns collection on merely because staff was enrolled. The staff build is paused. Follow [first staff provisioning](PLAYER-AND-ORDER-REVIEW-2026-12-14.md) before resuming the console. Confirm the exact public recipient ID and payee name directly with the owner before routing any funds. Production and a real payment are unverified.

For rollback, keep collection disabled, restore the previous protected UI and preserve direct_events, references, decisions and order bindings. Any pending real claims must be audited before a provider or recipient change.

## Earlier signed-receipt flow

The remainder describes the isolated provider mode only. Its proof requirements do not apply to direct merchant review.

On the protected player preview, open Wallet → Buy Coins (UPI QR). Select 200, 500, 1,000 or 2,000 coins or enter 200–100,000 whole coins at ₹1 per coin. Review UPI order checks availability and resumes any existing UPI order for the authenticated player. New collection is off in staging. No payee, payment link or QR is shown there. Report UTR remains available for earlier transfers. A report cannot issue coins.

This port uses the checkout rules and flow in [GameCoin Gateway cd4334a](https://github.com/goutamcrypto48-a11y/gamecoin-gateway/tree/cd4334ab8fb00958c7f16989146c62b680d76981), specifically src/lib/coins.ts and src/routes/index.tsx. The Lovable copy of the game uses a different database, a derived wallet identifier and a transaction feed with no independently verifiable receipt. Copying that feed into the game would allow an unconfirmed transaction to appear as a purchase. No accounts, credentials, merchant configuration or transaction rows were copied.

### Provider order lifecycle

1. The authenticated practice_upi RPC resolves the player through the existing session. The client never chooses the wallet owner, price, recipient or approval status. A private merchant configuration and the existing store_ready gate must both permit checkout.
2. Opening a permitted checkout creates or resumes one pending native UPI order for the player. A snapshot of the payee is recorded. A changed payee stops new payment links for that order. The app renders the QR locally from the same URI as the UPI button. The transaction reference is the order UUID without hyphens. No QR image is requested from a third party.
3. The player enters one 12-digit UTR. The server stores its keyed digest in order_references and schedules verification. There is no balance change. Repeating the same submission is safe. An unpaid order may be cancelled before submission. A submitted order has no payment link. A closed checkout can still accept a reference for an already opened order.
4. The trusted worker in server/upi-reconciliation.mjs uses the existing bounded, leased reconciliation process. Receipt and approval lookups must deliver separate signed records for the same order. The worker checks the authenticated player, merchant, amount and exact reference before payment_post. The database also enforces the reference for a native UPI purchase. Refunds and reversals follow the existing original-purchase contract.
5. Refresh status retrieves the current order. Final decisions are in payment history. Approved credits are fixed-price skill entitlements. Wagering, cash conversion, transfer to practice points and compound rewards remain unavailable.

### Provider dependencies

The staging project has no merchant configuration and no live receipt or approval lookup. The Lovable UPI ID and a typed reference cannot establish incoming settlement. The QR and purchase paths have only been exercised with disposable data. Before collecting funds, bind the verified recipient account, merchant, and server-only digest key to the independent receiving-side and approval sources. Validate signed delivery, duplicate settlements, mismatched references, timeouts, entitlement delivery and returns with the actual provider agreement and release requirements. Complete staff MFA and controlled end-to-end acceptance. Never place credentials or UTRs in a build, URL, support transcript or source file.

The shared readiness check does not supply any receipt or approval data. Keep the legacy store feed disconnected. The player read path only accepts an enabled store with the empty native destination. The reconciler has no public endpoint or active scheduler. Do not run multiple uncoordinated processors on the same payment queue.

## Rehearsal and rollback

Run npm run verify, npm run build:player, npm run build:staff, npm run test:db, npm run test:browser and npm run test:concurrency in the pinned test environment. Run python qa/anonymous.py against the staging player build. The QR encoder is the ES library build of qrcode 1.5.4 core and dijkstrajs 1.0.3 from the provided frontend dependency tree using Vite 8.1.7. The licenses are included in the lazy module. No remote QR service is used.

To roll back the UI, restore the prior protected player and paused staff deployments recorded in WORK_PROGRESS.md and keep collection closed. Leave migration 20261214155113 and the append-only history intact. If any orders ever exist, reconcile them by original ID before any later provider change. Never erase a purchase or a reference to resolve a discrepancy.
