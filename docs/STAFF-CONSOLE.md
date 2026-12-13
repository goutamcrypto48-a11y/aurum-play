# Aurum Play staff console

Dedicated staff preview; runs `npm run verify && npm run build:staff` and serves only `output/staff`. The staff console is not the player site. Existing Supabase RPCs enforce verified identity, staff membership, role-based permission and MFA (aal2). A separate verified staff identity is required; do not assign an existing player account or embed credentials. Admin provisioning must be deliberate and authorized by the owner. No public signup. No money movement, real payment integration or outcome manipulation UI. 

Features: overview from recorded data, search, moderation, virtual promotional adjustments, sandbox request review, tickets, rules, game availability and notices via Control, audit history. Existing backend game availability covers seven authenticated titles; locally played arcade scores and planned titles are not server-controlled. Role-specific tabs and guarded server actions. Preview protection retained; no production promotion.

Verification: run full npm verify plus staff build and check hosted routes, MFA gate and actual authorized staff login separately.