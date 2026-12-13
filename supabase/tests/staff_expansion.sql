-- Rollback-only fixture; no real accounts, payment activity or persistent grants.
begin;
do $test$
declare
 u uuid:=gen_random_uuid(); su uuid:=gen_random_uuid(); modid uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); ssid uuid:=gen_random_uuid(); msid uuid:=gen_random_uuid();
 code text; creditid text; v jsonb; before_points bigint; k uuid:=gen_random_uuid(); before_count bigint; legacy_op uuid:=gen_random_uuid();
 uclaims text; sclaims text; mclaims text;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 (u,'qa-'||u||'@example.invalid',now(),false),(su,'qa-'||su||'@example.invalid',now(),false),(modid,'qa-'||modid||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now()),(ssid,su,now(),now()),(msid,modid,now(),now());
 insert into aurum.staff(id,role) values(su,'super'),(modid,'moderator');
 uclaims:=jsonb_build_object('sub',u,'role','authenticated','session_id',sid,'aal','aal1','is_anonymous',false)::text;
 sclaims:=jsonb_build_object('sub',su,'role','authenticated','session_id',ssid,'aal','aal2','is_anonymous',false)::text;
 mclaims:=jsonb_build_object('sub',modid,'role','authenticated','session_id',msid,'aal','aal2','is_anonymous',false)::text;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',uclaims,true);
 v:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');code:=v#>>'{player,code}';
 if code is null then raise exception 'Missing player code';end if;
 begin perform public.staff_hub('read',null,'{"monitor":true}');raise exception 'NONSTAFF ALLOWED';exception when insufficient_privilege then null;end;
 perform public.practice_hub('allocate',gen_random_uuid(),'{"amount":900100}');
 begin perform public.practice_room_action('create');raise exception 'UNDER MINIMUM ALLOWED';exception when raise_exception then if sqlerrm not like 'Private rooms require 1000%' then raise;end if;end;
 begin perform public.practice_challenge('create',gen_random_uuid(),'{"game":"sum"}');raise exception 'CHALLENGE UNDER MINIMUM ALLOWED';exception when raise_exception then if sqlerrm not like 'Private rooms require 1000%' then raise;end if;end;
 perform set_config('request.jwt.claims',sclaims,true);
 perform public.staff_hub('grant',gen_random_uuid(),jsonb_build_object('code',code,'amount',100,'reason','QA threshold'));
 perform set_config('request.jwt.claims',uclaims,true);
 v:=public.practice_hub('read',null,'{}');before_points:=(v#>>'{player,practice}')::bigint+(v#>>'{player,promo}')::bigint;
 if before_points<>100000 then raise exception 'Expected exact 1000-point boundary';end if;
 perform public.practice_room_action('create');
 perform public.practice_challenge('create',gen_random_uuid(),'{"game":"sum"}');
 v:=public.practice_hub('read',null,'{}');if (v#>>'{player,practice}')::bigint+(v#>>'{player,promo}')::bigint<>before_points then raise exception 'Room deducted points';end if;
 -- Historical sandbox credit fixture; never a new client purchase.
 execute 'reset role';
 perform aurum.once_only(u,legacy_op,'topup','{"amount":10000}');
 perform aurum.post(u,legacy_op,'topup','Historical QA fixture',0,0,10000);
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',sclaims,true);
 v:=public.staff_hub('read',null,jsonb_build_object('code',code));
 select x->>'id' into creditid from jsonb_array_elements(v#>'{focus,reversible_credits}') x where x->>'kind'='topup';
 if creditid is null then raise exception 'Missing reversible credit';end if;
 perform public.staff_hub('reverse_credit',k,jsonb_build_object('code',code,'credit_id',creditid,'reason','QA duplicate virtual credit'));
 perform public.staff_hub('reverse_credit',k,jsonb_build_object('code',code,'credit_id',creditid,'reason','QA duplicate virtual credit'));
 begin perform public.staff_hub('reverse_credit',gen_random_uuid(),jsonb_build_object('code',code,'credit_id',creditid,'reason','QA repeat'));raise exception 'DOUBLE REVERSAL ALLOWED';exception when raise_exception then if sqlerrm<>'Credit already reversed' then raise;end if;end;
 v:=public.staff_hub('read',null,jsonb_build_object('code',code,'monitor',true));
 if (v#>>'{focus,player,sandbox}')::bigint<>0 then raise exception 'Credit not reversed';end if;
 if (v#>>'{monitor,created_today}')::int<2 or not exists(select 1 from jsonb_array_elements(v#>'{monitor,rooms}') r where r->>'host_code'=code) then raise exception 'Missing room monitoring';end if;
 if exists(select 1 from jsonb_array_elements(v#>'{monitor,rooms}') r where r?'invite' or r?'viewer_code' or r?'pick') then raise exception 'Room secret disclosed';end if;
 perform public.staff_hub('close_account',gen_random_uuid(),jsonb_build_object('code',code,'reason','QA archive'));
 perform set_config('request.jwt.claims',uclaims,true);
 begin perform public.practice_hub('read',null,'{}');raise exception 'CLOSED ACCOUNT ALLOWED';exception when others then if sqlerrm='CLOSED ACCOUNT ALLOWED' then raise;end if;end;
 perform set_config('request.jwt.claims',mclaims,true);
 begin perform public.staff_hub('resume',gen_random_uuid(),jsonb_build_object('code',code,'reason','QA unauthorized resume'));raise exception 'MODERATOR REOPEN ALLOWED';exception when raise_exception then if sqlerrm<>'Closed account requires administrator reopen' then raise;end if;end;
 begin perform public.staff_hub('grant',gen_random_uuid(),jsonb_build_object('code',code,'amount',100,'reason','QA unauthorized grant'));raise exception 'MODERATOR GRANT ALLOWED';exception when insufficient_privilege then null;end;
 v:=public.staff_hub('read',null,'{"monitor":true}');if v->'monitor' is null then raise exception 'Moderator report missing';end if;
 perform set_config('request.jwt.claims',sclaims,true);
 perform public.staff_hub('reopen_account',gen_random_uuid(),jsonb_build_object('code',code,'reason','QA reopen'));
 perform set_config('request.jwt.claims',uclaims,true);v:=public.practice_hub('read',null,'{}');if v#>>'{player,suspended}'='true' then raise exception 'Reopen failed';end if;
 execute 'reset role';
 if (select count(*) from aurum.credit_reversals where original_id=creditid::uuid)<>1 then raise exception 'Reversal uniqueness failed';end if;
 if (select promo from aurum.players where id=u)<>(select coalesce(sum(promo),0) from aurum.ledger where owner_id=u) then raise exception 'Promo ledger reconciliation failed';end if;
 if (select sandbox from aurum.players where id=u)<>(select coalesce(sum(sandbox),0) from aurum.ledger where owner_id=u) then raise exception 'Sandbox ledger reconciliation failed';end if;
end $test$;
select 'staff-expansion-ok' as result;
rollback;