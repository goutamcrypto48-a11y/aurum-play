begin;
do $test$
declare u uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); v jsonb; k uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,'qa-'||u||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',sid,'aal','aal1','is_anonymous',false)::text,true);
 execute 'set local role authenticated';
 v:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');
 insert into public.practice_profiles(user_id,display_name) values(u,'QA Player');
 perform public.practice_hub('allocate',gen_random_uuid(),'{"amount":1000000}');
 perform public.practice_hub('play',k,'{"game":"k3","pick":10}');
 v:=public.practice_hub('play',k,'{"game":"k3","pick":10}');
 if v#>>'{player,compound}'<>'1030000' or v#>>'{today,rounds}'<>'1' then raise exception 'Reward check failed'; end if;
 begin perform public.staff_hub('read',null,'{}');raise exception 'Role check failed'; exception when insufficient_privilege then null;end;
 begin perform public.practice_room_action('create');raise exception 'Under-minimum room allowed';exception when raise_exception then if sqlerrm not like 'Private rooms require 1000%' then raise;end if;end;
 execute 'reset role';
end $test$;
select 'hub-ok' as result;
rollback;
