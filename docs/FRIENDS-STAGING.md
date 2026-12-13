# Verified friends practice staging

A separate authenticated two-player tic-tac-toe screen in account-staging is connected to the isolated Supabase room RPC. The server validates turns, membership, revisions and outcome; no stakes, purchase, cash value, fees, prizes or payouts. The applied migration is archived in supabase/migrations.

The current branch includes all recovered original test files. 61 tests passed in the hash-verified local branch layout. Live verified login and two-browser acceptance remain unverified; online friends is not yet merged into the customer shell. Do not deploy loopback-only admin or account servers publicly. See docs/CURRENT-STATE.md.
