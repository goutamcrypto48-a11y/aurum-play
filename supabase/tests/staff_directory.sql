begin;
set local statement_timeout='10s';
do $test$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();s uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();k uuid:=gen_random_uuid();p jsonb;r jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(a,a||'@example.invalid',now(),false),(b,b||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(s,a,now(),now()),(sid,b,now(),now());
 insert into aurum.staff(id,role) values (a,'super'),(b,'support');
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'session_id',sid,'aal','aal2','is_anonymous',false)::text,true);
 begin perform public.staff_access('read',k,'{}');raise exception 'Support allowed';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',s,'aal','aal1','is_anonymous',false)::text,true);
 begin perform public.staff_access('read',k,'{}');raise exception 'MFA bypass';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',s,'aal','aal2','is_anonymous',false)::text,true);
 p:=jsonb_build_object('target',b,'previous','support','revision',0,'role','moderator','reason','QA coverage');
 r:=public.staff_access('assign',k,p);
 if not exists(select from jsonb_array_elements(r->'members') m where m->>'id'=b::text and m->>'role'='moderator' and m->>'revision'='1') then raise exception 'Change missing';end if;
 perform public.staff_access('assign',k,p);
 begin perform public.staff_access('assign',gen_random_uuid(),p);raise exception 'Stale request allowed';exception when sqlstate 'PT409' then null;end;
 execute 'reset role';
 if (select count(*) from aurum.operations where actor=a and action='staff_role_change')<>1 then raise exception 'Audit mismatch';end if;
end $test$;
select 'directory-ok' as result;
rollback;
