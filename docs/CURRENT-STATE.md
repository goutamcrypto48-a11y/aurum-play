# Aurum Play checkpoint - 2026-12-13

Authoritative development branch: feature/verified-friends-practice in private repository goutamcrypto48-a11y/aurum-play. Main remains the original standalone preview. This branch restores the complete editable runtime, including nine JS modules, five CSS files, modular HTML, seven WebP images and one SVG logo. All 23 runtime file hashes match the recovered original source. All five customer test files, account and admin modules and their tests, and the build tools also match the recovered source. PNG masters and historical design files remain preserved in the user's source archive and are not required to run the app.

## Verified on this checkpoint
- The Supabase staging project has the private profile and nonfinancial social room migrations. The actual applied social SQL has been copied verbatim into the repo; do not replay it on existing staging.
- Verified account settings staging has an authenticated two-player tic-tac-toe UI and server-side room RPC. Create/join/get/move/cancel actions validate membership, turn, revision and outcome. No stakes or balance changes.
- On a local checkout assembled from files whose Git hashes match the branch, 61 automated tests passed (all 60 recovered tests plus standalone integrity). Customer source checks passed; the generated standalone preview was byte-identical to dist/index.html (Git blob ff420b83096c6a8abea394b26dfe6d9ebc47bd72).
- Use npm run verify for the full regression suite, source checks, build and byte comparison. No hosted CI result is claimed.

## Release blockers
Live verified email/password login and two-user browser acceptance remain outstanding. The live social screen is currently separate from the local customer game shell. Public signup/password recovery and secure production admin authorization remain unimplemented. Do not publish either loopback-only development server. No deployment or production release has occurred. Do not touch RailFeasto, incur charges, or integrate payment, purchased stakes, cash redemption, financial Compound, or payouts. Vercel is last.
