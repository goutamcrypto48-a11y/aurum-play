# Deployment gate

> [14 December 2026 staging status and recovery](RELEASE-2026-12-14.md) · Use the protected player and staff builds. The current branch has 13 staging migrations. Live payments and production remain disabled. Treat earlier counts, hosting statements and references to retired features below as historical.

Use existing isolated Supabase Auth and RPCs with static frontend hosting only if free quotas and plan terms permit. No Railway server required. Use only AURUM_STAGING_PUBLISHABLE_KEY for project xjhikjtwxucpzewlferh. Never supply a service credential to the client.

Staging versions 20261212161220, 20261213061241, 20261213073719 and 20261213073858 are applied. Never replay the earlier draft 20261213072720. For a new environment compare migration versions first. Verify private schemas are excluded from API exposure, confirm an encrypted database backup and rehearse restore into a disposable database. Apply pending SQL once as an atomic migration. Confirm function grants, RLS, staff roles assigned by a trusted database owner only, active Auth sessions, MFA, email settings, advisors and concurrent tests. Never replay archived migrations on the existing database.

Rollback before release by aborting the migration transaction. After release disable entry points, revoke authenticated access to hub functions and restore the last verified build. Preserve all audit and ledger rows. Restore from the verified backup in isolation and reconcile writes before cutover. Do not deploy either development server. Vercel last, only after all acceptance checks pass.

## Build and configuration

Use npm run build:player and npm run build:staff separately. The allowlisted artifacts are output/player and output/staff. Each has a health.json marker, config.json containing only the publishable project configuration and a Vercel headers file. Deploy from each generated directory independently, verifying CSP on the root and classic paths. No secrets, local servers, QA dependencies or SQL belong in public builds. Keep staff access private. Confirm the auth email confirmation and reset templates deliver a numeric code using {{ .Token }}. Verify expiry, rate limits, domain allowlist and actual delivery before enabling signups for testers. Staff provisioning requires the owner to verify an independent staff Auth identity and grant the appropriate role in aurum.staff by UUID. Do not derive roles from profile metadata.

No Aurum Play project was found on the visible Railway or Vercel accounts. No deployment attempted.

20261213074923_player_activity also applied to staging. For disposable local concurrency and cold restore QA use npm ci --prefix qa and npm run test:concurrency with PGBIN pointing to PostgreSQL 17 binaries (initdb, postgres, pg_ctl). The runner uses a new private directory and random loopback-only SCRAM credentials. It never reads a project connection URL. This does not replace a provider backup.

Version 20261213075534_private_challenges applied once. Final staging history contains six migrations. Email HTML is in supabase/templates/confirmation.html and recovery.html. Provider template settings and delivery are unverified. No public rollout until live acceptance.

Player Auth now supports PKCE links in the normal Supabase confirmation and recovery emails. Set the actual player Site URL and exact allowed redirect URL including the trailing slash. Use the same browser profile for request and callback. Only a temporary verifier is stored locally. Tokens are memory-only. Numeric-code templates are an alternative. Avoid collecting callback query strings in analytics. Verify real emails before release.

The player asset allowlist now includes practice.mjs. Confirm this module loads as JavaScript in the player build. The staff build excludes player-only game code. Both static builds passed locally. Neither server is intended for public hosting.

Seventh staging migration 20261213083544_live_practice applied once. Check publication membership for public.practice_signals only among the new tables, authenticated SELECT with owner RLS, and exact websocket origin in the CSP. The allowlist includes live.mjs. On connection failure clients poll. To roll back client changes, restore the previous compatible bundle and retain additive tables and audit history. Staff can pause games during investigation. No paid services or public deployment enabled.

Eighth staging migration 20261213084058_daily_cup applied once. Use the migration list to check history before any changes. The previous client defaults to exact selections and remains compatible. Pause Sum Sprint to disable new Cup submissions during an incident. Preserve score history, Auth and wallet records during rollback. No production deployment.

Ninth staging migration 20261213084819_timed_rounds applied once. The public practice_hub wrapper now dispatches through aurum.timed_hub. Older compatible clients may continue to use instant practice. In an emergency, pause affected games. To disable timer entry separately, restore the prior public.practice_hub invoker body pointing to aurum.hub and revoke authenticated execute on aurum.timed_hub in a reviewed migration. Preserve pending timer rows for recovery. Never replay the original schema migration.

After building the player bundle, python3 qa/anonymous.py verifies anonymous denial using the isolated staging publishable configuration. It does not create accounts or use staff credentials. The staging-only SQL fixture supabase/tests/read_batch.sql runs 25 serial reads and rolls back. Check overlap using its server timestamps before describing any run as concurrent.
