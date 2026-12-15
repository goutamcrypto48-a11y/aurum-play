-- Disconnected staging. No browser writes, gateway secrets, outbound requests or scheduler.
-- The database owner can exercise this contract inside a rollback fixture. Do not grant
-- these write functions to a client, a staff role, or the public API service.
create table aurum.payment_orders (
 id uuid primary key, owner_id uuid not null references aurum.players,
 merchant uuid not null, coins integer not null check(coins between 200 and 100000),
 paise integer generated always as (coins*100) stored,
 state text not null default 'pending' check(state in ('pending','approved','failed','rejected','refunded','reversed')),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 checks integer not null default 0 check(checks between 0 and 12),
 next_check timestamptz default clock_timestamp(), lease uuid,
 check(state='pending' or (next_check is null and lease is null))
);
create index pay_player on aurum.payment_orders(owner_id,created_at desc,id desc);
create index pay_recent on aurum.payment_orders(created_at desc,id desc);
create index pay_due on aurum.payment_orders(next_check,id) where state='pending';
create table aurum.payment_receipts (
 id uuid primary key, order_id uuid not null references aurum.payment_orders,
 kind text not null check(kind in ('purchase','refund','reversal')),
 settlement_id uuid not null unique, approval_id uuid not null unique, receipt_id uuid not null unique,
 utr_digest text not null unique check(utr_digest ~ '^[0-9a-f]{64}$'),
 received_at timestamptz not null, approved_at timestamptz not null,
 original_id uuid unique references aurum.payment_receipts,
 check((kind='purchase')=(original_id is null)),
 check(isfinite(received_at) and isfinite(approved_at) and approved_at>=received_at),
 foreign key(id) references aurum.store_entries(id) deferrable initially deferred
);
create unique index pay_one_purchase on aurum.payment_receipts(order_id) where kind='purchase';
create unique index pay_one_return on aurum.payment_receipts(order_id) where kind<>'purchase';
create table aurum.payment_log(
 id uuid primary key default gen_random_uuid(),order_id uuid not null references aurum.payment_orders,
 event text not null check(event in ('pending','approved','rejected','failed','refunded','reversed','unavailable','duplicate','checking','review')),
 at timestamptz not null default clock_timestamp(),reference uuid,
 unique(order_id,event,reference)
);
create index pay_log_recent on aurum.payment_log(at desc,id desc);
create index pay_log_order on aurum.payment_log(order_id,at desc);
create index pay_log_alerts on aurum.payment_log(at desc) where event in ('duplicate','review');
alter table aurum.payment_orders enable row level security;
alter table aurum.payment_receipts enable row level security;
alter table aurum.payment_log enable row level security;
revoke all on aurum.payment_orders,aurum.payment_receipts,aurum.payment_log from public,anon,authenticated,service_role;
create trigger pay_receipts_immutable before update or delete or truncate on aurum.payment_receipts
 for each statement execute function aurum.reject_history_edit();
create trigger pay_log_immutable before update or delete or truncate on aurum.payment_log
 for each statement execute function aurum.reject_history_edit();

-- Prevent alternate insertion routes from bypassing the new proof requirement.
create function aurum.enforce_payment() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(
  select from aurum.payment_receipts r join aurum.payment_orders o on o.id=r.order_id
  where r.id=new.id and o.owner_id=new.owner_id and r.settlement_id=new.settlement_id
    and r.approved_at=new.approved_at and r.original_id is not distinct from new.original_purchase_id
    and ((new.kind='purchase' and r.kind='purchase' and new.coins=o.coins and o.state='pending')
      or (new.kind='reversal' and r.kind in ('refund','reversal') and new.coins=-o.coins and o.state='approved'
       and exists(select from aurum.payment_receipts b where b.id=r.original_id and b.order_id=r.order_id
           and b.kind='purchase' and b.approved_at<=r.received_at)))
 ) then raise exception 'Verified payment evidence required'; end if;
 return new;
end $$;
create trigger require_payment_evidence after insert on aurum.store_entries
 for each row execute function aurum.enforce_payment();

