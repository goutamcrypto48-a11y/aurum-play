-- Never start collection without an eligible verified TOTP reviewer. This
-- does not enable a merchant or prevent reporting an already initiated payment.
create function aurum.direct_reviewer_ready() returns boolean language sql stable set search_path='' as $$
 select exists(
  select from aurum.staff s join auth.users u on u.id=s.id
   join auth.mfa_factors f on f.user_id=s.id
  where s.role in ('super','finance') and u.email_confirmed_at is not null
   and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now())
   and f.status='verified' and f.factor_type='totp'
   and not exists(select from aurum.players p where p.id=s.id)
 )
$$;
revoke all on function aurum.direct_reviewer_ready() from public,anon,authenticated,service_role;
create or replace function aurum.store_ready() returns boolean language sql stable set search_path='' as $$
 select exists(select from aurum.upi_merchant where singleton and direct_enabled)
  and aurum.direct_reviewer_ready()
$$;
