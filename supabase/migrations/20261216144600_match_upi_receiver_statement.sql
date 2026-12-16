-- Staff-attested receiver statement import. No public table, storage of raw
-- references, provisional credit or payment-provider impersonation.
create function aurum.match_upi_statement(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); item jsonb; oid uuid; ref text; paid_at timestamptz;
 amount integer; reason text; seen uuid[]:='{}'; refs text[]:='{}';
 results jsonb:='[]'; n int:=0; total integer:=0; credit jsonb;
 ord aurum.payment_orders; batch text;
begin
 if auth.jwt()->>'aal' is distinct from 'aal2' or exists(select from aurum.players where id=u)
   or not exists(select from auth.mfa_factors where user_id=u and status='verified' and factor_type='totp')
   or not exists(select from auth.users where id=u and email_confirmed_at is not null and not is_anonymous
      and (banned_until is null or banned_until<=now()))
   or not exists(select from auth.sessions where user_id=u and id=(auth.jwt()->>'session_id')::uuid
      and (not_after is null or not_after>now()))
 then raise exception 'Finance MFA required' using errcode='42501'; end if;
 perform 1 from aurum.staff where id=u and role in ('finance','super') for share;
 if not found then raise exception 'Finance MFA required' using errcode='42501'; end if;
 if k is null or act is null or act not in ('preview','apply')
    or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>60000
    or p-array['rows','attested']<>'{}'::jsonb
    or (p->'attested') is distinct from to_jsonb(act='apply')
    or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 1 and 250
 then raise exception 'Invalid statement batch' using errcode='PT422'; end if;
 batch:=left(k::text,18);
 -- Serialize concurrent imports in order-ID order. Apply is all or nothing.
 for item in select x from jsonb_array_elements(p->'rows') x order by x->>'id' loop
   if jsonb_typeof(item) is distinct from 'object' or item-array['id','utr','paise','direction','status','at']<>'{}'::jsonb
    or jsonb_typeof(item->'id') is distinct from 'string' or item->>'id' !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or jsonb_typeof(item->'utr') is distinct from 'string' or item->>'utr' !~ '^[0-9]{12}$' or item->>'utr'='000000000000'
    or jsonb_typeof(item->'paise') is distinct from 'number' or item->>'paise' !~ '^[1-9][0-9]{4,7}$'
    or item->>'direction' is distinct from 'CR' or item->>'status' is distinct from 'POSTED'
    or jsonb_typeof(item->'at') is distinct from 'string'
    or item->>'at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'
   then raise exception 'Invalid statement row' using errcode='PT422'; end if;
   oid:=(item->>'id')::uuid; ref:=item->>'utr'; amount:=(item->>'paise')::integer;
   paid_at:=(item->>'at')::timestamptz;
   if oid=any(seen) or ref=any(refs) or to_char(paid_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')<>item->>'at'
   then raise exception 'Duplicate or invalid statement row' using errcode='PT422'; end if;
   seen:=array_append(seen,oid); refs:=array_append(refs,ref);
   if act='apply' then
     select * into ord from aurum.payment_orders where id=oid for update;
   else
     select * into ord from aurum.payment_orders where id=oid;
   end if;
   reason:='matched';
   if ord.id is null then reason:='unknown';
   elsif ord.state<>'pending' then reason:='processed';
   elsif amount<>ord.paise or amount<>ord.coins*100 then reason:='amount';
   elsif paid_at<ord.created_at or paid_at>clock_timestamp() then reason:='time';
   elsif not exists(
     select from aurum.upi_checkout c
       join aurum.upi_merchant m on m.merchant=c.merchant and m.vpa=c.vpa and m.payee=c.payee
       join aurum.players a on a.id=c.actor and not a.suspended and a.closed_at is null
       join aurum.direct_events e on e.order_id=c.order_id and e.owner_id=c.actor and e.kind='deferred' and e.coins=0
       join aurum.order_references r on r.order_id=c.order_id
       where c.order_id=oid and c.direct and c.actor=ord.owner_id and c.merchant=ord.merchant
         and not exists(select from aurum.staff where id=c.actor)
         and r.digest=aurum.upi_digest(m.utr_key,ref)
         and not exists(select from aurum.payment_receipts where utr_digest=r.digest)
   ) then reason:='unmatched';
   end if;
   if act='apply' then
     if reason<>'matched' then raise exception 'Statement changed. Recheck the orders.' using errcode='PT409'; end if;
     credit:=aurum.review_coin_purchase('confirm',gen_random_uuid(),
       jsonb_build_object('id',oid,'utr',ref,'reason','Receiver statement batch '||batch));
     if credit->>'state' is distinct from 'approved' or (credit->>'change')::int is distinct from ord.coins
       then raise exception 'Unexpected credit' using errcode='PT409'; end if;
     reason:='posted';
   end if;
   if reason in ('matched','posted') then n:=n+1; total:=total+ord.coins; end if;
   results:=results||jsonb_build_array(jsonb_build_object('id',oid,'result',reason));
 end loop;
 return jsonb_build_object('action',act,'count',n,'coins',total,'results',results);
end $$;
create function public.match_upi_statement(act text,k uuid,p jsonb) returns jsonb
language sql security invoker set search_path='' as $$select aurum.match_upi_statement(act,k,p)$$;
revoke all on function aurum.match_upi_statement(text,uuid,jsonb),public.match_upi_statement(text,uuid,jsonb) from public,anon,service_role,authenticated;
grant execute on function aurum.match_upi_statement(text,uuid,jsonb),public.match_upi_statement(text,uuid,jsonb) to authenticated;
