-- Synthetic database regression. The inner block always rolls back.
do $test$
declare
 u uuid:=gen_random_uuid(); player_key uuid:=gen_random_uuid(); shop uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); packet jsonb; second_packet jsonb;
begin
 begin
  insert into auth.users(id,email,is_anonymous,email_confirmed_at) values(u,u::text||'@example.invalid',false,now());
  insert into aurum.players(id,code) values(u,player_key);
  perform aurum.payment_open(a,player_key,shop,200);
  perform aurum.payment_open(b,player_key,shop,200);
  packet:=jsonb_build_object('id',gen_random_uuid(),'order_id',a,'kind','purchase','merchant',shop,'player',player_key,
    'coins',200,'paise',20000,'currency','INR','settlement_id',gen_random_uuid(),'approval_id',gen_random_uuid(),
    'receipt_id',gen_random_uuid(),'utr_digest',encode(sha256(gen_random_uuid()::text::bytea),'hex'),
    'received_at',clock_timestamp(),'approved_at',clock_timestamp(),'original_id',null,'status','approved','receipt_status','settled');
  if aurum.payment_post(packet) is distinct from 'approved' then raise exception 'expected approved';end if;
  if aurum.payment_post(packet) is distinct from 'replayed' then raise exception 'replay not identified';end if;
  second_packet:=packet||jsonb_build_object('order_id',b,'id',gen_random_uuid(),'settlement_id',gen_random_uuid(),'approval_id',gen_random_uuid(),'receipt_id',gen_random_uuid());
  if aurum.payment_post(second_packet) is distinct from 'duplicate' then raise exception 'same reference not rejected';end if;
  if (select count(*) from aurum.store_entries where owner_id=u)<>1 or (select sum(coins) from aurum.store_entries where owner_id=u)<>200 then raise exception 'unexpected credit';end if;
  raise exception using errcode='ZX001',message='undo synthetic fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 if exists(select from auth.users where id=u) or exists(select from aurum.payment_orders where id in (a,b)) or exists(select from aurum.store_entries where owner_id=u) then raise exception 'rollback failed';end if;
end $test$;
select 'replay, duplicate reference, single credit and rollback passed' as checks,aurum.store_ready() checkout_enabled;
