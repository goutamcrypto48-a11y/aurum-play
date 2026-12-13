# Aurum Play editable runtime

The branch restores the original modular customer preview under source-import/dist, including all 9 JS modules, 5 CSS files, HTML and runtime artwork. All module and asset Git blob hashes match the locally recovered V3 source. The original standalone dist/index.html remains unchanged.

Run from repository root using Node.js 20+:

- npm run customer:dev -- --host 127.0.0.1
- npm run customer:check
- npm run customer:build

The customer app is a local practice-only preview, independent of verified social/account staging. No real-money or purchased stakes are supported. The admin preview is loopback-only and must not be made public. The social-room SQL is archived directly from the already-applied staging migration; do not replay it on the existing staging database.

Full local source ran 60 tests successfully; the remote test suite is not yet complete or CI-verified. Live authentication, two-browser online matches, production admin authorization and deployment remain release blockers. Keep RailFeasto isolated. No paid resources or payment integration.
