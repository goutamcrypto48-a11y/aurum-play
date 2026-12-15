begin;
do $test$
declare
 u uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); claims text; v jsonb; before_balance bigint;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,'security-fixture-'||u||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now());
 claims:=jsonb_build_object('sub',u,'role','authenticated','session_id',sid,'aal','aal1','is_anonymous',false)::text;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',claims,true);
 v:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');
 before_balance:=(v#>>'{player,practice}')::bigint;
 if v#>>'{player,code}' is null or before_balance is null then raise exception 'Fixture registration failed';end if;
 for i in 1..2 loop
   begin
     perform public.practice_hub(case when i=1 then 'topup' else 'convert' end,gen_random_uuid(),'{"amount":20000}');
     raise exception 'Unexpected legacy command success';
   exception when insufficient_privilege then
     if sqlerrm<>'Legacy simulated purchases and conversions are disabled' then raise;end if;
   end;
   begin
     perform aurum.hub(case when i=1 then 'topup' else 'convert' end,gen_random_uuid(),'{"amount":20000}');
     raise exception 'Unexpected direct legacy command success';
   exception when insufficient_privilege then
     if sqlerrm<>'Legacy simulated purchases and conversions are disabled' then raise;end if;
   end;
 end loop;
 begin
   perform public.practice_demo('create',gen_random_uuid(),'{}');
   raise exception 'Unexpected demo success';
 exception when insufficient_privilege then null;
 end;
 if has_function_privilege('authenticated','aurum.demo(text,uuid,jsonb)','execute') or has_function_privilege('authenticated','public.practice_demo(text,uuid,jsonb)','execute') or has_function_privilege('anon','public.practice_demo(text,uuid,jsonb)','execute') then
   raise exception 'Demo function still accessible';end if;
 v:=public.practice_hub('read',null,'{}');
 if (v#>>'{player,practice}')::bigint is distinct from before_balance or (v#>>'{player,sandbox}')::bigint is distinct from 0::bigint then raise exception 'Unexpected balance change';end if;
 v:=public.practice_hub('allocate',gen_random_uuid(),'{"amount":10000}');
 if (v#>>'{player,practice}')::bigint is distinct from before_balance-10000 or (v#>>'{player,compound}')::bigint is distinct from 10000::bigint then raise exception 'Existing free practice allocation regression';end if;
 execute 'reset role';
end $test$;
select 'legacy-guard-ok' as result;
rollback;
