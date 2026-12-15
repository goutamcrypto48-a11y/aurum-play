# 14 December 2026 · Direct UPI post-audit checkout

[Current behavior, manual review and release conditions](docs/UPI-CHECKOUT-2026-12-14.md). This entry supersedes earlier provider-only checkout notes.

- [Protected player](https://aurum-play-mcwtetdsi-goutamcrypto48-7992.vercel.app/#wallet) · integration/review-upi · b6d876283449773521c81c4b86b3b21684365a73
- [Paused staff notice](https://aurum-play-bvn26i6rr-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · 4e0b819621eda5e6748a03cc4e3c7c83f682feb9
- Both UI deployments reached READY for the listed SHAs. Checked the protected player health, wallet module with Buy Coins (UPI QR), staging reference, staff health and paused notice. The follow-up commit contains the reviewer requirement, tests and documentation. No production promotion.
- Supabase xjhikjtwxucpzewlferh has 22 migrations. Installed 20261214160439_direct_upi_post_audit and 20261214160834_require_direct_reviewer after rollback rehearsals. Both migration text hashes match. Six hosted auth preflight checks passed. python qa/anonymous.py saw 14/14 denials including review_coin_purchase. No account, payment or OTP was used.
- Direct mode posts a provisional balance once, confirms without double counting, supports authenticated reversals and disables future instant access after a rejection. Staff decisions require a reason and AAL2. Sync is bound to the signed-in player reference. The prior signed-receipt mode retains separate accounting. No gateway webhook or third-party aggregator is required for direct orders.
- Automatic approval review rejected applying a recipient taken from the browser and enabling live credits with no enrolled reviewer. No merchant was stored. The owner then required separate staff and MFA before enabling collection. Hosted staff, verified TOTP, merchant, order and direct event counts were zero. The final readiness check returned false. The public recipient ID and payee name still require direct owner confirmation. No OTP, private banking data or credential should be shared.
- Next owner step is a separate verified Auth account under Supabase Authentication → Users. Then provision the authorized role, restore the protected staff console, complete authenticator enrollment privately, verify the review flow and confirm the intended recipient before activating. No automatic activation is scheduled.
- npm run verify passed 159/159 with the customer build and reproducibility check. npm run build:player and npm run build:staff passed. npm run test:db passed 63/63. npm run test:browser passed 14/14 with synthetic Auth and disposable PostgreSQL. npm run test:concurrency passed, including 12 duplicate direct submissions and 8 racing review decisions, one advance and one reversal. No live transfer has been tested.
- Initial failures included a missing manual evidence path in the order transition trigger, a provider fixture calling direct sync, a shared staff rate limit, and a local shutdown race. Added a manual-decision check only for direct orders, scoped sync, isolated the review fixture and used graceful database shutdown. The TOTP-negative fixture now expects the earlier session rejection. No limits were relaxed.
- For rollback restore the previous protected previews below. Leave collection disabled and preserve all orders and ledger history. No billing changes or additional spend.

# 14 December 2026 · Authenticated UPI checkout on staging

[Checkout behavior, source mapping, activation dependencies and rollback](docs/UPI-CHECKOUT-2026-12-14.md)

- [Player preview](https://aurum-play-16xsfsw4n-goutamcrypto48-7992.vercel.app/) · integration/review-upi · 20ef9c718a907bae0cf1e9a118f96732306f10ee
- [Paused staff preview](https://aurum-play-nivw6t1pl-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · aeb282d3e3a734850876adafdd1987b1ee444898
- Both protected Vercel previews reached READY for the commits above. Checked player health, checkout module, Supabase project reference, staff health and the paused staff notice. Documentation commits leave the app unchanged. No production promotion.
- Ported checkout from gamecoin-gateway cd4334ab8fb00958c7f16989146c62b680d76981 into the existing 72-game player app. The external Lovable database and game copy were left separate. No game rules or outcomes changed.
- Supabase xjhikjtwxucpzewlferh has 20 migrations. Installed 20261214155113_lovable_upi_checkout after a rollback rehearsal. The trimmed migration text matches the installed hash fc771d70f1d9baefa01780462a30766e. All six auth preflight checks passed. python qa/anonymous.py returned HTTP 401 on 13/13 protected RPCs including practice_upi. Hosted counts after installation were 2 players, 0 staff, 0 verified TOTP factors, 0 orders and 0 configured native merchants. Store readiness remains false.
- npm run verify passed 159/159 tests, customer checks, customer build and reproducible preview. npm run build:player and npm run build:staff passed. npm run test:db passed 60/60 in disposable PostgreSQL. npm run test:browser passed 13/13 in Chromium with isolated Auth transport and migrated PostgreSQL. The new checkout test covered widths 320, 360, 390, 768 and 1280. ZBar decoded a screenshot of the synthetic QR and matched the UPI app URI byte for byte.
- The initial focused browser run timed out on Start playing under parallel load. An isolated rerun passed. The first full run timed out waiting for Approved because the enabled native store returns an empty destination string. Corrected the response validation, retained rejection of external destinations and reran the complete suite successfully.
- npm run test:concurrency passed on a disposable cluster, including 10 concurrent UPI opens producing one order, two players submitting one reference, and 8 reads racing 8 deliveries producing one receipt. The new reconciler test accepted a signed matching pair and left a mismatched reference pending. These are synthetic results. No live money was moved.
- Remaining work includes a verified recipient and independent receipt and approval sources, live reconciliation configuration and acceptance, separate staff enrollment with MFA, real-device and account checks, and production release review. The owner reserved real two-player testing. No OTP, billing change or added spend. Roll back to the preceding protected previews below and keep payment intake closed. Preserve all ledger and migration history.

# 14 December 2026 · 72 games and new play screens

- [Protected player](https://aurum-play-7x7hyfqtn-goutamcrypto48-7992.vercel.app/) · [Arcade](https://aurum-play-7x7hyfqtn-goutamcrypto48-7992.vercel.app/arcade/) · integration/review-upi · 850724334e2d333884bc499fdbab63eb62f3135b
- [Staff notice](https://aurum-play-kr5mhuf31-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · 1ab7c26948d46565d0ce6e776bd39c002aded6a0
- The reference lobby showed five game families and 17 timed choices, plus Original, Slots, Sports, Popular, Casino, Rummy and Fishing. Opening the inner game did not reliably leave the lobby, one navigation showed an installation page and later browser inspection timed out. No software was installed or wager placed. The complete provider catalogue and exact internal designs remain unverified. Use original art and rules. Never count alternate durations as distinct games.
- Seven account games include the five timed titles, Sum Sprint and friend Tic-tac-toe. Direct pace buttons, colour-coded choices, 5D positions, history and a correct/miss chart use the authenticated solo data from the latest 15 rounds. The online board has distinct X and O colours. Existing free and fixed-price access remain separate.
- The 65 local games have in-session round history, quick switching and compact mobile controls. New titles are Sky Climb, Gem Trail, Peg Drop, High or Low, Tower Steps, Star Grid, Prism Wheel, Dice Duel, Reef Catch, Reel Match, Meld Sprint and Twenty One. These are free standalone games. Meld Sprint uses three-card sets and sequences. Local outcomes never touch accounts, leaderboards or coins.
- npm run verify passed 155/155 and both player and staff builds passed. npm run test:browser passed 12/12. The initial mobile test targeted a removed duration dropdown. It now taps the visible 30s chip, switches styles and checks that time selection survives before the server lock and reveal.
- QA_FULL=1 npm run test:arcade passed the original 59 tests including 260 launches, 65 titles at 320, 360, 768 and 1366 pixels. Separately node --test qa/club-games.test.mjs passed 14/14 including all 12 new finishes, single result, restart and game change on mobile. The new suite is included in future test:arcade runs. Offline Chromium opened all 65 local titles and decoded their art from a separately compiled standalone file. No real-device Android or complete third-party comparison claim.
- No payment, database, billing, production or account changes. No OTP or added spend. Keep staff paused. For rollback use the preceding protected UTR build below and leave all 19 migrations intact. The preceding release gates still apply.

# 14 December 2026 · Authenticated UTR reports

This entry supersedes older notes about UTR intake. The separate store and new payment collection remain disabled.

- [Protected player](https://aurum-play-8i6a9h9m7-goutamcrypto48-7992.vercel.app/) · integration/review-upi · 5ee0dee4ed5972e6cd9bb3178ceeee6789c576f2
- [Paused staff build](https://aurum-play-q3z2tkcg4-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · e8f5cc7996681e3a9b7251a9f85020e1deb10bd5
- In Payments → Report UTR, a verified player can submit a 12-digit reference for a past transfer and check My UTR reports. The inquiry does not require an order or create one. Five new reports per account per rolling day. Same-owner retries return the original report. Only the last four digits and a private fingerprint are kept for comparison. Never send a PIN, OTP or credentials.
- After separate staff provisioning and MFA, finance staff can open Payments → Review UTR reports and compare a reference from a receiver statement or record a missing reference. The review is append-only. It does not prove amount, owner, settlement or approval. No credit, payment request, transfer, automatic approval or checkout switch was added. The report namespace is separate from settlement so a mistaken claim cannot reserve an actual payment.
- Supabase staging migration 20261214151405_utr_inquiry installed after rollback rehearsal. Its trimmed SQL hash matches. All six auth preflight checks passed and the migration count is 19. Hosted rollback retest passed and left zero reports, zero orders and checkout off.
- npm run verify passed 155/155 and both player and staff builds passed. npm run test:db passed 56/56. npm run test:browser passed 12/12 including the 360 px report, retry and finance comparison using isolated identities. npm run test:concurrency passed ten replays, two simultaneous claimants and two competing staff reviews. python qa/anonymous.py returned 12/12 expected HTTP 401 denials.
- No real account, OTP or funds used. No production release or billing change. Added cost ₹0. Real review awaits staff setup. Live payments remain gated by independent receiving-side verification. Keep the store disconnected. For UI rollback, use the prior protected player below and keep staff paused. Preserve submitted reports, the private fingerprint key and review history. Use a tested forward migration for data fixes.

# 14 December 2026 · Staff access paused and disputed purchases

[Current report, exact commits, tests, owner setup and recovery](docs/PLAYER-AND-ORDER-REVIEW-2026-12-14.md). This entry takes precedence over earlier activation instructions.

- [Protected player](https://aurum-play-8hii5c2u8-goutamcrypto48-7992.vercel.app/arcade/) · integration/review-upi · 2dbf8e044dd2ba6df45217b1dae46dda7171fe87
- [Closed staff page](https://aurum-play-g8m751kr7-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · 123061f9c0f5e1d3d6a049d0d4b1bea6cc4a8263
- Both READY. Added audited player activity, original-purchase holds and release, and server-only reference binding. No outcome control, live intake, OTP, real payment, staff creation or production release. Added spend ₹0.
- 18 matching staging migrations. Passed 155 app, 53 database, 11 browser, 59 arcade and 11 anonymous denial checks, both builds and concurrency. Review rollback fixture passed before and after installation.
- Independent payment evidence, staff provisioning and MFA, auth redirect acceptance, owner multiplayer checks, Android device testing and release review remain open. Earlier production includes legacy demo controls.

# 14 December 2026 · Game artwork, cloud progress and staff review

[Current test results, setup, limits and recovery](docs/TRAIL-AND-REVIEW-2026-12-14.md) supersede the older checkpoints below. Payment collection and production release remain blocked. No OTP, live payment, staff creation or billing change. Added cost ₹0.

- [Player preview](https://aurum-play-ca8zuzn7b-goutamcrypto48-7992.vercel.app/arcade/) · integration/review-upi · 28f6e8665863bd38a4379ece84cfa673b24b7710
- [Staff preview](https://aurum-play-493bt1s5x-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · a0c756e1a81a989e59510842e94c8396b5930c04
- 60 covers checked. Seven account titles and 53 free local titles. Fixed repeating jigsaw images, chess contrast, Ludo spacing and mobile controls. Puzzle Club now has 24 account levels in eight games. Staging matches 17 migrations.
- Passed 155 application, 49 database, 11 browser, 59 arcade, 10 anonymous denial and six hosted static checks. Full arcade run covered 212 launches. Both builds, concurrency and rollback-only puzzle checks passed.
- MFA was tested in isolation. The owner will create the separate identity and handle live multiplayer testing. The statement comparison is advisory only. Independent bank evidence, approval, provider and refund checks, real MFA, device QA and final release review remain open.

# 14 December 2026 · Protected staging update

[Latest evidence, commands, outstanding work and recovery](docs/STAFF-AND-GAMES-2026-12-14.md) supersedes previous checkpoints. Production and live UPI remain off. No OTP or billing changes. Added spend ₹0.

- [Player](https://aurum-play-coqdddata-goutamcrypto48-7992.vercel.app/) · integration/review-upi · 94a298bd620e02e677f89e1ec2d391b0f25cd199
- [Staff](https://aurum-play-1p6ju9ya5-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · de9bc5f181b026cc49e8453e1427b451c6d958f7
- Both READY. Nine preview checks passed. Staff directory migration applied after rollback rehearsal. All 16 Supabase migration fingerprints match. Improved Ludo, Carrom and local Fleet Hunt. 60 playable titles with varying rule coverage.
- Passed 141 app, 47 database, 10 account browser, 59 Arcade, 4 external store, 9 hosted rollback and 10 anonymous denial checks. Concurrency and local restore passed. This follow-up also includes an offline order issuer. Production routes and checkout remain unavailable.
- The separate hosted store hold is in effect. Its repository update was blocked by automatic approval review. Remaining work includes real merchant and refund verification, signed approval and handoff, authorized staff MFA and redirects, owner-led two-player testing, game and device QA, operational security and hosted recovery.

# 14 December 2026 · UPI store cross-check

[Integration status, tests and remaining activation requirements](docs/UPI-REVIEW-2026-12-14.md). Player base 4256576737f9a16b2e3ef95484a49fa36ea26ab0. New work is isolated on integration/review-upi and the matching store review branch. The protected UI releases below remain unchanged.

- Added server verification of the store review after two independent signed proofs. Reproduced the old store's early credit in isolation and confirmed the game withholds it.
- Passed 138 application, 43 database and 2 cross-project checks plus local concurrency. All funds and identities used for these tests were synthetic. No live UPI or OTP. Added spend ₹0.
- The first new player preview failed with “Configure the isolated staging project with its publishable key.” The existing public Supabase setting was added only to this preview branch. No payment secrets are configured. The server integration remains outside the static output.
- The supplied store URL returned HTTP 403. Actual merchant receipt and refund verification, safe order formation, changes to the managed store, live configuration and independent acceptance remain open.

# 14 December 2026 · Payment verification and protected previews

[Latest evidence, outstanding work and recovery](docs/PAYMENT-AUDIT-2026-12-14.md) updates earlier checkpoints. Live payments and production remain disabled. No OTP, new paid infrastructure or billing change. Added cost ₹0.

- [Player](https://aurum-play-l6uezjot2-goutamcrypto48-7992.vercel.app/) · integration/verified-arcade · e379c468d99748fb5ba541649cd8b3e579ea166f
- [Staff](https://aurum-play-a4f710z83-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · a08073d108076cc3de34b7f6beafedd2ca0368df
- Both protected builds READY. 10 authorized preview checks passed. Supabase xjhikjtwxucpzewlferh matches all 15 migrations. New payment history, original-linked reversals, duplicate alerts, restricted reporting and isolated reconciliation tests. The follow-up includes offline return retry handling.
- Passed 138 application, 41 database, 9 browser, 58 Arcade, 8 hosted rollback and 9 anonymous denial checks. Verify, both builds, concurrency and local restore passed. No durable payment fixtures.
- Next work requires independent gateway receipt and approval verification, refund and provider acceptance, live auth and staff MFA checks, owner-run multiplayer and remaining game, device and operational gates. No live provider or real payment testing in this pass.

## Previous reports

# 14 December 2026 · latest protected staging checkpoint

[Current QA, incomplete scope and rollback](docs/PUZZLE-CLUB-2026-12-14.md) supersede the earlier checkpoints below. The head containing this entry adds a concurrency regression and handover after the following verified runtime commits.

- [Player](https://aurum-play-9b935zl0h-goutamcrypto48-7992.vercel.app/) · integration/verified-arcade · 83bc7d8542107c292c5aebd80d01e3e676987e96
- [Staff](https://aurum-play-14jek6mia-goutamcrypto48-7992.vercel.app/) · integration/verified-staff · 671c5aac3e7936ff8f5ec9558167ab6db6f91f85
- 60 titles. Four have additional account puzzle modes with 12 verified levels. Added cross-device saves, staff activity and report triage, ten-frame bowling, support guidance and lighter sign-in.
- Supabase xjhikjtwxucpzewlferh matches 14 migrations through 20261214094629. Application 130/130, database 30/30, browser 8/8, Arcade 58/58, hosted rollback 7/7 and anonymous denial 8/8. Verify, both builds, local concurrent play, duplicate saves, wallet checks and cold restore passed.
- Production remains on hold. No live OTP, real multiplayer, staff enrollment or payment activation. Remaining product, device, security, operations and provider gates are in the current report. Added spend ₹0.

## Previous staging report

# Aurum Play · 14 December 2026

**Protected staging only. Production is on hold.** [Release evidence and recovery steps](docs/RELEASE-2026-12-14.md) supersede the historical notes below. Continue on integration/verified-arcade. Check GitHub for the current head before editing. The documentation commit follows the tested runtime.

| Preview | GitHub commit |
| --- | --- |
| [Player](https://aurum-play-iez0dot64-goutamcrypto48-7992.vercel.app/) · [Free Arcade](https://aurum-play-iez0dot64-goutamcrypto48-7992.vercel.app/arcade/) | 15c334ea2bd6d2b01a129ed4380cd0d65694da3e |
| [Staff](https://aurum-play-aregw5v44-goutamcrypto48-7992.vercel.app/) · integration/verified-staff | e383db4a587ed731b0a2e9b57067015723823127 |

- Rechecked the supplied checkpoint, built both design archives and reviewed the older store archive. Kept account, game and wallet authority on the existing backend. Integrated the gallery, branding and 60 covers. Seven account games and 53 free Arcade games have implementations. Some use simplified rules. Arcade progress is session-only.
- Fixed Air Hockey stalls and interrupted game loading. Added wallet failure tests and separate role-checked settlement reporting. Staging xjhikjtwxucpzewlferh matches 13 migrations through 20261214022607. Payment collection stays disabled. Do not reintroduce demo accounts, simulated top-ups, withdrawals or outcome-based charges.
- Passed application 108/108, verify, database 25/25, browser 6/6, Arcade 58/58 including 212 launches and 53 result paths, hosted rollback 6/6, local concurrency and restore, both builds and seven anonymous denial checks. These suites do not verify live email, MFA or real devices.
- Next gates include real email and redirects, independent staff enrollment and MFA acceptance, owner-run live multiplayer, device and accessibility checks, remaining game rules and product workflows, security and backup verification. Do not trigger OTP or live multiplayer during unattended work. No live payment provider has been approved. Added cost ₹0.

## Historical log through 13 December

# Aurum Play • 13 December 2026

Started at main 09e8e99 after PR #1. All 69 retrieved blobs matched GitHub. Current revision is the latest commit containing this file (git log -1 -- WORK_PROGRESS.md).

## Practice hub migration
Added supabase/migrations/20261213072720_practice_hub.sql, qa/db.mjs, qa/hub.test.mjs, pinned QA dependencies, package script and checkpoint documents. Verified the unchanged runtime, eight isolated PostgreSQL scenarios and the archived profile isolation test. No remote database writes. Next connect the customer and staff UIs to these RPCs and verify live access to the isolated project.

## Isolated staging after 0fd36a3
Verified zero users/rooms/profiles and matched both archived migrations to stored statements. Rehearsed new SQL with rollback. Applied only the two new migrations, aligned Git filenames with remote timestamps. Modified qa/db.mjs, qa/hub.test.mjs and supabase/tests for session-aware RLS, MFA and controlled demo coverage. Nine database scenarios passed. Next build both clients and verify email delivery and two accounts.

## Client checkpoint after 418b80a
Added account-staging hub, separate staff/ panel, scripts/build-hub.mjs, tests for profile API and routes, qa/browser.test.mjs, scripts and docs. Preserved original dist and source-import. Both builds and 65 client, 9 database and 2 browser tests passed. Verified email provider settings and unauthenticated denial on five staging endpoints. Browser transport used fixtures. Next configure email codes and test with consenting users on staging, provision the first authorized MFA staff account, and complete release checks.

## Activity after 1de76d7
Added 20261213074923_player_activity.sql, supabase/tests/multiplayer_review.sql, qa/concurrency.mjs and expanded account-staging, QA, package scripts and docs. Tested and applied only player_activity. Staging fixtures rolled back. Local tests passed for 100 concurrent reads, conflicting holds, repeated requests, restore, rematch, device list and standings. Next expand multiplayer and verify real email/MFA. Live Auth is still untested.

## Multiplayer checkpoint after 6cd960d
Added supabase/migrations/20261213075534_private_challenges.sql, extended supabase/tests/multiplayer_review.sql, player panel and API, browser and challenge QA, email templates, package scripts and docs. All six applied SQL bodies matched the local source after normalization. Rehearsed and applied only the pending challenges migration. 65 + 12 + 3 automated tests passed and the 100-client concurrency and local restore harness passed separately. Both static builds passed. Chrome extension session and real email and staff identities remain unavailable. Next verify and configure email templates, then run real staging signup, recovery, MFA and two-player acceptance.

## Email access after 0946486
Updated account-staging login, API, index and callback routing. Extended tests/account-staging.test.mjs and qa/browser.test.mjs. The player app accepts same-browser PKCE links as well as email codes. Invalid codes stay on the confirmation form. No payment collection, payout or project settings changed. 66 standard, 12 database and 4 browser tests passed. Next verify the redirect allowlist on the real Auth provider and complete the player game and Compound experience.

## Player app after e3aa4a2
Updated account-staging/{account.css,account.mjs,index.html,panel.mjs,practice.mjs,routes.mjs}, tests/practice.test.mjs, qa/browser.test.mjs and docs/screens. Added direct game entry, selectable picks, rules and result displays, optional audio, practice-only allocation preview, history and refresh at UTC rollover. Fixed duplicate request UI. 70 + 12 + 4 tests and both builds passed. 100-connection local run and cold restore passed. No schema or hosting changes. Next verify provider allowlists, consenting accounts and staff MFA. See docs/REMAINING-WORK.md. Identify this checkpoint by the latest main commit touching WORK_PROGRESS.md.

## Live practice and staff controls after 10a53e0

The commit containing this entry adds live.mjs, updates account-staging, staff/panel.mjs, qa/browser.test.mjs, qa/live.test.mjs and package.json, and records the applied staging migration 20261213083544. Covers private clocks and change signals, staff eligibility, game switches, notification inbox, referrals and seven-day CSV. Updated all five checkpoint documents. 70 standard, 17 database and 5 browser tests passed, plus local concurrency and cold restore. Next implement timed daily skill competition and game variants while waiting for real email and browser acceptance.

## Daily Cup and game variants after d2dbde5

Added the 20261213084058_daily_cup staging migration, expanded supabase/tests/multiplayer_review.sql and added qa/cup.test.mjs. Updated package.json, qa/browser.test.mjs, account-staging player UI, service worker and game controls, plus docs and mobile screenshots. Fixed the hidden profile form. Local 70 regression, 20 database, 5 browser scenarios and concurrency with cold restore passed. Staging rollback checks passed before and after migration. Next verify live session acceptance and load within existing quotas. The commit containing this entry is the checkpoint.

## Timed rounds and access checks after a1d02c3

Implemented the 17 archived durations and a single resumable server-side choice per player in account-staging and 20261213084819_timed_rounds. Hardened reconnect and added qa/anonymous.py, timers, socket and UI regression tests, a rollback read batch and additional multiplayer assertions. Updated package.json, docs and the K3 screenshot. Current revision is the main commit containing this entry. 73 standard, 22 database, 5 browser tests passed plus concurrency, local restore, hosted SQL rehearsal and live anonymous denial checks. Remote staging history contains nine migrations. Chrome extension context and approved test identities remain unavailable. Next run provider email and device acceptance followed by hosted concurrency, recovery and release checks in docs/REMAINING-WORK.md. Real payments stay off.

## Latest independent audit and staging acceptance • commit c657536
- Verified the entire GitHub main tree; original V3 runtime, editable modules, images, player client, separate staff client, Supabase migrations, email templates and QA files are present. PR #1 is merged. Repository remains private.
- Inspected animation CSS and game runtime: dice rolling, race movement, orbit, result reveal, transitions, Web Audio effects and reduced-motion support exist. This is a source audit, not a final visual test on real phones.
- Supabase staging xjhikjtwxucpzewlferh is ACTIVE_HEALTHY in ap-south-1. Nine migrations are applied. No Edge Functions are configured; the current client uses Supabase Auth, Postgres RPCs and Realtime directly.
- Live SQL smoke test returned hub-ok. Multiplayer review passed; 50 sequential reads took 59.11 ms. Read batch passed; 25 sequential reads took 25.15 ms. Profile isolation returned zero persisted profiles. All fixtures rolled back.
- Read-only security preflight: expected RPCs present; invoker-only and authenticated-only execution; RLS enabled; anonymous table access denied; direct access to private schemas denied. Rechecked after fixtures: zero Auth users, staff rows, ledger rows, player profiles and Realtime signals.
- Supabase issue checks report no warning-level issues. Performance advisor lists 10 unused indexes as INFO only; do not drop indexes without workload evidence.
- Auth is not acceptance-tested: zero real Auth users, zero verified TOTP factors and zero staff rows. Email provider is enabled in the prior settings inspection, but actual message delivery and the exact deployed-origin redirect allowlist remain unverified. No account or email was created/sent.
- Latest main commit c657536 adds supabase/tests/auth_readiness.sql. No GitHub status checks or workflow_dispatch run are available for this commit. The workflow remains manual-only.
- Remaining blockers: connected Chrome session is not exposing tabs in this turn; provider dashboard settings and actual email/MFA need a real interactive session and consenting identities. Two-device Realtime, hosted concurrency and restore, responsive visual acceptance and deployment remain open.
- Vercel remains intentionally last. No public game URL exists yet. All balances are practice-only with no cash value; payments, purchases and payouts remain disabled.

## Auth input hardening after eca49bdb
Added a shared strict email callback parser, explicit signup consent value, OTP recovery password confirmation, and an early staff eligibility check before existing authenticator challenges. Updated local static routes and browser regression fixtures. Four focused Node input-validation tests passed locally; the complete private repository browser suite and provider acceptance still require execution. No Supabase provider settings or real users changed. Vercel unchanged.

## Studio artwork refresh • 13 December 2026
- Preview branch only. Replaced seven existing raster illustrations and added Sum Sprint and Tic-tac-toe artwork. Nine original WebP files verified against their Git blob hashes. All artwork bundled locally, with no external requests.
- Updated modular styling, player gallery and asset allowlist, and artwork-only service worker cache. Offline gameplay script unchanged except for embedded asset dictionary. Standalone HTML: 455461 bytes; previous baseline: 2198157 bytes. Inline JavaScript syntax check passed. Updated the reproducible packaging script and integrity baseline; the complete repository test suite remains to be run.
- Browser navigation from the working environment was blocked by administrator policy, so no new real-device visual acceptance is claimed. Full npm/CI, actual Auth email and MFA, and production release remain pending. New artwork is intentionally on the preview branch; main and Supabase are unchanged. No paid resources or actual financial features enabled.

## Arcade Club expansion • 13 December 2026
- Adds eight nonfinancial skill games, original DOM/CSS boards, responsive lobby, search/categories, local scores, sound toggle, and game-specific instructions. Four in a Row is local two-player; no new account wallet or online multiplayer behavior is implied.
- Links Arcade Club from the existing account entry and player dashboard; gives the existing authenticated solo arenas distinct visual identities. Keeps classic offline bundle, database and Auth unchanged.
- Rule tests and route isolation tests included. Preview build and real-device acceptance must be checked separately. No real payments or prizes.

### 2026-12-13 — Staff console expansion
Applied staging migration `20261213175903_staff_credit_corrections_room_monitor`, with single-use virtual credit reversal, account closure/reopen, room minimum without deduction, and guarded room/activity reports. Rollback-only `staff_expansion.sql` passed in hosted staging. Staff login/MFA and real gateway remain unverified; no production promotion or real-money features. See `docs/STAFF-CONSOLE.md`.
