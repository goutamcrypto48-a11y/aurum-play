# Aurum Play checkpoint • 13 December 2026

> [14 December 2026 staging status and recovery](RELEASE-2026-12-14.md) · Use the protected player and staff builds. The current branch has 13 staging migrations. Live payments and production remain disabled. Treat earlier counts, hosting statements and references to retired features below as historical.

Historical baseline after PR #1. See WORK_PROGRESS.md for changes, docs/TEST-RESULTS.md for evidence and docs/REMAINING-WORK.md for next steps.

The original runtime contains five game families with 17 durations. Online tic-tac-toe is separate. The seven WebPs include two non-game images. The hub migration adds a seventh game, Sum Sprint, plus server-validated practice choices for all five local families. No real payments, payout, stakes or investment services.

Nine migrations applied to isolated staging. Latest version 20261213084819. Do not replay migrations or publish loopback servers. Vercel last.

The authenticated player application uses account-staging with staff/ as an independent build. Browser checks use a disposable database and simulated Auth. Email provider enabled with confirmation required. Authenticated live email, MFA, two real sessions and deployment have not been verified. See README.md for commands.

Activity shows session devices, personal badges, daily and weekly friend standings, completed match boards and rematches. A local PostgreSQL 17 concurrency and cold restore rehearsal is available. No live identities provisioned.

The Challenges tab provides six simultaneous-pick multiplayer modes alongside the separate turn-based Friends game. Registration and recovery templates exist under supabase/templates and are not yet verified on the provider. Run npm run verify, test:db, test:browser and test:concurrency as described in README.md and DEPLOYMENT.md. No Vercel release.

Player signup and password reset support email links with browser-bound PKCE as well as numeric email templates. Links use the exact player origin with trailing slash. Real delivery and the allowed redirect list are unverified. A custom gateway is deferred. Keep all top-ups and admin reviews simulated.

The online lobby now opens a game directly. Compound estimates use integer hundredths with half-up rounding and show the remaining practice balance before an irreversible allocation. Full mobile screenshots are in [screens](screens/README.md). Offline V3 stays byte-identical. Real collections, redeemable coins and payouts remain disabled. Custom payments are outside this checkpoint.

The live practice checkpoint follows 10a53e0. Seven game switches, seven-day solo reporting, referral decisions and private messages are under super staff Control. Players see Inbox. The two-minute turn and 90-second sealed-pick clocks expire without a winner. Realtime publishes owner-specific revision counters only. Server RPCs recheck access. Staff eligibility is checked before starting enrollment. Auth, websocket delivery on physical devices and hosting remain unverified.

After d2dbde5 the player hub supports server-scored number, colour, size, dice, rider, parity and 5D position selections as appropriate. Daily Cup awards up to 50 non-redeemable tournament points for five answers within 90 seconds, with one attempt per UTC day. No wallet effects. All 17 duration presets are available in the hub as timed solo practice. Profile editing and compact More navigation tested. The latest staging exercise used disposable identities with rollback. No real Auth account or deployment created.

After a1d02c3 the database retains one locked timed pick per player across sign-ins. Reveal after the deadline or cancel without scoring. Only an explicit reveal runs the ordinary server-side game and daily task logic. This checkpoint is the latest main commit touching WORK_PROGRESS.md. Keep physical-device acceptance, hosted load and recovery separate from automated results.
