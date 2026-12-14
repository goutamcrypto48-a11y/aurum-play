-- Direct UPI is a distinct merchant-mediated mode. No fabricated bank receipts.
alter table aurum.upi_merchant add column direct_enabled boolean not null default false;
alter table aurum.upi_checkout add column direct boolean not null default false;
create or replace function aurum.store_ready() returns boolean language sql stable set search_path='' as $$
 select exists(select from aurum.upi_merchant where singleton and direct_enabled)
$$;
create function aurum.mark_direct() returns trigger language plpgsql set search_path='' as $$
begin
 new.direct:=exists(select from aurum.upi_merchant where merchant=new.merchant and direct_enabled);
 return new;
end $$;
create trigger classify_checkout before insert on aurum.upi_checkout for each row execute function aurum.mark_direct();

-- Retain immutable positive and compensating entries. Never edit posted balances.
create table aurum.direct_events(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references aurum.upi_checkout, owner_id uuid not null references aurum.players,
 kind text not null check(kind in ('advance','deferred','confirm','reject','revoke')),
 coins int not null check(coins between -100000 and 100000),
 ending text not null check(ending ~ '^[0-9]{4}$'),
 actor uuid not null, op uuid not null, reason text,
 original uuid references aurum.direct_events,
 at timestamptz not null default clock_timestamp(),
 unique(order_id,kind),unique(actor,op),
 check((kind='advance' and coins>=200) or (kind='deferred' and coins=0) or
       (kind='confirm' and coins>=0) or (kind in ('reject','revoke') and coins<=0)),
 check((kind in ('advance','deferred'))=(original is null))
);
create unique index direct_claim_once on aurum.direct_events(order_id) where kind in ('advance','deferred');
create unique index direct_resolution_once on aurum.direct_events(order_id) where kind in ('confirm','reject');
create index direct_actor_history on aurum.direct_events(owner_id,at desc);
create index direct_blocklist on aurum.direct_events(owner_id) where kind in ('reject','revoke');
alter table aurum.direct_events enable row level security;
revoke all on aurum.direct_events from public,anon,authenticated,service_role;
create trigger immutable_direct before update or delete or truncate on aurum.direct_events
 for each statement execute function aurum.reject_history_edit();

create function aurum.prohibit_dual_post() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from aurum.upi_checkout where order_id=new.order_id and direct) then
  raise exception 'Direct UPI uses the manual review ledger';end if;
 return new;
end $$;
create trigger direct_only before insert on aurum.payment_receipts for each row execute function aurum.prohibit_dual_post();
create function aurum.instant_blocked(u uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from aurum.direct_events where owner_id=u and kind in ('reject','revoke'))
$$;
alter function aurum.store_net(uuid) rename to store_net_before_direct;
create function aurum.store_net(u uuid) returns bigint language sql stable set search_path='' as $$
 select aurum.store_net_before_direct(u)+coalesce((select sum(coins) from aurum.direct_events where owner_id=u),0)
$$;
-- Rebind even on installations caching the previous procedure OID.
create or replace function aurum.store_balance(u uuid) returns bigint language sql stable set search_path='' as $$
 select greatest(0,aurum.store_net(u))
$$;
alter function aurum.summary(uuid,integer) rename to summary_before_direct;
create function aurum.summary(u uuid,page_no integer) returns jsonb language sql set search_path='' as $$
 select aurum.summary_before_direct(u,page_no)||jsonb_build_object(
  'instant_blocked',aurum.instant_blocked(u),
  'provisional',coalesce((select sum(e.coins) from aurum.direct_events e join aurum.payment_orders o on o.id=e.order_id
      where e.owner_id=u and e.kind='advance' and o.state='pending'),0),
  'direct_history',coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from
    (select order_id,kind,coins,at from aurum.direct_events where owner_id=u order by at desc limit 10)x),'[]'::jsonb))
