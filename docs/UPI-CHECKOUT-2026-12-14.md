# Aurum Play UPI checkout

## What is available

On the protected player preview, open Wallet → UPI · Choose coins. Select 200, 500, 1,000 or 2,000 coins or enter 200–100,000 whole coins at ₹1 per coin. Review UPI order checks availability and resumes any existing UPI order for the authenticated player. New collection is off in staging. No payee, payment link or QR is shown there. Report UTR remains available for earlier transfers. A report cannot issue coins.

This port uses the checkout rules and flow in [GameCoin Gateway cd4334a](https://github.com/goutamcrypto48-a11y/gamecoin-gateway/tree/cd4334ab8fb00958c7f16989146c62b680d76981), specifically src/lib/coins.ts and src/routes/index.tsx. The Lovable copy of the game uses a different database, a derived wallet identifier and a transaction feed with no independently verifiable receipt. Copying that feed into the game would allow an unconfirmed transaction to appear as a purchase. No accounts, credentials, merchant configuration or transaction rows were copied.

## Order lifecycle

1. The authenticated practice_upi RPC resolves the player through the existing session. The client never chooses the wallet owner, price, recipient or approval status. A private merchant configuration and the existing store_ready gate must both permit checkout.
2. Opening a permitted checkout creates or resumes one pending native UPI order for the player. A snapshot of the payee is recorded. A changed payee stops new payment links for that order. The app renders the QR locally from the same URI as the UPI button. The transaction reference is the order UUID without hyphens. No QR image is requested from a third party.
3. The player enters one 12-digit UTR. The server stores its keyed digest in order_references and schedules verification. There is no balance change. Repeating the same submission is safe. An unpaid order may be cancelled before submission. A submitted order has no payment link. A closed checkout can still accept a reference for an already opened order.
4. The trusted worker in server/upi-reconciliation.mjs uses the existing bounded, leased reconciliation process. Receipt and approval lookups must deliver separate signed records for the same order. The worker checks the authenticated player, merchant, amount and exact reference before payment_post. The database also enforces the reference for a native UPI purchase. Refunds and reversals follow the existing original-purchase contract.
5. Refresh status retrieves the current order. Final decisions are in payment history. Approved credits are fixed-price skill entitlements. Wagering, cash conversion, transfer to practice points and compound rewards remain unavailable.

## Outstanding live work

The staging project has no merchant configuration and no live receipt or approval lookup. The Lovable UPI ID and a typed reference cannot establish incoming settlement. The QR and purchase paths have only been exercised with disposable data. Before collecting funds, bind the verified recipient account, merchant, and server-only digest key to the independent receiving-side and approval sources. Validate signed delivery, duplicate settlements, mismatched references, timeouts, entitlement delivery and returns with the actual provider agreement and release requirements. Complete staff MFA and controlled end-to-end acceptance. Never place credentials or UTRs in a build, URL, support transcript or source file.

The existing store_ready function still returns false. Changing it alone cannot supply any receipt or approval data. Keep the legacy store feed disconnected. The player read path only accepts an enabled store with the empty native destination. The reconciler has no public endpoint or active scheduler. Do not run multiple uncoordinated processors on the same payment queue.

## Rehearsal and rollback

Run npm run verify, npm run build:player, npm run build:staff, npm run test:db, npm run test:browser and npm run test:concurrency in the pinned test environment. Run python qa/anonymous.py against the staging player build. The QR encoder is the ES library build of qrcode 1.5.4 core and dijkstrajs 1.0.3 from the provided frontend dependency tree using Vite 8.1.7. The licenses are included in the lazy module. No remote QR service is used.

To roll back the UI, restore the prior protected player and paused staff deployments recorded in WORK_PROGRESS.md and keep collection closed. Leave migration 20261214155113 and the append-only history intact. If any orders ever exist, reconcile them by original ID before any later provider change. Never erase a purchase or a reference to resolve a discrepancy.