create function aurum.payment_open(oid uuid,player uuid,merchant_id uuid,quantity numeric)
returns void language plpgsql set search_path='' as $$
declare u uuid; existing aurum.payment_orders;
begin
 if oid is null or merchant_id is null or quantity is null or quantity<>trunc(quantity)
  or quantity not between 200 and 100000 then raise exception 'Invalid coin order';end if;
 select id into strict u from aurum.players where code=player and not suspended
  and coalesce(excluded_until<=now(),true) and not exists(select from aurum.staff where id=aurum.players.id) for share;
 insert into aurum.payment_orders(id,owner_id,merchant,coins) values(oid,u,merchant_id,quantity::int)
 on conflict do nothing;
 if found then
  insert into aurum.payment_log(order_id,event,reference) values(oid,'pending',oid);
 else
  select * into strict existing from aurum.payment_orders where id=oid;
  if (existing.owner_id,existing.merchant,existing.coins) is distinct from (u,merchant_id,quantity::int)
   then raise exception 'Order conflict';end if;
 end if;
end $$;

-- Limit worker requests, keep a crashed lease retryable, and send exhausted orders to review.
create function aurum.payment_claim(batch int) returns table(order_id uuid,lease_id uuid)
language plpgsql set search_path='' as $$
declare o aurum.payment_orders; token uuid;
begin
 if batch is null or batch not between 1 and 20 then raise exception 'Invalid batch';end if;
 perform pg_advisory_xact_lock(68004321);
 if exists(select from aurum.payment_log where event='checking' and at>clock_timestamp()-interval '30 seconds') then return;end if;
 for o in select * from aurum.payment_orders where state='pending' and next_check<=clock_timestamp()
  order by next_check,id limit batch for update skip locked loop
  token:=gen_random_uuid();
  if o.checks>=12 then
    update aurum.payment_orders set next_check=null,lease=null where id=o.id;
    insert into aurum.payment_log(order_id,event,reference) values(o.id,'review',token);
    continue;
  end if;
  update aurum.payment_orders set checks=checks+1,lease=token,
    next_check=clock_timestamp()+make_interval(secs=>least(3600,30*(1<<checks))) where id=o.id;
  insert into aurum.payment_log(order_id,event,reference) values(o.id,'checking',token);
  order_id:=o.id;lease_id:=token;return next;
 end loop;
end $$;
create function aurum.payment_wait(oid uuid,token uuid,outcome text) returns boolean
language plpgsql set search_path='' as $$
begin
 if outcome is null or outcome not in ('unavailable','pending','failed','rejected') then raise exception 'Invalid check';end if;
 update aurum.payment_orders set lease=null,updated_at=clock_timestamp(),
    state=case when outcome='unavailable' then 'pending' else outcome end,
    next_check=case when outcome in ('unavailable','pending') then next_check end
   where id=oid and state='pending' and lease=token and next_check>clock_timestamp();
 if not found then return false;end if;
 insert into aurum.payment_log(order_id,event,reference) values(oid,outcome,token);
 return true;
end $$;

-- Accept only the normalized output of a separately authenticated receipt and approval.
-- A UTR is represented only by a keyed digest. This function never authenticates a gateway.
create function aurum.payment_post(p jsonb) returns text language plpgsql set search_path='' as $$
declare o aurum.payment_orders; e aurum.payment_receipts; prior aurum.payment_receipts;
 parent aurum.payment_receipts; player_code uuid; next_state text; delta int;
