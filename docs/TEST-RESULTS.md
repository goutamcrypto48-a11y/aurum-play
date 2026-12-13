# Evidence • 13 December 2026

- npm run verify on 09e8e99 passed 61 tests and rebuilt the 2,198,157-byte standalone file byte for byte.
- npm ci --prefix qa followed by npm run test:db runs a disposable PGlite PostgreSQL database with fixture auth users, sessions and claims. Eight scenarios passed plus archived practice_profile_isolation.sql. Covered all six solo result paths, two-player match and invite, replay, isolation, finance transitions, staff permissions, 3% daily compounding to 10,927.27, exclusion, rate and ledger consistency. Single connection, synthetic dates and simulated Auth. No live provider verification.
- npm audit in qa reported zero vulnerabilities. GitHub workflow is manual and no run was found for the starting head. No dispatch or free quota verification available through the connected tools.
