-- Retire the old, unused public checkout that bypassed verified receipts.
-- Keep historical tables, roles, and all rows intact.
-- This project can be bootstrapped without the obsolete legacy schema.
do $$
declare sig text; tbl text;
begin
 foreach sig in array array[
 'public.submit_coin_purchase(text,integer,text)',
 'public.review_coin_purchase(uuid,boolean)',
 'public.coin_purchase_status(uuid)',
 'public.coin_purchase_after_insert()',
 'public.coin_purchase_before_insert()',
 'public.has_role(uuid,public.app_role)'
 ] loop
  -- has_role may be absent together with the retired enum on new installations.
  if sig='public.has_role(uuid,public.app_role)' and to_regtype('public.app_role') is null then continue;end if;
  if to_regprocedure(sig) is not null then
   execute 'revoke execute on function '||sig||' from public,anon,authenticated,service_role';
  end if;
 end loop;
 foreach tbl in array array['coin_purchases','coin_transactions','wallets','payment_settings','user_roles'] loop
  if to_regclass('public.'||tbl) is not null then
   execute format('revoke all on table public.%I from public,anon,authenticated,service_role',tbl);
  end if;
 end loop;
end $$;
