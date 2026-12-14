# Aurum Play • White & Champagne

> [14 December 2026 staging status and recovery](docs/RELEASE-2026-12-14.md) · Use the protected player and staff builds. The current branch has 13 staging migrations. Live payments and production remain disabled. Run QA_FULL=1 npm run test:arcade for all four viewport widths. Use npm run build:player and npm run build:staff for separate deployable outputs.

Free practice only. The original V3 arcade remains byte-identical. The verified player hub and staff console use the isolated staging project's Auth and PostgreSQL functions. No payments, stakes on verified games, bank transfers or cash value.

## Local development

Use Node 22 or newer. Set AURUM_STAGING_PUBLISHABLE_KEY in the process environment for the verified clients. Never use a secret or service key.

- npm run account:staging starts the player hub on 127.0.0.1 port 5182.
- npm run staff:staging starts the separate console on 127.0.0.1 port 5183. A staff row and verified authenticator are required.
- npm run customer:dev starts the editable offline arcade on port 5173. npm run dev serves its standalone version. Use only one at a time.
- npm run admin:preview is the legacy read-only mock, separate from staff operations.
- npm run verify checks the baseline and client tests and rebuilds the standalone preview.
- npm ci --prefix qa installs locked test dependencies. Run npm run test:db and npm run test:browser. Set CHROMIUM_PATH to a Chromium executable if outside /usr/bin/chromium.

See docs/CURRENT-STATE.md and docs/DEPLOYMENT.md before any release. Do not publicly deploy local servers.
