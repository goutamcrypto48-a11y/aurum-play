-- Disposable staged identities and simulated Auth claims. No emails or durable grants.
begin;
set local statement_timeout='12s';
do $scenario$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); f uuid:=gen_random_uuid();
 sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); sf uuid:=gen_random_uuid();
 ca text; cb text; cf text; pa jsonb; pb jsonb; r jsonb; rid uuid; req uuid; legacy_op uuid:=gen_random_uuid();
 steps int[]:=array[1,4,2,5,3]; start_at timestamptz; challenge_id uuid;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous)
 select x,'fixture-'||x||'@example.invalid',now(),false from unnest(array[a,b,f]) x;
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sa,a,now(),now()),(sb,b,now(),now()),(sf,f,now(),now());
 insert into aurum.staff(id,role) values(f,'finance');
 ca:=jsonb_build_object('sub',a,'role','authenticated','session_id',sa,'aal','aal1','is_anonymous',false)::text;
 cb:=jsonb_build_object('sub',b,'role','authenticated','session_id',sb,'aal','aal1','is_anonymous',false)::text;
 cf:=jsonb_build_object('sub',f,'role','authenticated','session_id',sf,'aal','aal2','is_anonymous',false)::text;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',ca,true);
 pa:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');
 perform set_config('request.jwt.claims',cb,true);
 pb:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');
 perform public.practice_hub('friend',gen_random_uuid(),jsonb_build_object('code',pa#>>'{player,code}'));
 perform set_config('request.jwt.claims',ca,true);
 perform public.practice_hub('confirm',gen_random_uuid(),jsonb_build_object('code',pb#>>'{player,code}'));
 pa:=public.practice_hub('invite',gen_random_uuid(),jsonb_build_object('code',pb#>>'{player,code}'));
 rid:=(pa#>>'{rooms,0,id}')::uuid;
 perform set_config('request.jwt.claims',cb,true);
 pb:=public.practice_hub('read',null,'{}');
 r:=public.practice_room_action('join',null,(pb#>>'{invites,0}')::uuid);
 for i in 1..5 loop
  perform set_config('request.jwt.claims',case when i%2=1 then ca else cb end,true);
  r:=public.practice_room_action('move',rid,null,steps[i],i);
 end loop;
 if r->>'winner' is distinct from 'X' then raise exception 'Incorrect match result'; end if;
 if public.practice_activity()#>>'{daily,0,score}' is distinct from '3' then raise exception 'Standings mismatch'; end if;
 r:=public.practice_challenge('create',gen_random_uuid(),jsonb_build_object('game','k3','code',pb#>>'{player,code}'));
 challenge_id:=(r#>>'{current,id}')::uuid;
 perform set_config('request.jwt.claims',cb,true);
 perform public.practice_challenge('join',gen_random_uuid(),jsonb_build_object('invite',r#>>'{current,invite}'));
 perform public.practice_challenge('pick',gen_random_uuid(),jsonb_build_object('id',challenge_id,'pick',9));
 perform set_config('request.jwt.claims',ca,true);
 r:=public.practice_challenge('read',null,jsonb_build_object('id',challenge_id));
 if r#>>'{current,guestPick}' is not null then raise exception 'Revealed early'; end if;
 r:=public.practice_challenge('pick',gen_random_uuid(),jsonb_build_object('id',challenge_id,'pick',9));
 if r#>>'{current,winner}' is distinct from 'draw' then raise exception 'Expected a draw'; end if;
 -- Historical hold fixture only; this entire transaction rolls back.
 execute 'reset role';
 perform aurum.once_only(a,legacy_op,'convert','{"amount":10000}');
 insert into aurum.requests(owner_id,amount,status) values(a,10000,'pending') returning id into req;
 insert into aurum.events(request_id,actor,status,note) values(req,a,'pending','Historical fixture');
 perform aurum.post(a,legacy_op,'hold','Historical fixture',-10000);
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',cb,true);
 begin
   perform public.practice_hub('cancel',gen_random_uuid(),jsonb_build_object('id',req));
   raise exception 'Unexpected cancellation';
 exception when raise_exception then if sqlerrm<>'Cannot cancel' then raise; end if;
 end;
 perform set_config('request.jwt.claims',cf,true);
 perform public.staff_hub('review',gen_random_uuid(),jsonb_build_object('id',req,'status','under_review','reason','Fixture'));
 perform public.staff_hub('review',gen_random_uuid(),jsonb_build_object('id',req,'status','rejected','reason','Fixture rejected'));
 perform set_config('request.jwt.claims',ca,true);
 pa:=public.practice_hub('read',null,'{}');
 if pa#>>'{player,practice}' is distinct from '1000000' or pa#>>'{requests,0,status}' is distinct from 'rejected' then raise exception 'Refund check failed'; end if;
 if (select count(*) from public.practice_signals)<>1 then raise exception 'Counter isolation'; end if;
 if public.practice_staff_eligible() then raise exception 'Unexpected staff enrollment'; end if;
 perform public.practice_hub('play',gen_random_uuid(),'{"game":"fived","variant":"parity","position":0,"pick":1}');
 r:=public.practice_cup('read',null,'{}');
 if (r->>'reset')::timestamptz>clock_timestamp()+interval '95 seconds' then
   r:=public.practice_cup('start',gen_random_uuid(),jsonb_build_object('day',r->>'day'));
   r:=public.practice_cup('submit',gen_random_uuid(),jsonb_build_object('entry',r->>'entry',
    'answer0',0,'answer1',0,'answer2',0,'answer3',0,'answer4',0,'score',50));
   if r->>'score' is distinct from '0' then raise exception 'Invalid score accepted'; end if;
 end if;
 execute 'reset role';
 update aurum.staff set role='super' where id=f;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',cf,true);
 perform public.practice_center('notify',gen_random_uuid(),jsonb_build_object('code',pa#>>'{player,code}','reason','Synthetic check'));
 perform set_config('request.jwt.claims',cb,true);
 if public.practice_center('read',null,'{}')#>>'{inbox,0,message}' is not null then raise exception 'Unexpected inbox access'; end if;
 perform set_config('request.jwt.claims',ca,true);
 if public.practice_center('read',null,'{}')#>>'{inbox,0,message}' is distinct from 'Synthetic check' then raise exception 'Missing notice'; end if;
 r:=public.practice_hub('timer_start',gen_random_uuid(),'{"game":"wingo","variant":"exact","pick":7,"position":1,"seconds":30}');
 perform set_config('request.jwt.claims',cb,true);
 if public.practice_hub('read',null,'{}')#>>'{timer,id}' is not null then raise exception 'Timed pick leak'; end if;
 perform set_config('request.jwt.claims',ca,true);
 begin
  perform public.practice_hub('timer_end',gen_random_uuid(),jsonb_build_object('id',r#>>'{timer,id}'));
  raise exception 'Early play';
 exception when raise_exception then if sqlerrm<>'Countdown active' then raise; end if;
 end;
 perform public.practice_hub('timer_cancel',gen_random_uuid(),jsonb_build_object('id',r#>>'{timer,id}'));
 start_at:=clock_timestamp();
 for i in 1..50 loop perform public.practice_hub('read',null,'{}'); end loop;
 perform set_config('aurum.fixture_elapsed',round(extract(epoch from clock_timestamp()-start_at)*1000,2)::text,true);
 execute 'reset role';
end $scenario$;
select 'passed' as result,current_setting('aurum.fixture_elapsed') as fifty_serial_reads_ms;
rollback;
