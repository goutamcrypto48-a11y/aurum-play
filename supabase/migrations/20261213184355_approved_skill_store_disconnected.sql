-- Verification-first non-redeemable skill-content entitlements.
-- Default disconnected. No real payments or credentials in this migration.
-- No HTTP extension, network access or activation path is provided by this migration.
-- All purchased quantities are whole coins, independent of the practice ledger.
-- Locked disconnected configuration. A separately reviewed migration must implement
-- actual verified gateway ingestion; configuration alone cannot activate collection.
create table aurum.store_config (
 singleton boolean primary key default true check(singleton),
 url text not null default '' check(url=''),
 key text not null default '' check(key=''),
 enabled boolean not null default false check(not enabled)
);
insert into aurum.store_config default values;
create table aurum.store_entries (
 id uuid primary key, owner_id uuid not null references aurum.players,
 settlement_id uuid not null unique,
 coins integer not null check(coins between -100000 and 100000 and coins<>0),
 kind text not null check(kind in ('purchase','reversal')),
 original_purchase_id uuid unique references aurum.store_entries(id),
 approved_at timestamptz not null, at timestamptz not null default clock_timestamp(),
 constraint chk_store_purchase_min check(kind <> 'purchase' or coins >= 200),
 check((kind='purchase' and coins>0 and original_purchase_id is null)
    or (kind='reversal' and coins<0 and original_purchase_id is not null))
);
create index store_entries_owner on aurum.store_entries(owner_id,at desc,id);
create table aurum.store_syncs(owner_id uuid primary key references aurum.players,at timestamptz not null);
-- A fixed cost for one optional ten-question arithmetic session; no prize or wallet reward.
create table aurum.store_skill_sessions (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references aurum.players,
 op uuid not null, cost integer not null default 1 check(cost=1),
 questions jsonb not null check(jsonb_typeof(questions)='array' and jsonb_array_length(questions)=10),
 created_at timestamptz not null default clock_timestamp(),completed_at timestamptz,
 score integer check(score between 0 and 10),unique(owner_id,op),
 check((completed_at is null)=(score is null))
);
create unique index store_skill_one_open on aurum.store_skill_sessions(owner_id) where completed_at is null;
alter table aurum.store_config enable row level security;
alter table aurum.store_entries enable row level security;
alter table aurum.store_syncs enable row level security;
alter table aurum.store_skill_sessions enable row level security;
revoke all on table aurum.store_config,aurum.store_entries,aurum.store_syncs,aurum.store_skill_sessions from public,anon,authenticated,service_role;

create function aurum.store_ready() returns boolean language sql stable set search_path='' as $$
 select false
$$;
-- Intentionally unavailable until a separately audited approval-only settlement interface exists.
create function aurum.store_fetch(code uuid) returns jsonb language plpgsql set search_path='' as $$
begin
 raise exception 'Coin store is not connected';
end $$;

create function aurum.store_net(u uuid) returns bigint language sql stable set search_path='' as $$
 select coalesce((select sum(coins) from aurum.store_entries where owner_id=u),0)
      - coalesce((select sum(cost) from aurum.store_skill_sessions where owner_id=u),0)
$$;
create function aurum.store_balance(u uuid) returns bigint language sql stable set search_path='' as $$
 select greatest(0,aurum.store_net(u))
$$;
-- Explicit approved status, player binding and immutable settlement reference.
-- The old feed is rejected; full reversals require a matching original purchase.
create function aurum.store_apply(u uuid,entries jsonb) returns bigint language plpgsql set search_path='' as $$
declare e jsonb; code uuid; eid uuid; sid uuid; orig uuid; n integer; kind_name text;
 approved timestamptz; previous aurum.store_entries; original aurum.store_entries; total bigint:=0;
begin
 if entries is null or jsonb_typeof(entries)<>'array' or octet_length(entries::text)>262144 then raise exception 'Invalid approved feed';end if;
 if jsonb_array_length(entries)>1000 then raise exception 'Approved feed requires pagination';end if;
 select p.code into code from aurum.players p where p.id=u for update;
 if not found then raise exception 'Account unavailable';end if;
 for e in select value from jsonb_array_elements(entries) order by case when value->>'kind'='purchase' then 0 else 1 end loop
  if jsonb_typeof(e)<>'object' or e->>'status' is distinct from 'approved'
     or e->>'player' is distinct from code::text or jsonb_typeof(e->'coins') is distinct from 'number'
     or coalesce(e->>'coins','') !~ '^-?[0-9]{1,6}$' then raise exception 'Invalid approved feed';end if;
  eid:=(e->>'id')::uuid;sid:=(e->>'settlement_id')::uuid;orig:=(e->>'original_purchase_id')::uuid;
  n:=(e->>'coins')::integer;kind_name:=e->>'kind';approved:=(e->>'approved_at')::timestamptz;
  if eid is null or sid is null or approved is null or not isfinite(approved) or approved>clock_timestamp()+interval '5 minutes'
     or not coalesce((kind_name='purchase' and n between 200 and 100000 and orig is null)
           or (kind_name='reversal' and n between -100000 and -200 and orig is not null),false)
  then raise exception 'Invalid approved feed';end if;
  select * into previous from aurum.store_entries where id=eid;
  if found then
   if (previous.owner_id,previous.settlement_id,previous.coins,previous.kind,previous.original_purchase_id,previous.approved_at)
      is distinct from (u,sid,n,kind_name,orig,approved) then raise exception 'Conflicting approved entry';end if;
   continue;
  end if;
  if kind_name='reversal' then
   select * into original from aurum.store_entries where id=orig and owner_id=u and kind='purchase';
   if not found or n<>-original.coins or approved<original.approved_at then raise exception 'Invalid linked reversal';end if;
  end if;
  insert into aurum.store_entries(id,owner_id,settlement_id,coins,kind,original_purchase_id,approved_at)
   values(eid,u,sid,n,kind_name,orig,approved);
  total:=total+n;
 end loop;
 return total;
