# Aurum Play - V3 White & Champagne

Private nonfinancial practice-mode development snapshot. The original standalone preview in dist remains unchanged. The complete editable customer runtime and tests are available in source-import. The independent verified account and friends staging and read-only local admin preview remain isolated from practice credits.

## Run locally (Node.js 20+; no package dependencies)

- npm run dev -- --host 127.0.0.1 : original standalone preview (5173)
- npm run customer:dev -- --host 127.0.0.1 : editable customer app (5173; use only one preview at a time)
- npm run admin:preview : loopback-only read-only admin (5181)
- npm run account:staging : loopback-only verified account and friends preview (5182)
- npm run test : all customer, account, admin and standalone integrity tests
- npm run verify : tests, editable source checks, standalone build and byte comparison

The account staging adapter accepts only the isolated Supabase project's publishable key through AURUM_STAGING_PUBLISHABLE_KEY. Use existing verified staging accounts. No service-role keys, credentials, or tokens belong in GitHub. No public signup or password recovery. Sessions are memory-only. Practice credits are non-redeemable and local; online tic-tac-toe uses no credits or stakes.

## Status

61 automated tests passed in the hash-verified local branch layout, and the standalone rebuilt byte-for-byte. The complete runtime source is now present on this branch; PNG masters are retained separately in the user's original archive. Hosted CI, live login and two-browser tests, unified customer auth and production admin authorization, and deployment remain incomplete. Local admin and account servers must not be publicly deployed. No payments, purchased coins, cash value, financial Compound or payouts. Keep all client projects isolated; Vercel remains last.

See docs/CURRENT-STATE.md for the latest checkpoint.
