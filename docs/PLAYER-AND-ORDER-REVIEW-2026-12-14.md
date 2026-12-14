# Aurum Play · Player activity and disputed purchases

14 December 2026 · Protected previews only · Added spend ₹0

| Build | Branch | Runtime commit | Preview |
| --- | --- | --- | --- |
| Player | integration/review-upi | 2dbf8e044dd2ba6df45217b1dae46dda7171fe87 | [Player](https://aurum-play-8hii5c2u8-goutamcrypto48-7992.vercel.app/) · [Arcade](https://aurum-play-8hii5c2u8-goutamcrypto48-7992.vercel.app/arcade/) |
| Staff | integration/verified-staff | 123061f9c0f5e1d3d6a049d0d4b1bea6cc4a8263 | [Access paused](https://aurum-play-g8m751kr7-goutamcrypto48-7992.vercel.app/) |

Vercel reported READY for these exact SHAs. The subsequent documentation commits preserve their runtime code. Use an authorized team account to view previews. No public preview link was issued. The automated approval review rejected an anyone-with-link URL because it would expose the protected preview for 23 hours.

## What is available

- The player build shows payment status, including a submitted reference or a dispute hold when applicable. The picker estimates a pack of at least 200 whole coins. It cannot take a payment. No payment URL, QR, public UTR form, gateway credentials or payment worker was deployed.
- The server module can record a keyed digest of a 12-digit UTR for the authenticated player's original pending order. It checks the session, merchant, owner, amount and order request ID. Retries cannot issue coins. A submitted reference must match the independently verified purchase. An independently signed receipt and separate approval remain required. The owner's UPI ID and a customer reference alone cannot establish settlement.
- On the protected console after provisioning, open Payments → Orders. An administrator can hold an approved purchase for review with a reason, or release it. The server checks the player, purchase, order, revision and administrator role. An active hold reduces spendable coins. A verified refund or reversal supersedes the hold. Review actions cannot delete history, manufacture a refund or post a credit. The receiver statement comparison remains advisory. Only synthetic data was used.
- Under Customers an administrator or moderator can request an audited view of server-recorded activity. This includes completed solo results, timer metadata, recent room and challenge status, puzzle saves and Daily Cup entries. The view excludes unfinished picks, private boards, room secrets and device screens. Local play outside the account is not tracked. Staff cannot set a winner.
- There are 60 catalog titles, including seven account games and 53 standalone games. Eight puzzle modes have 24 account levels. See the [previous game checkpoint](TRAIL-AND-REVIEW-2026-12-14.md) for rule variants and limits. Client tests do not establish tournament rule parity or real-device performance.

## Owner setup after the pause

The default staff build serves a static notice and no sign-in, signup, dashboard, configuration or application scripts. Existing immutable previews retain their own Vercel and staff checks. No OTP was requested. No staff identity or factor was created. The live database reported zero staff rows and zero verified TOTP factors.

1. When ready, use [Supabase Authentication → Users](https://supabase.com/dashboard/project/xjhikjtwxucpzewlferh/auth/users) → Add user → Create new user. Use a new owner-controlled email and unique password. Leave auto-confirm off and complete genuine verification. Keep credentials and MFA material private.
2. A trusted operator must confirm the owner designation, verified email and absence of a player profile before provisioning the first staff role with an audit entry. Creating an Auth user alone gives no staff permission.
3. Only after provisioning, set AURUM_STAFF_ACCESS=mfa-required on the protected staff preview branch alone and rebuild. Verify enrollment in the owner's authenticator, login at AAL2, role isolation, revocation and logout. Never remove the database MFA requirement. Return to the default closed build if validation fails.

## Verification

| Command or action | Observed result |
| --- | --- |
| npm run verify including npm test | 155/155 plus customer checks and build passed |
| npm run build:player and npm run build:staff | Both passed. Closed staff build contains five files |
| npm run test:db | 53/53 disposable database tests |
| npm run test:browser | 11/11 isolated browser flows including staff review and synthetic MFA |
| QA_FULL=1 npm run test:arcade | 59/59. 53 launches at each of 320, 360, 768 and 1366 px, 212 total |
| npm run test:concurrency | Passed. One successful hold among eight competing submissions. Simultaneous release and verified reversal produced no extra deduction. Single credit in 16 deliveries and single refund in 12 retries. Synthetic local restore only |
| python qa/anonymous.py | All 11 staging RPC requests returned HTTP 401 including staff_review |
| npm run measure | 12 local samples without overflow or script errors |
| Supabase staging xjhikjtwxucpzewlferh | Rehearsal and post-install rollback fixture returned order-review-ok. All 18 migration versions and trimmed SQL hashes match, including 20261214145706_staff_game_and_order_review. Auth preflight passed six permission and RLS checks including denial of retired demo APIs |
| Hosted preview requests | Six player checks passed including the staging origin and public client configuration. Paused page and health responded 200. Staff config, panel and account JS returned 404 |

The first staff HTML check reported an unexpected script. The response matched the complete paused HTML followed by Vercel's preview feedback script. There was no application script or form. No security setting was relaxed. npm warned about the environment http-proxy option.

At 360 px the local sign-in page rose from 139,316 to 140,949 bytes. The arcade stayed at 175,299 bytes. The full local staff sign-in fixture rose from 82,175 to 83,808 bytes. The hosted staff build serves the separate paused notice. The disposable 100-read test took 1,037 ms with p50 893 ms and p95 1,020 ms versus 490 ms and p95 479 ms for the prior run. Arcade tests were also running. These are uncontrolled local samples. Recheck under identical load before capacity planning.

## Release and recovery

No production promotion or billing change. The last observed production revision 4f15ad6189d17ff0ae5c02d32fcae2e1a8fedf94 still contains legacy Demo and Test coins controls. Staging denies the retired RPCs. Treat the old frontend as unsuitable for payment or acceptance tests. The new player build targets staging. Production auth redirects and real signup, recovery, end-to-end staff MFA, owner-run multiplayer, physical Android testing and release review remain open. No customer data backup was performed.

Keep the store disconnected. Independent receiving-bank evidence, approval and reconciliation, fulfillment and return verification, provider authorization and compliance review remain outstanding. Do not accept a typed reference as payment. The separate store repository was not changed here.

If the player preview regresses, select the preceding protected [player build](https://aurum-play-ca8zuzn7b-goutamcrypto48-7992.vercel.app/) and check the staging origin and practice scope. Keep the staff build paused. Preserve holds, audit history, receipts and the disconnected store guard. Correct database issues with a forward migration rehearsed under rollback. Recheck the authorization fixture and anonymous denials before reopening.
