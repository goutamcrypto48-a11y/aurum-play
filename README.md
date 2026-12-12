# Aurum Play - V3 White & Champagne

Private, nonfinancial practice-mode development snapshot. This commit imports the byte-verified standalone V3 customer preview, all seven runtime WebP artworks, the original logo, a separate read-only admin preview, and the new isolated account settings staging module. No payments, purchased stakes, redeemable balances, cash payouts or financial Compound services are implemented or authorized.

## Run locally

Node.js 20 or later; no package dependencies. Run each in a separate terminal:

- `npm run dev -- --host 127.0.0.1` (customer preview, port 5173)
- `npm run admin:preview` (read-only local admin development preview, port 5181)
- `npm run account:staging` (separate account settings development preview, port 5182)

The account preview accepts only the new staging project's publishable key via AURUM_STAGING_PUBLISHABLE_KEY. Use an existing verified staging user for live testing. Do not use a service-role key. Session tokens are memory-only. No public signup or password recovery is available. Account settings do not connect to game balances or local game identity.

## Verification and limitations

The original standalone HTML is byte-identical to the existing tested V3 file. All seven runtime images have verified Git blob checksums. The full local editable source snapshot with the new account module passed 56 automated tests; the complete modular source and full local test suite are not yet imported into this repository. The folder source-import contains verified partial editable source only, not a build target. Do not claim that the repository contains the full modular source or all its tests. The original PNG artwork masters are retained in the local archive.

The Supabase profile schema and row-isolation regression test from earlier commits remain intact. Live sign-in, visual browser testing, authorized social multiplayer, production admin authorization, and deployment remain incomplete. The local admin preview must not be published. Vercel is deferred until the final release phase. Do not touch RailFeasto resources.

See docs/CURRENT-STATE.md for the authoritative checkpoint. Historical docs do not override this checkpoint.
