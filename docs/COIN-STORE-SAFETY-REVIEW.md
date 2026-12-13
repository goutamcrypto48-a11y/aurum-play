# Coin-store safety review

The supplied ZIP has not been installed. It credits before verification, mixes purchased and sandbox credits, lacks an original-purchase reference for reversals and clips reversals to remaining balance. Its older client restores demo controls. Do not use it for real payments.

The legacy endpoint retirement migration 20261213181633_retire_legacy_credit_rpcs was applied to practice staging. The rollback-only fixture passed before and after migration. Direct client simulated top-ups, new conversion requests and controlled demos are disabled; historical records are preserved. No real payments, gateway key, HTTP extension or store schema were installed. Existing local database fixtures that exercise obsolete commands require updates before merging this branch. Full npm test and test:db were not rerun. No production release.