end $$;

alter function aurum.summary(uuid,integer) rename to summary_base;
create function aurum.summary(u uuid,page_no integer) returns jsonb language sql set search_path='' as $$
 select jsonb_set(s,'{player,coins}',to_jsonb(aurum.store_balance(u)))||jsonb_build_object(
  'store_enabled',aurum.store_ready(),
  'store_url',case when aurum.store_ready() then (select url from aurum.store_config where singleton) else null end,
  'store_shortfall',greatest(0,-aurum.store_net(u)),
  'store_last_sync',(select at from aurum.store_syncs where owner_id=u),
  'store',(select coalesce(jsonb_agg(to_jsonb(x) order by at desc,id),'[]'::jsonb)
     from (select id,coins,kind,at,original_purchase_id from aurum.store_entries where owner_id=u order by at desc,id limit 10)x),
  'store_skill',(select to_jsonb(t)-'owner_id'-'op' from aurum.store_skill_sessions t where owner_id=u order by (completed_at is null) desc,created_at desc,id limit 1))
 from aurum.summary_base(u,page_no) s
$$;

create function aurum.store_sync(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); a aurum.players; cfg aurum.rules; added bigint:=0;
 session_row aurum.store_skill_sessions; qs jsonb; answers jsonb; score_n integer; sid uuid;
begin
 if act is null or act not in ('read','sync','start_skill','finish_skill') or p is null or jsonb_typeof(p)<>'object'
    or octet_length(p::text)>4000 or (act<>'read' and k is null) then raise exception 'Invalid command';end if;
 if exists(select from aurum.staff where id=u) then raise exception 'Use a separate player account';end if;
 select * into a from aurum.players where id=u for update;
 if not found then raise exception 'Consent required';end if;
 if a.suspended then raise exception 'Account suspended' using errcode='42501';end if;
 if act='read' then return aurum.summary(u,0);end if;
 if act='sync' then
  if not aurum.store_ready() then raise exception 'Coin store is not connected';end if;
  if exists(select from aurum.store_syncs where owner_id=u and at>clock_timestamp()-interval '30 seconds') then
   return aurum.summary(u,0)||jsonb_build_object('store_added',0,'store_throttled',true);end if;
  added:=aurum.store_apply(u,aurum.store_fetch(a.code));
  insert into aurum.store_syncs values(u,clock_timestamp()) on conflict(owner_id) do update set at=excluded.at;
  return aurum.summary(u,0)||jsonb_build_object('store_added',added);
 end if;
 if act='start_skill' then
  if p->>'consent' is distinct from 'fixed-skill-access-v1' then raise exception 'Confirm fixed skill session access';end if;
  if exists(select from aurum.store_skill_sessions where owner_id=u and (op=k or completed_at is null)) then return aurum.summary(u,0);end if;
  select * into strict cfg from aurum.rules;
  if cfg.maintenance or a.excluded_until>now() then raise exception 'Play paused';end if;
  if aurum.store_net(u)<1 then raise exception 'Insufficient purchased skill credits';end if;
  select jsonb_agg(jsonb_build_object('a',10+floor(random()*80)::integer,'b',10+floor(random()*80)::integer) order by i)
   into qs from generate_series(1,10) i;
  insert into aurum.store_skill_sessions(owner_id,op,questions) values(u,k,qs);
  return aurum.summary(u,0);
 end if;
 sid:=(p->>'id')::uuid;
 select * into session_row from aurum.store_skill_sessions where id=sid and owner_id=u for update;
 if not found then raise exception 'Skill session unavailable';end if;
 if session_row.completed_at is not null then return aurum.summary(u,0);end if;
 answers:=p->'answers';
 if answers is null or jsonb_typeof(answers)<>'array' then raise exception 'Provide ten answers';end if;
 if jsonb_array_length(answers)<>10 then raise exception 'Provide ten answers';end if;
 if exists(select from jsonb_array_elements(answers) x where jsonb_typeof(x)<>'number' or x::text !~ '^[0-9]{1,3}$') then raise exception 'Invalid answers';end if;
 select count(*)::integer into score_n from generate_series(0,9)i
   where (answers->>i)::int=(session_row.questions->i->>'a')::int+(session_row.questions->i->>'b')::int;
 update aurum.store_skill_sessions set score=score_n,completed_at=clock_timestamp() where id=sid;
 return aurum.summary(u,0);
end $$;

create function public.practice_store(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.store_sync(act,k,p)
$$;
revoke all on function aurum.store_ready(),aurum.store_fetch(uuid),aurum.store_net(uuid),aurum.store_balance(uuid),
 aurum.store_apply(uuid,jsonb),aurum.summary_base(uuid,integer),aurum.summary(uuid,integer),
 aurum.store_sync(text,uuid,jsonb),public.practice_store(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.store_sync(text,uuid,jsonb),public.practice_store(text,uuid,jsonb) to authenticated;
