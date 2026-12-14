-- Only run as a rollback-only regression in isolated staging.
begin;
set local statement_timeout='12s';
do $test$
declare u uuid:=gen_random_uuid();a uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();ord uuid:=gen_random_uuid();
 m uuid:=gen_random_uuid();c uuid;e uuid:=gen_random_uuid();v jsonb;p jsonb;k uuid:=gen_random_uuid();
begin
 if aurum.store_ready() then raise exception 'Unexpected checkout';end if;
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,u||'@example.invalid',now(),false),(a,a||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,a,now(),now());
 insert into aurum.players(id) values(u) returning code into c;
 insert into aurum.staff(id,role) values(a,'super');
 perform aurum.payment_open(ord,c,m,200);
 v:=jsonb_build_object('id',e,'order_id',ord,'merchant',m,'kind','purchase','player',c,'status','approved',
 'currency','INR','paise',20000,'coins',200,'receipt_status','settled','approval_id',gen_random_uuid(),
 'receipt_id',gen_random_uuid(),'settlement_id',gen_random_uuid(),'approved_at',now(),'received_at',now(),
 'utr_digest',replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));
 insert into aurum.order_references(order_id,digest) values(ord,v->>'utr_digest');
 if aurum.store_balance(u)<>0 then raise exception 'Reference credited';end if;
 if aurum.payment_post(v)<>'approved' then raise exception 'Posting failed';end if;
 p:=jsonb_build_object('code',c,'order_id',ord,'purchase_id',e,'reason','Statement check','revision',0);
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',sid,'aal','aal1','is_anonymous',false)::text,true);
 begin perform public.staff_review('hold',k,p);raise exception 'No MFA';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',sid,'aal','aal2','is_anonymous',false)::text,true);
 v:=public.staff_review('games',gen_random_uuid(),jsonb_build_object('code',c));
 if v->'rounds' is distinct from '[]'::jsonb then raise exception 'Wrong history';end if;
 perform public.staff_review('hold',k,p);
 perform public.staff_review('hold',k,p);
 execute 'reset role';
 if aurum.store_balance(u)<>0 or aurum.held_total(u)<>200 then raise exception 'Wrong held balance';end if;
 execute 'set local role authenticated';
 perform public.staff_review('release',gen_random_uuid(),p||'{"revision":1}'::jsonb);
 execute 'reset role';
 if aurum.store_balance(u)<>200 or (select count(*) from aurum.order_reviews where order_id=ord)<>2 then raise exception 'Release failed';end if;
end $test$;
select 'order-review-ok' as result;
rollback;
