-- Read-only staging authentication preflight. Run as the trusted database owner.
-- Never returns passwords, tokens, email addresses or user IDs.
-- The static access checks must all be true. Counts are informational only:
-- real email delivery, password recovery, two-player isolation and staff TOTP
-- still require acceptance tests using approved identities.
with expected_rpc(name) as (
  values ('review_coin_purchase'), ('practice_upi'), ('practice_utr_inquiry'), ('staff_review'), ('staff_access'), ('practice_payments'), ('practice_club'), ('practice_activity'), ('practice_center'), ('practice_challenge'),
         ('practice_cup'), ('practice_store'), ('staff_store_report'), ('practice_hub'),
         ('practice_room_action'), ('practice_staff_eligible'), ('staff_hub')
), exposed_rpc as (
  select p.oid, p.proname, p.prosecdef
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and
    (p.proname like 'practice_%' or p.proname in ('staff_hub','staff_store_report','staff_access','staff_review','review_coin_purchase'))
), app_tables as (
  select c.oid, c.relrowsecurity, n.nspname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r','p')
    and n.nspname in ('public','aurum','aurum_social')
)
select
  not exists (select 1 from expected_rpc e
    where not exists (select 1 from exposed_rpc r where r.proname = e.name))
    as expected_rpc_present,
  not exists (select 1 from exposed_rpc r
    where r.proname<>'practice_demo' and (r.prosecdef or has_function_privilege('anon',r.oid,'EXECUTE')
      or not has_function_privilege('authenticated',r.oid,'EXECUTE')))
    as rpc_invoker_and_authenticated_only,
  not has_function_privilege('authenticated','public.practice_demo(text,uuid,jsonb)','EXECUTE')
    and not has_function_privilege('authenticated','aurum.demo(text,uuid,jsonb)','EXECUTE')
    and not has_function_privilege('anon','public.practice_demo(text,uuid,jsonb)','EXECUTE') as retired_demo_denied,
  (select count(*) from app_tables) > 0 and
    not exists (select 1 from app_tables where not relrowsecurity)
    as app_tables_have_rls,
  not exists (select 1 from app_tables
    where has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
    as anonymous_table_access_denied,
  not exists (select 1 from app_tables where nspname in ('aurum','aurum_social')
    and has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
    as private_tables_direct_access_denied,
  (select count(*) from auth.users where email_confirmed_at is not null
    and not is_anonymous) as confirmed_users,
  (select count(*) from auth.mfa_factors where status = 'verified'
    and factor_type = 'totp') as verified_totp_factors,
  (select count(*) from aurum.staff) as staff_rows,
  (select count(*) from supabase_migrations.schema_migrations) as migration_count;
