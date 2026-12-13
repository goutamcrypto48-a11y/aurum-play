-- Keep session failures inside the exception handler to return zero visible profiles.
create or replace function aurum.can_edit_profile() returns boolean language plpgsql stable security definer set search_path='' as $$
declare u uuid;
begin
 u:=aurum.identity();
 return not exists(select from aurum.players where id=u and suspended)
    and not exists(select from aurum.staff where id=u);
exception when insufficient_privilege then return false;
end $$;
-- The restrictive active_session policy already checks the verified JWT once per statement.
alter policy own_profile_select on public.practice_profiles using ((select auth.uid())=user_id);
alter policy own_profile_insert on public.practice_profiles with check ((select auth.uid())=user_id);
alter policy own_profile_update on public.practice_profiles using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table aurum.demos (
 code uuid primary key default gen_random_uuid(), host uuid not null references aurum.staff,
 participant uuid references aurum.players, consented_at timestamptz, expires timestamptz not null default now()+interval '30 minutes',
 result text not null default 'ready' check(result in ('ready','win','loss','draw','closed')),
 stars int not null default 0 check(stars between 0 and 999), revision int not null default 0
);
create index demo_host on aurum.demos(host,expires);
create index demo_guest on aurum.demos(participant);
alter table aurum.demos enable row level security;
revoke all on aurum.demos from public,anon,authenticated,service_role;

create function aurum.demo(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); manager boolean; d aurum.demos;
begin
 manager:=exists(select from aurum.staff where id=u and role='super') and coalesce(auth.jwt()->>'aal'='aal2',false);
 if not manager and (exists(select from aurum.staff where id=u) or not exists(select from aurum.players where id=u and not suspended and coalesce(excluded_until<=now(),true))) then raise exception 'Demo unavailable'; end if;
 if exists(select from aurum.rules where maintenance) then raise exception 'Maintenance'; end if;
 if act='create' and manager then
   if aurum.once_only(u,k,'demo_create',p) then
     insert into aurum.demos(host,code) values(u,k) returning * into d;
   else select * into strict d from aurum.demos where code=k and host=u and expires>now(); end if;
 else
   select * into strict d from aurum.demos where code=(p->>'code')::uuid and expires>now() for update;
   if act='join' and not manager and p->>'consent'='controlled-demo-v1' and d.participant is null and d.result='ready' then
     perform aurum.once_only(u,k,'demo_join',p);
     update aurum.demos set participant=u,consented_at=now(),revision=revision+1 where code=d.code returning * into d;
   elsif u is distinct from d.participant and u<>d.host then raise exception 'Private demo';
   elsif act='read' then null;
   elsif (act='closed' or (manager and d.host=u and act in ('win','loss','draw','ready') and d.participant is not null))
     and d.result<>'closed' and d.revision=(p->>'revision')::int then
     if not aurum.once_only(u,k,'demo_'||act,p) then raise exception 'Refresh demo'; end if;
     update aurum.demos set result=act,stars=case when act in ('ready','closed') then 0 else (p->>'stars')::int end,
       revision=revision+1 where code=d.code returning * into d;
   else raise exception 'Refresh demo'; end if;
 end if;
 return (to_jsonb(d)-'host'-'participant')||jsonb_build_object('controlled',true,'joined',d.participant is not null);
end $$;
create function public.practice_demo(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.demo(act,k,p)
$$;
revoke all on function aurum.demo(text,uuid,jsonb), public.practice_demo(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.demo(text,uuid,jsonb), public.practice_demo(text,uuid,jsonb) to authenticated;
