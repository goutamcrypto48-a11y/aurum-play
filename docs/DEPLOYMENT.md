# Deployment gate

No hosting activated. Use existing isolated Supabase Auth and RPCs with static frontend hosting only if free quotas and plan terms permit. No Railway server required. Use only AURUM_STAGING_PUBLISHABLE_KEY for project xjhikjtwxucpzewlferh. Never supply a service credential to the client.

Staging versions 20261212161220, 20261213061241, 20261213073719 and 20261213073858 are applied. Never replay the earlier draft 20261213072720. For a new environment compare migration versions first. Verify private schemas are excluded from API exposure, confirm an encrypted database backup and rehearse restore into a disposable database. Apply pending SQL once as an atomic migration. Confirm function grants, RLS, staff roles assigned by a trusted database owner only, active Auth sessions, MFA, email settings, advisors and concurrent tests. Never replay archived migrations on the existing database.

Rollback before release by aborting the migration transaction. After release disable entry points, revoke authenticated access to hub functions and restore the last verified build. Preserve all audit and ledger rows. Restore from the verified backup in isolation and reconcile writes before cutover. Do not deploy either development server. Vercel last, only after all acceptance checks pass.
