begin;
set local statement_timeout='10s';
do $fixture$
declare u uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); op uuid:=gen_random_uuid();
 arg jsonb:='{"game":"slide","level":1,"revision":0,"steps":[6,7,8]}';
 initial jsonb; v jsonb; current_player jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,'club-'||u||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now());
 execute 'set local role authenticated';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',sid,'aal','aal1','is_anonymous',false)::text,true);
 initial:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');
 if jsonb_array_length(public.practice_club('read',null,'{}')->'levels')<>12 then raise exception 'Level count';end if;
 if jsonb_array_length(public.practice_club('read',null,'{"trail":2}')->'levels')<>24 then raise exception 'Expanded level count';end if;
 v:=public.practice_club('save',gen_random_uuid(),'{"trail":2,"game":"sudoku","level":1,"revision":0,"steps":[100,302]}');
 if not (v->'levels' @> '[{"game":"sudoku","level":1,"moves":2,"revision":1,"complete":false}]') then raise exception 'Missing save';end if;
 v:=public.practice_club('save',gen_random_uuid(),'{"trail":2,"game":"sudoku","level":1,"revision":1,"steps":[403,405,111,113,214]}');
 if not (v->'levels' @> '[{"game":"sudoku","level":1,"best":7,"revision":2,"complete":true}]') then raise exception 'Missing verification';end if;
 v:=public.practice_club('save',op,arg);
 if not (v->'levels' @> '[{"game":"slide","level":1,"best":3,"complete":true,"revision":1}]') then raise exception 'No solve';end if;
 if public.practice_club('save',op,arg) is distinct from v then raise exception 'Retry drift';end if;
 begin perform public.practice_club('save',gen_random_uuid(),arg); raise exception 'Lost revision';exception when sqlstate 'PT409' then null;end;
 begin perform public.practice_club('review',gen_random_uuid(),'{}');raise exception 'Moderator leak';exception when insufficient_privilege then null;end;
 current_player:=public.practice_hub('read',gen_random_uuid(),'{}');
 if current_player->'ledger' is distinct from initial->'ledger' or current_player#>>'{player,coins}' is distinct from '0' or current_player->>'store_enabled' is distinct from 'false' then raise exception 'Ledger drift';end if;
end $fixture$;
rollback;
