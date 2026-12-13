-- Isolated staging only. Send at most four simultaneous copies, then check that all rolled back.
begin;
set local statement_timeout='5s';
set local lock_timeout='2s';
do $batch$
declare
 u uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); data jsonb; started timestamptz;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,'batch-'||u||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now());
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',sid,'role','authenticated','aal','aal1','is_anonymous',false)::text,true);
 perform public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');
 started:=clock_timestamp();
 for i in 1..25 loop
   data:=public.practice_hub('read',null,'{}');
   if data#>>'{player,practice}' is distinct from '1000000' then raise exception 'Invalid practice balance'; end if;
 end loop;
 perform set_config('aurum.batch_start',started::text,true);
 perform set_config('aurum.batch_end',clock_timestamp()::text,true);
 execute 'reset role';
end $batch$;
select 'passed' result,current_setting('aurum.batch_start') as started,current_setting('aurum.batch_end') as finished;
rollback;
