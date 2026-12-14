# Aurum Play staff console

> [Latest protected staging and recovery](PAYMENT-AUDIT-2026-12-14.md) · 15 migrations, protected payment history and offline reconciliation tests. Production and live payment processing remain on hold. Earlier versions and counts below are historical.

Dedicated staff preview; runs `npm run verify && npm run build:staff` and serves only `output/staff`. The staff console is not the player site. Existing Supabase RPCs enforce verified identity, staff membership, role-based permission and MFA (aal2). A separate verified staff identity is required; do not assign an existing player account or embed credentials. Admin provisioning must be deliberate and authorized by the owner. No public signup. No money movement, real payment integration or outcome manipulation UI. 

Features: overview from recorded data, search, moderation, virtual promotional adjustments, sandbox request review, tickets, rules, game availability and notices via Control, audit history. Existing backend game availability covers seven authenticated titles; locally played arcade scores and planned titles are not server-controlled. Role-specific tabs and guarded server actions. Preview protection retained; no production promotion.

Verification: run full npm verify plus staff build and check hosted routes, MFA gate and actual authorized staff login separately.

## Admin expansion · 13 December 2026
Staging migration adds super-admin-only ledger-linked corrections for positive sandbox/promotional credits, reversible account closure, and room/activity monitoring for super/moderator. Original entries and audit history retained, duplicates rejected, wallet balances cannot go negative. A closed account is not hard-deleted. Private Tic-tac-toe and private challenge room creation requires 1,000 available practice plus promotional points (100,000 hundredths); no fee or stake, no real-money credits, public practice matching exempt. Room monitoring reports recent 60 rooms, active timed rounds and today's recorded completed solo rounds, with no private invite or spectator credentials or unfinished picks. UTC day. Real gateway and UTR verification are not connected to this practice-only service. No outcome controls. Run rollback-only `supabase/tests/staff_expansion.sql` in staging and test actual staff account separately.
