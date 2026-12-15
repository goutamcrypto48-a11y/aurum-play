-- Isolated accounting proofs only. No live receipt, network or provider credentials.
begin;
set local statement_timeout='12s';
do $test$
declare
 u uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();b uuid:=gen_random_uuid();bs uuid:=gen_random_uuid();
 ord uuid:=gen_random_uuid();ord2 uuid:=gen_random_uuid();m uuid:=gen_random_uuid();tok uuid;
 c uuid;d uuid;ev jsonb;dup jsonb;obs jsonb;key_id uuid:=gen_random_uuid();
begin
 if aurum.store_ready() then raise exception 'Store must remain locked';end if;
 if exists(select from pg_proc f join pg_namespace n on n.oid=f.pronamespace
  cross join (values('anon'),('authenticated'),('service_role')) as x(role_name)
  where n.nspname='aurum' and f.proname in ('store_apply','payment_open','payment_claim','payment_wait','payment_post')
   and has_function_privilege(x.role_name,f.oid,'execute')) then raise exception 'Exposed payment writer';end if;
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,'order-'||u||'@example.invalid',now(),false),(b,'order-'||b||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now()),(bs,b,now(),now());
 insert into aurum.players(id) values(u) returning code into c;
 insert into aurum.players(id) values(b) returning code into d;
 perform aurum.payment_open(ord,c,m,200);perform aurum.payment_open(ord2,d,m,200);
 ev:=jsonb_build_object('id',key_id,'order_id',ord,'merchant',m,'kind','purchase','player',c,'status','approved',
 'currency','INR','paise',20000,'coins',200,'receipt_status','settled','approval_id',gen_random_uuid(),
 'receipt_id',gen_random_uuid(),'settlement_id',gen_random_uuid(),'approved_at',now(),'received_at',now(),
 'utr_digest',replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));
 begin perform aurum.payment_post(ev-'receipt_id');raise exception 'No receipt';
 exception when raise_exception then if sqlerrm<>'Unmatched payment evidence' then raise; end if; end;
 if aurum.payment_post(ev)<>'approved' then raise exception 'Posting failed';end if;
 if aurum.payment_post(ev)<>'replayed' then raise exception 'Replay failed';end if;
 dup:=ev||jsonb_build_object('id',gen_random_uuid(),'order_id',ord2,'player',d,'approval_id',gen_random_uuid(),
  'receipt_id',gen_random_uuid(),'settlement_id',gen_random_uuid());
 if aurum.payment_post(dup)<>'duplicate' then raise exception 'Duplicate reference';end if;
 if aurum.store_net(u)<>200 or aurum.store_net(b)<>0 or
 (select count(*) from aurum.payment_log where order_id=ord2 and event='duplicate')<>1 then raise exception 'Ledger or alert mismatch';end if;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'session_id',bs,'aal','aal1','is_anonymous',false)::text,true);
 obs:=public.practice_payments('read',null,'{}');
 if jsonb_array_length(obs->'rows')<>1 or obs#>>'{rows,0,state}' is distinct from 'pending' or
    obs::text like '%utr_digest%' or obs::text like '%'||c::text||'%' then raise exception 'History mismatch';end if;
 begin perform public.practice_payments('read',null,'{"section":"alerts"}');raise exception 'Exposed alert';
 exception when raise_exception then if sqlerrm<>'Invalid section' then raise;end if;end;
 begin perform aurum.payment_post(ev);raise exception 'Client posting allowed';exception when insufficient_privilege then null;end;
 execute 'reset role';
end $test$;
select 'payment-evidence-ok' as result;
rollback;
