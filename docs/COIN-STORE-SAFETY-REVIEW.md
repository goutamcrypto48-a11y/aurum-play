# Coin-store safety review

The supplied ZIP has not been installed. It credits before verification, mixes purchased and sandbox credits, lacks an original-purchase reference for reversals and clips reversals to remaining balance. Its older client restores demo controls. Do not use it for real payments.

The legacy endpoint retirement migration 20261213181633_retire_legacy_credit_rpcs was applied to practice staging. The rollback-only fixture passed before and after migration. Direct client simulated top-ups, new conversion requests and controlled demos are disabled; historical records are preserved. No real payments, gateway key, HTTP extension or store schema were installed. Existing local database fixtures that exercise obsolete commands require updates before merging this branch. Full npm test and test:db were not rerun. No production release.

## Hosted regression verification
Updated rollback-only multiplayer and staff fixtures to seed historical virtual records without invoking retired purchase/conversion endpoints. Added the legacy guard to the normal SQL fixture directory and revised authentication preflight to require the old demo endpoint to be denied. All four hosted SQL checks passed. No durable test identities or ledger entries were inserted. Full npm and browser suites still require a separate run.

## Consolidated review branch
The latest demo-free player UI and client command guard are now present alongside the separate staff console, preserving staff role navigation and room monitoring. JavaScript, concurrency, and browser test sources were updated to exercise historical records in the disposable QA database instead of calling retired purchase, conversion, or demo endpoints. The full Node and browser test suites still require execution. This branch is not a production release and includes no real-money payment integration.