$$;
alter function aurum.upi_order(text,uuid,jsonb) rename to upi_order_before_direct;
revoke all on function aurum.upi_order_before_direct(text,uuid,jsonb) from public,anon,authenticated,service_role;
create function aurum.upi_order(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); v jsonb; oid uuid; blocked boolean; typ text; r aurum.payment_orders; direct_mode boolean;
begin
 v:=aurum.upi_order_before_direct(act,k,p);
 oid:=(v#>>'{order,id}')::uuid;
 blocked:=aurum.instant_blocked(u);
 select direct into direct_mode from aurum.upi_checkout where order_id=oid and actor=u;
 if direct_mode and act='submit' then
  select * into strict r from aurum.payment_orders where id=oid and owner_id=u for update;
  if r.state='pending' and not exists(select from aurum.direct_events where order_id=oid) then
   insert into aurum.direct_events(order_id,owner_id,kind,coins,ending,actor,op)
   values(oid,u,case when blocked then 'deferred' else 'advance' end,
      case when blocked then 0 else r.coins end,right(p->>'utr',4),u,k);
   update aurum.payment_orders set next_check=null,lease=null,updated_at=clock_timestamp() where id=oid;
  end if;
 end if;
 if direct_mode then
  select kind into typ from aurum.direct_events where order_id=oid order by at desc limit 1;
  v:=jsonb_set(v,'{order}',(v->'order')||jsonb_build_object('direct',true,'audit',typ));
 end if;
 if not coalesce(direct_mode,exists(select from aurum.upi_merchant where direct_enabled)) then return v;end if;
 return v||jsonb_build_object('blocked',blocked,'direct',coalesce(direct_mode,
    exists(select from aurum.upi_merchant where direct_enabled)));
end $$;
create or replace function public.practice_upi(act text,k uuid,p jsonb) returns jsonb language sql security invoker
 set search_path='' as $$select aurum.upi_order(act,k,p)$$;

-- The reviewer supplies the entire reference from their account statement on
-- confirmation. Only the last four digits appear in the queue. Never log a full UTR.
create function aurum.review_coin_purchase(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); r aurum.payment_orders; first_entry aurum.direct_events;
 oid uuid; ref text; why text; prior aurum.direct_events; delta int; target text; linked uuid;
begin
 if auth.jwt()->>'aal' is distinct from 'aal2' or exists(select from aurum.players where id=u) then
  raise exception 'Finance MFA required' using errcode='42501';end if;
 perform 1 from aurum.staff where id=u and role in ('finance','super') for share;
 if not found then raise exception 'Finance MFA required' using errcode='42501';end if;
 if act is null or act not in ('confirm','reject','revoke') or k is null or jsonb_typeof(p) is distinct from 'object'
  or octet_length(p::text)>650 or p-array['id','reason','utr']<>'{}'::jsonb or jsonb_typeof(p->'reason') is distinct from 'string'
  then raise exception 'Invalid review';end if;
 oid:=(p->>'id')::uuid;why:=btrim(p->>'reason');ref:=p->>'utr';
 if length(why) not between 5 and 220 or why~'[0-9]{12}' then raise exception 'Give a reason without a full UTR';end if;
 select * into strict r from aurum.payment_orders where id=oid for update;
 perform 1 from aurum.players where id=r.owner_id for update;
 select * into strict first_entry from aurum.direct_events where order_id=oid and kind in ('advance','deferred');
 if act='confirm' then
  if jsonb_typeof(p->'utr') is distinct from 'string' or ref!~'^[0-9]{12}$' or not exists(
   select from aurum.order_references z join aurum.upi_checkout c using(order_id)
    join aurum.upi_merchant m on m.merchant=c.merchant
   where z.order_id=oid and z.digest=aurum.upi_digest(m.utr_key,ref))
   then raise exception 'Statement reference does not match' using errcode='PT422';end if;
 elsif p?'utr' then raise exception 'Unexpected field';end if;
 select * into prior from aurum.direct_events where actor=u and op=k;
 if found then
  if (prior.order_id,prior.kind,prior.reason) is distinct from (oid,act,why) then raise exception 'Review conflict';end if;
  return jsonb_build_object('id',oid,'state',r.state,'change',prior.coins);
 end if;
 if (act='revoke' and r.state<>'approved') or (act<>'revoke' and r.state<>'pending') then
  raise exception 'Already reviewed' using errcode='PT409';end if;
 perform aurum.once_only(u,k,'direct_'||act,p-'utr');
 target:=case act when 'confirm' then 'approved' when 'reject' then 'rejected' else 'reversed' end;
 delta:=case act when 'confirm' then r.coins-first_entry.coins when 'reject' then -first_entry.coins else -r.coins end;
 linked:=first_entry.id;
 if act='revoke' then select id into strict linked from aurum.direct_events where order_id=oid and kind='confirm';end if;
 insert into aurum.direct_events(order_id,owner_id,kind,coins,ending,actor,op,reason,original)
 values(oid,r.owner_id,act,delta,first_entry.ending,u,k,why,linked);
 update aurum.payment_orders set state=target,next_check=null,lease=null,updated_at=clock_timestamp() where id=oid;
 insert into aurum.payment_log(order_id,event,reference) values(oid,target,k);
 return jsonb_build_object('id',oid,'state',target,'change',delta);
end $$;
create function public.review_coin_purchase(act text,k uuid,p jsonb) returns jsonb language sql security invoker
 set search_path='' as $$select aurum.review_coin_purchase(act,k,p)$$;

-- No client-selected identity, separate feed, or money-moving sync command.
alter function aurum.store_sync(text,uuid,jsonb) rename to store_sync_before_direct;
revoke all on function aurum.store_sync_before_direct(text,uuid,jsonb) from public,anon,authenticated,service_role;
create function aurum.store_sync(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); v jsonb;
begin
 if act='sync' and exists(select from aurum.upi_merchant where direct_enabled) then
  v:=aurum.store_sync_before_direct('read',k,'{}');
  if p is distinct from jsonb_build_object('player',v#>>'{player,code}') then
    raise exception 'Player reference mismatch' using errcode='42501';end if;
  return v;
 end if;
 return aurum.store_sync_before_direct(act,k,p);
end $$;
create or replace function public.practice_store(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.store_sync(act,k,p)
$$;

alter function aurum.payment_history(text,uuid,jsonb) rename to payment_history_before_direct;
revoke all on function aurum.payment_history_before_direct(text,uuid,jsonb) from public,anon,authenticated,service_role;
create function aurum.payment_history(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v jsonb:=aurum.payment_history_before_direct(act,k,p); items jsonb; booked bigint; pending bigint;
begin
 if v->>'section'='orders' then
  select coalesce(jsonb_agg(case when a.kind is null then x else x||jsonb_build_object(
   'direct',true,'audit',a.kind,'ending',a.ending,'purchase_id',b.id,'return_id',c.id) end order by n),'[]'::jsonb)
  into items from jsonb_array_elements(v->'rows') with ordinality t(x,n)
  left join lateral (select kind,ending from aurum.direct_events where order_id=(x->>'id')::uuid order by at desc limit 1)a on true
  left join aurum.direct_events b on b.order_id=(x->>'id')::uuid and b.kind='confirm'
  left join aurum.direct_events c on c.order_id=(x->>'id')::uuid and c.kind='revoke';
  v:=jsonb_set(v,'{rows}',items);
 end if;
 if v->>'staff'='true' then
  select coalesce(sum(e.coins) filter(where o.state='approved'),0),coalesce(sum(e.coins) filter(where o.state='pending'),0)
   into booked,pending from aurum.direct_events e join aurum.payment_orders o on o.id=e.order_id;
  v:=jsonb_set(v,'{summary,difference}',to_jsonb((v#>>'{summary,difference}')::bigint-booked));
  v:=jsonb_set(v,'{summary,provisional}',to_jsonb(pending));
 end if;
 return v||jsonb_build_object('direct',exists(select from aurum.upi_merchant where direct_enabled));
end $$;
create or replace function public.practice_payments(act text,k uuid,p jsonb) returns jsonb language sql security invoker
 set search_path='' as $$select aurum.payment_history(act,k,p)$$;
revoke all on function aurum.mark_direct(),aurum.prohibit_dual_post(),aurum.instant_blocked(uuid),aurum.store_net(uuid),
 aurum.summary(uuid,integer),aurum.upi_order(text,uuid,jsonb),aurum.review_coin_purchase(text,uuid,jsonb),
 public.review_coin_purchase(text,uuid,jsonb),aurum.store_sync(text,uuid,jsonb),aurum.payment_history(text,uuid,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function aurum.upi_order(text,uuid,jsonb),aurum.review_coin_purchase(text,uuid,jsonb),
 public.review_coin_purchase(text,uuid,jsonb),aurum.store_sync(text,uuid,jsonb),aurum.payment_history(text,uuid,jsonb) to authenticated;

-- Keep original binding and evidence rules for every provider order. Only a
-- matching immutable MFA decision can finalize a merchant-reviewed order.
create or replace function aurum.freeze_order() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.id,new.owner_id,new.coins,new.merchant,new.created_at) is distinct from
    (old.id,old.owner_id,old.coins,old.merchant,old.created_at) or
    (new.state<>old.state and not ((old.state='pending' and new.state in ('approved','failed','rejected'))
       or (old.state='approved' and new.state in ('refunded','reversed'))))
 then raise exception 'Payment binding is immutable'; end if;
 if new.state=old.state then return new;end if;
 if exists(select from aurum.upi_checkout where order_id=old.id and direct) then
  if new.state='failed' and not exists(select from aurum.order_references where order_id=old.id) then return new;end if;
  if not exists(select from aurum.direct_events d join aurum.operations a on a.actor=d.actor and a.op=d.op
       join aurum.order_references r on r.order_id=d.order_id
       where d.order_id=old.id and d.owner_id=old.owner_id and d.actor<>old.owner_id
        and a.action='direct_'||d.kind and d.kind=case new.state when 'approved' then 'confirm'
             when 'reversed' then 'revoke' when 'rejected' then 'reject' end)
    then raise exception 'Matching manual decision required';end if;
 elsif new.state in ('approved','refunded','reversed') and not exists(
   select from aurum.payment_receipts r join aurum.store_entries e on e.id=r.id where r.order_id=old.id
   and r.kind=case new.state when 'approved' then 'purchase' when 'refunded' then 'refund' else 'reversal' end
 ) then raise exception 'Matching receipt required';end if;
 return new;
end $$;
