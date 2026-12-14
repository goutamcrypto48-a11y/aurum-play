-- Verification-first: submitting a reference must never issue purchased credit.
-- Historic advance entries remain readable and correctable.
alter table aurum.direct_events add constraint no_new_unverified_advances check(kind <> 'advance') not valid;

create or replace function aurum.upi_order(act text, k uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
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
   values(oid,u,'deferred',0,right(p->>'utr',4),u,k);
   update aurum.payment_orders set next_check=null,lease=null,updated_at=clock_timestamp() where id=oid;
  end if;
 end if;
 if direct_mode then
  select kind into typ from aurum.direct_events where order_id=oid order by at desc limit 1;
  v:=jsonb_set(v,'{order}',(v->'order')||jsonb_build_object('direct',true,'audit',typ));
 end if;
 if not coalesce(direct_mode,exists(select from aurum.upi_merchant where direct_enabled)) then return v;end if;
 return v||jsonb_build_object('blocked',blocked,'verification_only',true,'direct',coalesce(direct_mode,
    exists(select from aurum.upi_merchant where direct_enabled)));
end $$;

-- A refund case is a request concerning one actual original purchase, not a payout.
create table aurum.refund_cases (
 order_id uuid primary key references aurum.payment_orders(id),
 reason text not null check(char_length(reason) between 5 and 220 and reason !~ '[0-9]{12}'),
 status text not null default 'requested' check(status in ('requested','reviewing','declined')),
 note text check(note is null or (char_length(note) between 5 and 220 and note !~ '[0-9]{12}')),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
alter table aurum.refund_cases enable row level security;
revoke all on aurum.refund_cases from public,anon,authenticated,service_role;

create function aurum.refund_case_action(act text,k uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); o aurum.payment_orders; c aurum.refund_cases; oid uuid; why text; next_status text; job text;
begin
 if act is null or act not in ('request','review') or k is null or jsonb_typeof(p) is distinct from 'object'
    or octet_length(p::text)>1100 or jsonb_typeof(p->'reason') is distinct from 'string'
    or jsonb_typeof(p->'id') is distinct from 'string' then raise exception 'Invalid refund request'; end if;
 why:=btrim(p->>'reason');oid:=(p->>'id')::uuid;
 if char_length(why) not between 5 and 220 or why~'[0-9]{12}' then raise exception 'Enter a reason without payment credentials';end if;
 if act='request' then
  if p-array['id','reason']<>'{}'::jsonb or exists(select from aurum.staff where id=u)
     or not exists(select from aurum.players where id=u) then raise exception 'Player required' using errcode='42501';end if;
  perform aurum.once_only(u,k,'refund_request',p);
  select * into o from aurum.payment_orders where id=oid and owner_id=u for update;
  if not found then raise exception 'Order unavailable' using errcode='42501';end if;
  select * into c from aurum.refund_cases where order_id=oid;
  if not found then
   if o.state<>'approved' or o.paise is null or o.paise<=0 or not (
       exists(select from aurum.payment_receipts where order_id=oid and kind='purchase') or
       exists(select from aurum.direct_events where order_id=oid and kind='confirm'))
     then raise exception 'A verified original purchase is required' using errcode='PT409';end if;
   insert into aurum.refund_cases(order_id,reason) values(oid,why) returning * into c;
  end if;
 else
  if p-array['id','status','reason']<>'{}'::jsonb or p->>'status' is null or p->>'status' not in ('reviewing','declined')
     or auth.jwt()->>'aal' is distinct from 'aal2' or exists(select from aurum.players where id=u)
     or not exists(select from auth.mfa_factors where user_id=u and status='verified' and factor_type='totp')
    then raise exception 'Verified finance staff required' using errcode='42501';end if;
  select role into job from aurum.staff where id=u and role in ('super','finance') for share;
  if not found then raise exception 'Verified finance staff required' using errcode='42501';end if;
  next_status:=p->>'status';
  perform aurum.once_only(u,k,'refund_review',p);
  select * into o from aurum.payment_orders where id=oid for update;
  if not found then raise exception 'Order unavailable' using errcode='42501';end if;
  select * into c from aurum.refund_cases where order_id=oid for update;
  if not found then raise exception 'Refund request unavailable' using errcode='PT409';end if;
  if o.state='refunded' then raise exception 'Original order already has a refund record' using errcode='PT409';end if;
  if c.status=next_status and c.note=why then null;
  elsif c.status='declined' or c.status=next_status then raise exception 'Review changed; refresh the order' using errcode='PT409';
  else
   update aurum.refund_cases set status=next_status,note=why,updated_at=clock_timestamp() where order_id=oid returning * into c;
  end if;
 end if;
 return jsonb_build_object('id',oid,'status',case when o.state='refunded' and exists(select from aurum.payment_receipts where order_id=oid and kind='refund') then 'refund_recorded' else c.status end);
end $$;
revoke all on function aurum.refund_case_action(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.refund_case_action(text,uuid,jsonb) to authenticated;
create function public.practice_refunds(act text,k uuid,p jsonb)
returns jsonb language sql security invoker set search_path='' as $$select aurum.refund_case_action(act,k,p)$$;
revoke all on function public.practice_refunds(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.practice_refunds(text,uuid,jsonb) to authenticated;

create or replace function aurum.payment_history(act text,k uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=aurum.payment_history_before_direct(act,k,p); items jsonb; booked bigint; pending bigint;
begin
 if v->>'section'='orders' then
  select coalesce(jsonb_agg((case when a.kind is null then x else x||jsonb_build_object(
   'direct',true,'audit',a.kind,'ending',a.ending,'purchase_id',b.id,'return_id',c.id) end)||
   jsonb_build_object('refund_eligible',x->>'state'='approved' and (x->>'purchase_id' is not null or b.id is not null) and f.order_id is null,
    'refund_case',case when f.order_id is not null then jsonb_build_object(
       'status',case when x->>'state'='refunded' and exists(select from aurum.payment_receipts pr where pr.order_id=f.order_id and pr.kind='refund') then 'refund_recorded' else f.status end,
       'reason',f.reason,'note',f.note,'requested_at',f.created_at,'updated_at',f.updated_at) end)
    order by n),'[]'::jsonb)
  into items from jsonb_array_elements(v->'rows') with ordinality t(x,n)
  left join lateral (select kind,ending from aurum.direct_events where order_id=(x->>'id')::uuid order by at desc limit 1)a on true
  left join aurum.direct_events b on b.order_id=(x->>'id')::uuid and b.kind='confirm'
  left join aurum.direct_events c on c.order_id=(x->>'id')::uuid and c.kind='revoke'
  left join aurum.refund_cases f on f.order_id=(x->>'id')::uuid;
  v:=jsonb_set(v,'{rows}',items);
 end if;
 if v->>'staff'='true' then
  select coalesce(sum(e.coins) filter(where o.state='approved'),0),coalesce(sum(e.coins) filter(where o.state='pending'),0)
   into booked,pending from aurum.direct_events e join aurum.payment_orders o on o.id=e.order_id;
  v:=jsonb_set(v,'{summary,difference}',to_jsonb((v#>>'{summary,difference}')::bigint-booked));
  v:=jsonb_set(v,'{summary,provisional}',to_jsonb(pending));
 end if;
 return v||jsonb_build_object('direct',exists(select from aurum.upi_merchant where direct_enabled),'verification_only',true);
end $$;
