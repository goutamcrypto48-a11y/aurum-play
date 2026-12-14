# Remaining work

> [14 December 2026 staging status and recovery](RELEASE-2026-12-14.md) · Use the protected player and staff builds. The current branch has 13 staging migrations. Live payments and production remain disabled. Treat earlier counts, hosting statements and references to retired features below as historical.

1. Verify the player redirect allowlist and actual email delivery (PKCE links or the two prepared code templates) on xjhikjtwxucpzewlferh. Establish two consenting player test accounts, separate trusted staff enrollment and authenticator verification. Run real login, recovery, MFA, invitation and ordered review tests. Chrome extension context unavailable. Staging had no users on inspection.
2. Complete hosted concurrency, performance, recovery rehearsal, responsive visual review and expanded gameplay per FEATURE-CHECKLIST.md. Verify free Actions minutes and run manual verification.
3. Only after acceptance and hosting eligibility, deploy separate static builds to authorized targets with security headers and verify health, login, logout, gameplay and rollback. No paid resources.

The local mobile lobby, game choices and Compound UI have been reviewed. Verify the production domain on real devices after the outstanding Auth, hosting and acceptance gates. No custom gateway implementation is authorized for this stage.

Daily Cup and additional solo selections shipped to staging. All 17 timed solo choices are on staging. Remaining gameplay includes larger events, multiplayer variant parity and device acceptance. Confirm receipt, socket reconnect and countdown expiry using two physical devices. Verify an actual staff TOTP challenge before any release. Check permission and quota for the hosted concurrency run and rehearse provider recovery.

The next acceptance step is to confirm exact Auth redirects and exercise signup, email confirmation and recovery using approved test inboxes and an independent staff authenticator. Repeat account isolation and reconnect over the actual provider on two devices. Hosted batches executed sequentially. Repeat with measured overlap using approved sessions, validate restore from a protected provider export and verify available private Actions minutes. Keep Vercel last.
