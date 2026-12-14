-- Lovable checkout, using the authenticated Aurum wallet. No store activation,
-- merchant credentials, external ledger imports or new coin issuance path.
create table aurum.upi_merchant (
 singleton boolean primary key default true check(singleton),
 merchant uuid not null unique,
 vpa text not null check(vpa ~ '^[A-Za-z0-9._-]{2,100}@[A-Za-z][A-Za-z0-9]{1,63}$'),
 payee text not null check(length(btrim(payee)) between 1 and 80 and payee !~ '[[:cntrl:]]'),
 utr_key bytea not null check(octet_length(utr_key)=32)
);
create table aurum.upi_checkout (
 order_id uuid primary key references aurum.payment_orders,
 actor uuid not null references aurum.players,
 operation uuid not null, merchant uuid not null references aurum.upi_merchant(merchant),
 vpa text not null, payee text not null,
 unique(actor,operation)
);
alter table aurum.upi_merchant enable row level security;
alter table aurum.upi_checkout enable row level security;
revoke all on aurum.upi_merchant,aurum.upi_checkout from public,anon,authenticated,service_role;
create trigger preserve_checkout before update or delete or truncate on aurum.upi_checkout
 for each statement execute function aurum.reject_history_edit();

-- HMAC-SHA256 with the same fixed 32-byte key and domain as server/payment-proof.mjs.
create function aurum.upi_digest(secret bytea, ref text) returns text
language plpgsql immutable strict set search_path='' as $$
declare ipad bytea:=decode(repeat('36',64),'hex'); opad bytea:=decode(repeat('5c',64),'hex');
begin
 if length(secret)<>32 then raise exception 'Invalid key length';end if;
 for i in 0..31 loop
  ipad:=set_byte(ipad,i,get_byte(secret,i) # 54);
  opad:=set_byte(opad,i,get_byte(secret,i) # 92);
 end loop;
 return encode(sha256(opad || sha256(ipad || convert_to('aurum/utr/v1'||chr(10)||ref,'UTF8'))),'hex');
end $$;
create function aurum.upi_match() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='purchase' and exists(select from aurum.upi_checkout where order_id=new.order_id)
  and not exists(select from aurum.order_references where order_id=new.order_id and digest=new.utr_digest)
 then raise exception 'Matching order reference required';end if;
 return new;
end $$;
create trigger upi_receipt_binding before insert on aurum.payment_receipts
 for each row execute function aurum.upi_match();

create function aurum.upi_order(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); player_code uuid; m aurum.upi_merchant;
 o aurum.payment_orders; c aurum.upi_checkout; ref text; fp text; received boolean;
 enabled boolean; qty integer; oid uuid;
begin
 if k is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>200
  or act is null or act not in ('read','open','submit','cancel') then raise exception 'Invalid checkout';end if;
 -- Serialize checkout creation per actor. Like settlement, acquire any
 -- existing order before locking its owner, to avoid a lock-order inversion.
 perform pg_advisory_xact_lock(hashtextextended(u::text,947));
 select code into player_code from aurum.players where id=u and not suspended and closed_at is null
  and not exists(select from aurum.staff where id=u);
 if not found then raise exception 'Player required' using errcode='42501';end if;
 select * into m from aurum.upi_merchant where singleton for share;
 enabled:=m.merchant is not null and aurum.store_ready() is true
  and not exists(select from aurum.players where id=u and excluded_until>now());
 if act in ('read','open') then
  if act='read' and p<>'{}'::jsonb then raise exception 'Unexpected field';end if;
  if act='open' then
   if not enabled then raise exception 'Checkout unavailable';end if;
   if p-'coins'<>'{}'::jsonb or jsonb_typeof(p->'coins') is distinct from 'number'
    or (p->>'coins')!~'^[1-9][0-9]{2,5}$' then raise exception 'Invalid quantity';end if;
   qty:=(p->>'coins')::int;
   if qty not between 200 and 100000 then raise exception 'Invalid quantity';end if;
   select order_id into oid from aurum.upi_checkout where actor=u and operation=k;
  end if;
  select a.* into o from aurum.payment_orders a join aurum.upi_checkout b on a.id=b.order_id
   where a.owner_id=u and b.actor=u and (case when oid is null then a.state='pending' else a.id=oid end)
   order by a.created_at desc limit 1 for update of a;
  if act='open' and o.id is null then
   if (select count(*) from aurum.payment_orders where owner_id=u and created_at>now()-interval '1 hour')>=8
   then raise exception 'Try later' using errcode='PT429';end if;
   oid:=gen_random_uuid();
   perform aurum.payment_open(oid,player_code,m.merchant,qty);
   update aurum.payment_orders set next_check=null where id=oid returning * into o;
   insert into aurum.upi_checkout values(oid,u,k,m.merchant,m.vpa,m.payee);
  elsif act='open' and o.coins<>qty then raise exception 'Check previous order' using errcode='PT409';
  end if;
 else
  if (p->>'id') is null or (act='cancel' and p-'id'<>'{}'::jsonb)
    or (act='submit' and p-'id'-'utr'<>'{}'::jsonb) then raise exception 'Unexpected field';end if;
  select a.* into o from aurum.payment_orders a join aurum.upi_checkout b on a.id=b.order_id
   where a.id=(p->>'id')::uuid and a.owner_id=u and b.actor=u for update of a;
  if not found then raise exception 'Order unavailable';end if;
  if act='submit' then
   ref:=p->>'utr';
   if jsonb_typeof(p->'utr') is distinct from 'string' or ref!~'^[0-9]{12}$' or ref='000000000000'
    then raise exception 'Invalid reference';end if;
   fp:=aurum.upi_digest(m.utr_key,ref);
   if not exists(select from aurum.order_references where order_id=o.id and digest=fp) then
    if o.state<>'pending' or exists(select from aurum.payment_receipts where utr_digest=fp)
      then raise exception 'Reference unavailable' using errcode='PT409';end if;
    insert into aurum.order_references(order_id,digest) values(o.id,fp) on conflict do nothing;
    if not found then raise exception 'Reference unavailable' using errcode='PT409';end if;
    update aurum.payment_orders set next_check=clock_timestamp(),updated_at=clock_timestamp() where id=o.id;
   end if;
  elsif o.state='pending' and not exists(select from aurum.order_references where order_id=o.id) then
   update aurum.payment_orders set state='failed',next_check=null,lease=null,updated_at=clock_timestamp()
    where id=o.id returning * into o;
   insert into aurum.payment_log(order_id,event,reference) values(o.id,'failed',k);
  elsif o.state<>'failed' then raise exception 'Cannot cancel a submitted order';end if;
 end if;
 perform 1 from aurum.players where id=u and not suspended and closed_at is null
  and not exists(select from aurum.staff where id=u) for share;
 if not found then raise exception 'Player required' using errcode='42501';end if;
 if o.id is null then return jsonb_build_object('enabled',enabled,'order',null);end if;
 select * into strict c from aurum.upi_checkout where order_id=o.id and actor=u;
 received:=exists(select from aurum.order_references where order_id=o.id);
 enabled:=enabled and c.merchant=m.merchant and c.vpa=m.vpa and c.payee=m.payee;
 return jsonb_build_object('enabled',enabled,'order',jsonb_build_object(
  'id',o.id,'coins',o.coins,'state',o.state,'received',received) ||
  case when enabled and not received and o.state='pending' then jsonb_build_object(
   'upiId',c.vpa,'payeeName',c.payee) else '{}'::jsonb end);
end $$;
create function public.practice_upi(act text,k uuid,p jsonb) returns jsonb language sql security invoker
 set search_path='' as $$select aurum.upi_order(act,k,p)$$;
revoke all on function aurum.upi_digest(bytea,text),aurum.upi_match(),aurum.upi_order(text,uuid,jsonb),
 public.practice_upi(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.practice_upi(text,uuid,jsonb),aurum.upi_order(text,uuid,jsonb) to authenticated;