begin
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>2200
  or p-array['id','order_id','kind','merchant','player','coins','paise','currency','settlement_id','approval_id',
    'receipt_id','utr_digest','received_at','approved_at','original_id','status','receipt_status']<>'{}'::jsonb
  or p->>'status' is distinct from 'approved' or p->>'receipt_status' is distinct from 'settled'
  or p->>'currency' is distinct from 'INR' or jsonb_typeof(p->'coins') is distinct from 'number'
  or jsonb_typeof(p->'paise') is distinct from 'number' or jsonb_typeof(p->'utr_digest') is distinct from 'string'
  or coalesce(p->>'received_at','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
  or coalesce(p->>'approved_at','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
 then raise exception 'Invalid payment evidence';end if;
 e:=jsonb_populate_record(null::aurum.payment_receipts,p);
 select * into strict o from aurum.payment_orders where id=e.order_id for update;
 select code into strict player_code from aurum.players where id=o.owner_id for update;
 if e.id is null or e.kind is null or e.kind not in ('purchase','refund','reversal') or e.approval_id is null
  or e.receipt_id is null or e.settlement_id is null or e.utr_digest!~'^[0-9a-f]{64}$'
  or p->>'merchant' is distinct from o.merchant::text or p->>'player' is distinct from player_code::text
  or p->>'coins' is distinct from o.coins::text or p->>'paise' is distinct from o.paise::text
  or e.received_at<o.created_at-interval '5 seconds' or e.approved_at<e.received_at
  or e.approved_at>clock_timestamp()+interval '5 seconds' or (e.kind='purchase')<>(e.original_id is null)
 then raise exception 'Unmatched payment evidence';end if;
 select * into prior from aurum.payment_receipts where id=e.id;
 if found and prior is not distinct from e then return 'replayed';end if;
 if e.kind='purchase' then
  next_state:='approved';delta:=o.coins;
 else
  select * into parent from aurum.payment_receipts where id=e.original_id and order_id=o.id and kind='purchase';
  if not found or e.received_at<parent.approved_at then raise exception 'Invalid original purchase';end if;
  next_state:=case when e.kind='refund' then 'refunded' else 'reversed' end;delta:=-o.coins;
 end if;
 if o.state in ('rejected','failed') then raise exception 'Closed order';end if;
 begin
  insert into aurum.payment_receipts select e.*;
 exception when unique_violation then
  insert into aurum.payment_log(order_id,event,reference) values(o.id,'duplicate',e.id) on conflict do nothing;
  return 'duplicate';
 end;
 insert into aurum.store_entries(id,owner_id,settlement_id,coins,kind,original_purchase_id,approved_at)
 values(e.id,o.owner_id,e.settlement_id,delta,case when delta>0 then 'purchase' else 'reversal' end,e.original_id,e.approved_at);
 update aurum.payment_orders set state=next_state,updated_at=clock_timestamp(),next_check=null,lease=null where id=o.id;
 insert into aurum.payment_log(order_id,event,reference) values(o.id,next_state,e.id);
 return next_state;
end $$;
revoke all on function aurum.payment_open(uuid,uuid,uuid,numeric),aurum.payment_post(jsonb),
 aurum.payment_claim(int),aurum.payment_wait(uuid,uuid,text),aurum.enforce_payment()
 from public,anon,authenticated,service_role;
create index pay_log_checks on aurum.payment_log(at desc) where event='checking';
create function aurum.freeze_order() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.id,new.owner_id,new.coins,new.merchant,new.created_at) is distinct from
    (old.id,old.owner_id,old.coins,old.merchant,old.created_at) or
    (new.state<>old.state and not ((old.state='pending' and new.state in ('approved','failed','rejected'))
       or (old.state='approved' and new.state in ('refunded','reversed'))))
 then raise exception 'Payment binding is immutable'; end if;
 if new.state<>old.state and new.state in ('approved','refunded','reversed') and not exists(
   select from aurum.payment_receipts r join aurum.store_entries e on e.id=r.id where r.order_id=old.id
   and r.kind=case new.state when 'approved' then 'purchase' when 'refunded' then 'refund' else 'reversal' end
 ) then raise exception 'Matching receipt required';end if;
 return new;
end $$;
revoke all on function aurum.freeze_order() from public,anon,authenticated,service_role;
create trigger immutable_order before update on aurum.payment_orders for each row execute function aurum.freeze_order();
create trigger retain_order before delete or truncate on aurum.payment_orders for each statement execute function aurum.reject_history_edit();

-- Read-only history. Opaque cursors must belong to the requesting player.
create function aurum.payment_history(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); job text; staff boolean; cursor_id uuid; stamp timestamptz;
 rows_json jsonb; filt text; section text; stats jsonb;
begin
 if act is distinct from 'read' or jsonb_typeof(p) is distinct from 'object'
    or octet_length(p::text)>200 or p-array['before','section','filter']<>'{}'::jsonb then
   raise exception 'Invalid history request';end if;
 select role into job from aurum.staff where id=u for share;
 staff:=job is not null;
 if staff then
  if job not in ('super','finance') or auth.jwt()->>'aal' is distinct from 'aal2'
    or exists(select from aurum.players where id=u) then raise exception 'Finance MFA required' using errcode='42501';end if;
  perform aurum.once_only(u,k,'payments_read',p);
 elsif not exists(select from aurum.players where id=u and not suspended) then
  raise exception 'Player access denied' using errcode='42501';
 end if;
 section:=coalesce(p->>'section','orders');filt:=coalesce(p->>'filter','all');cursor_id:=(p->>'before')::uuid;
 if section not in ('orders','usage','alerts') or (section='alerts' and not staff)
    or filt not in ('all','pending','approved','refunded','reversed','rejected','failed')
    or (section<>'orders' and filt<>'all') then raise exception 'Invalid section';end if;
 if staff then
  select jsonb_build_object('pending',count(*) filter(where state='pending'),
    'approved',count(*) filter(where state='approved'),'returns',count(*) filter(where state in ('refunded','reversed')),
    'unresolved',count(*) filter(where state='pending' and (checks>=12 or created_at<now()-interval '24 hours')),
    'duplicates',(select count(*) from aurum.payment_log where event='duplicate'),
    'ledger_net',coalesce(sum(case when state='approved' then coins else 0 end),0),
    'difference',coalesce(sum(case when state='approved' then coins else 0 end),0)-
      (select coalesce(sum(coins),0) from aurum.store_entries)) into stats from aurum.payment_orders;
 end if;
 if section='orders' then
  if cursor_id is not null then
   select created_at into strict stamp from aurum.payment_orders where id=cursor_id and (staff or owner_id=u);
  end if;
  select jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc) into rows_json from (
   select o.id,o.state,o.coins,o.paise,o.created_at as at,o.updated_at,o.checks,
     case when staff then a.code end as player,
     b.id as purchase_id,r.id as return_id,b.approved_at,r.approved_at as returned_at,
     case when o.state='pending' then o.checks>=12 or o.created_at<now()-interval '24 hours' else false end as delayed
   from aurum.payment_orders o join aurum.players a on a.id=o.owner_id
   left join aurum.payment_receipts b on b.order_id=o.id and b.kind='purchase'
   left join aurum.payment_receipts r on r.order_id=o.id and r.kind<>'purchase'
   where (staff or o.owner_id=u) and (filt='all' or o.state=filt)
    and (stamp is null or (o.created_at,o.id)<(stamp,cursor_id))
   order by o.created_at desc,o.id desc limit 26)x;
 elsif section='usage' then
  if cursor_id is not null then
   select created_at into strict stamp from aurum.store_skill_sessions where id=cursor_id and (staff or owner_id=u);
  end if;
  select jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc) into rows_json from (
   select s.id,s.created_at as at,-s.cost as coins,case when staff then a.code end as player,
     case when s.completed_at is null then 'open' else 'complete' end as state
   from aurum.store_skill_sessions s join aurum.players a on a.id=s.owner_id
   where (staff or s.owner_id=u) and (stamp is null or (s.created_at,s.id)<(stamp,cursor_id))
   order by s.created_at desc,s.id desc limit 26)x;
 else
  if cursor_id is not null then select at into strict stamp from aurum.payment_log where id=cursor_id;end if;
  select jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc) into rows_json from (
   select l.id,l.order_id,l.at,l.event as state,a.code as player
   from aurum.payment_log l join aurum.payment_orders o on o.id=l.order_id join aurum.players a on a.id=o.owner_id
   where l.event in ('duplicate','review','unavailable') and (stamp is null or (l.at,l.id)<(stamp,cursor_id))
   order by l.at desc,l.id desc limit 26)x;
 end if;
 return jsonb_build_object('enabled',false,'staff',staff,'summary',stats,'section',section,'filter',filt,'rows',coalesce(rows_json,'[]'));
end $$;
create function public.practice_payments(act text,k uuid,p jsonb) returns jsonb
language sql security invoker set search_path='' as $$select aurum.payment_history(act,k,p)$$;
revoke all on function public.practice_payments(text,uuid,jsonb),aurum.payment_history(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.practice_payments(text,uuid,jsonb),aurum.payment_history(text,uuid,jsonb) to authenticated;

-- A fixed-price session is the debit record. Only its first completion may add a score.
create function aurum.keep_skill_debit() returns trigger language plpgsql set search_path='' as $$
begin
 if old.completed_at is not null or new.completed_at is null or new.completed_at<old.created_at
   or (old.id,old.owner_id,old.op,old.cost,old.questions,old.created_at) is distinct from
      (new.id,new.owner_id,new.op,new.cost,new.questions,new.created_at)
 then raise exception 'Skill debit is immutable';end if;
 return new;
end $$;
revoke all on function aurum.keep_skill_debit() from public,anon,authenticated,service_role;
create trigger immutable_skill_debit before update on aurum.store_skill_sessions for each row execute function aurum.keep_skill_debit();
create trigger retain_skill_debit before delete or truncate on aurum.store_skill_sessions for each statement execute function aurum.reject_history_edit();
