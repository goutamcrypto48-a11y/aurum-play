# Feature status

> [14 December 2026 staging status and recovery](RELEASE-2026-12-14.md) · Use the protected player and staff builds. The current branch has 13 staging migrations. Live payments and production remain disabled. Treat earlier counts, hosting statements and references to retired features below as historical.

- Offline V3 and its artwork preserved. Authenticated app has six no-stake quick games, friend tic-tac-toe, history, invitations, reporting and blocking. Offline progress remains separate.
- Practice only. Four balance buckets, idempotent ledger, retired simulation and conversion endpoints, historical holds and status events, server-computed tasks, UTC resets, 3% default Compound, reward history and pause controls. Promotional and test balances cannot fund requests.
- Auth and account UI includes registration, email confirmation, recovery, authenticator, session logout, profile, support, self-exclusion and consent. Live acceptance pending.
- Staff UI includes permission-checked metrics, search, adjustments, suspension, review, tickets, announcements, audit, task settings, CSV metrics and read-only settlement review. Staff identity setup pending.
- Open work includes larger tournaments, multiplayer variants, more task types, richer moderation, content and notification management, localization, offline install validation, accessibility review, hosted concurrency and recovery.
- Real purchases and payouts disabled.
- Activity and devices implemented. Friend standings cap the score per opponent. Match replay, rematch, badges, streaks, dark theme and session break reminders included.
- Challenges adds matchmaking, private invitations and consent-gated spectating for six games, with live signals and polling fallback. Tic-tac-toe uses its own private rooms. Real-device Realtime acceptance and larger events remain open.
- Signup and recovery handle email links and codes. Live provider acceptance is pending. Custom payment work is explicitly deferred.
- Quick play, number grids, dice and digit results, game instructions, optional sound, allocation shortcuts, reward estimates and daily history are covered by the latest player checkpoint. Staff adjustments and sandbox reviews have no bank connection.
- Super staff can pause seven game families, review referrals with a 25-point promotional grant after a skill win, send private in-app notices and export seven-day solo aggregates. Player notices support read receipts. Realtime counters and server deadlines implemented. Test identities are simulated.
- Daily Cup includes a 90-second five-question skill attempt, resumable prompts, grouped tie-aware standings and seven previous entries. The player can switch solo play styles, including each 5D digit and sum parity or size. New dice, number, sum and rider animations respect reduced motion. Compact navigation, profile editing and service worker caching for K3 fixed.
- Timed solo practice supports all 17 archived presets across five game families. A late reveal counts on the day it is resolved. Unrevealed picks have no score, cost or wallet effect. Realtime client switches to polling if the socket cannot open and disconnects on sign-out.
