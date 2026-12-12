-- Aurum Play: private personal profiles for nonfinancial practice mode.
-- No stakes, balances, payouts, financial data or privileged role assignment.
create table public.practice_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 48 and display_name = btrim(display_name)),
  locale text not null default 'en' check (locale in ('en','hi')),
  reduced_motion boolean not null default false,
  sound_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.practice_profiles enable row level security;
revoke all on table public.practice_profiles from public, anon, authenticated, service_role;
grant select on table public.practice_profiles to authenticated;
grant insert (user_id, display_name, locale, reduced_motion, sound_enabled) on table public.practice_profiles to authenticated;
grant update (display_name, locale, reduced_motion, sound_enabled) on table public.practice_profiles to authenticated;
create policy own_profile_select on public.practice_profiles for select to authenticated
using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') = 'false');
create policy own_profile_insert on public.practice_profiles for insert to authenticated
with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') = 'false');
create policy own_profile_update on public.practice_profiles for update to authenticated
using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') = 'false')
with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') = 'false');
comment on table public.practice_profiles is 'Private player identity and accessibility preferences for free practice mode. No monetary or financial data.';
