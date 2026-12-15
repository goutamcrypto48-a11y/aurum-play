begin;
set local statement_timeout='12s';
do $test$
declare u uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); sid2 uuid:=gen_random_uuid();
 v jsonb; p jsonb:=jsonb_build_object('utr','0'||lpad(floor(random()*1e11)::bigint::text,11,'0'));
begin
 if aurum.store_ready() then raise exception 'Store unexpectedly open';end if;
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,u||'@example.invalid',now(),false),(a,a||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now()),(sid2,a,now(),now());
 insert into aurum.players(id) values(u);
 insert into aurum.staff(id,role) values(a,'finance');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',sid,'is_anonymous',false,'aal','aal1')::text,true);
 v:=public.practice_utr_inquiry('submit',gen_random_uuid(),p);
 if v<>public.practice_utr_inquiry('submit',gen_random_uuid(),p) or v->>'ending'<>right(p->>'utr',4) then raise exception 'Reference retry failed';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',sid2,'is_anonymous',false,'aal','aal2')::text,true);
 perform public.practice_utr_inquiry('matched',gen_random_uuid(),p||jsonb_build_object('id',v->>'id'));
 if aurum.store_balance(u)<>0 or exists(select from aurum.payment_orders where owner_id=u) then raise exception 'Unexpected accounting change';end if;
end $test$;
select 'utr-inquiry-ok' as result;
rollback;
