-- Rollback-only synthetic receipts. No actual payments or HTTP.
begin;
set local statement_timeout='12s';
do $test$
declare u uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); bsid uuid:=gen_random_uuid();
 claims text; bclaims text; v jsonb; base jsonb; code text; bcode text; buy jsonb; refund jsonb; bad jsonb;
 ord uuid:=gen_random_uuid(); merch uuid:=gen_random_uuid(); signed jsonb; buy_id uuid:=gen_random_uuid(); op uuid:=gen_random_uuid(); skill_id uuid; answers jsonb; delta bigint; raw_net bigint;
begin
 insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(u,'skill-test-'||u||'@example.invalid',now(),false),(b,'skill-test-'||b||'@example.invalid',now(),false);
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,u,now(),now()),(bsid,b,now(),now());
 claims:=jsonb_build_object('sub',u,'role','authenticated','session_id',sid,'aal','aal1','is_anonymous',false)::text;
 bclaims:=jsonb_build_object('sub',b,'role','authenticated','session_id',bsid,'aal','aal1','is_anonymous',false)::text;
 execute 'set local role authenticated';perform set_config('request.jwt.claims',claims,true);
 base:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');code:=base#>>'{player,code}';
 if base#>>'{player,coins}' is distinct from '0' or base->>'store_enabled' is distinct from 'false' then raise exception 'Store not disconnected';end if;
 begin perform public.practice_store('sync',gen_random_uuid(),'{}');raise exception 'UNCONFIGURED SYNC ALLOWED';
 exception when raise_exception then if sqlerrm<>'Coin store is not connected' then raise;end if;end;
 begin perform public.practice_store('start_skill',op,'{"consent":"fixed-skill-access-v1"}');raise exception 'FREE PAID ACCESS ALLOWED';
 exception when raise_exception then if sqlerrm<>'Insufficient purchased skill credits' then raise;end if;end;
 begin perform aurum.store_apply(u,'[]');raise exception 'CLIENT CREDIT ALLOWED';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',bclaims,true);
 v:=public.practice_hub('accept',gen_random_uuid(),'{"version":"practice-v1"}');bcode:=v#>>'{player,code}';
 execute 'reset role';
 begin update aurum.store_config set enabled=true;raise exception 'UNREVIEWED ACTIVATION ALLOWED';exception when check_violation then null;end;
 buy:=jsonb_build_object('id',buy_id,'settlement_id',gen_random_uuid(),'player',code,'coins',200,'kind','purchase','status','approved','approved_at',now());
 for bad in select value from jsonb_array_elements(jsonb_build_array(jsonb_build_object('utr','synthetic-only','player',code),buy-'status',
  buy||'{"status":"failed"}',buy||'{"status":"rejected"}',buy||'{"coins":200.5}',buy||'{"status":"pending"}',buy||'{"coins":199}',buy||jsonb_build_object('player',bcode))) loop
  begin perform aurum.store_apply(u,jsonb_build_array(bad));raise exception 'UNAPPROVED CREDIT ACCEPTED';
  exception when raise_exception then if sqlerrm<>'Invalid approved feed' then raise;end if;end;
 end loop;
 -- A claimed approval without independently supplied receipt evidence must now fail.
 begin perform aurum.store_apply(u,jsonb_build_array(buy));raise exception 'MISSING RECEIPT ACCEPTED';
 exception when raise_exception then if sqlerrm<>'Verified payment evidence required' then raise;end if;end;
 perform aurum.payment_open(ord,code::uuid,merch,200);
 signed:=buy||jsonb_build_object('order_id',ord,'merchant',merch,'approval_id',gen_random_uuid(),'receipt_id',gen_random_uuid(),
  'received_at',now(),'receipt_status','settled','currency','INR','paise',20000,'utr_digest',replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));
 if aurum.payment_post(signed)<>'approved' then raise exception 'Purchase status failed';end if;
 if aurum.store_net(u)<>200 then raise exception 'Purchase credit failed';end if;
 delta:=aurum.store_apply(u,jsonb_build_array(buy));if delta<>0 then raise exception 'Idempotency failed';end if;
 -- A distinct feed row cannot reuse an approved settlement.
 begin
  perform aurum.store_apply(u,jsonb_build_array(buy||jsonb_build_object('id',gen_random_uuid())));
  raise exception 'DUPLICATE SETTLEMENT ACCEPTED';
 exception when unique_violation then null;end;
 -- A failed batch must leave no new credit, regardless of which guard rejects it.
 bad:=buy||jsonb_build_object('id',gen_random_uuid(),'settlement_id',gen_random_uuid());
 begin
  perform aurum.store_apply(u,jsonb_build_array(bad,buy||'{"status":"pending"}'));
  raise exception 'PARTIAL BATCH ACCEPTED';
 exception when raise_exception then if sqlerrm not in ('Invalid approved feed','Verified payment evidence required') then raise;end if;end;
 if aurum.store_net(u)<>200 then raise exception 'Partial credit escaped rollback';end if;
 begin perform aurum.store_apply(u,jsonb_build_array(buy||'{"coins":201}'));raise exception 'CONFLICT ALLOWED';
 exception when raise_exception then if sqlerrm<>'Conflicting approved entry' then raise;end if;end;
 begin perform aurum.store_apply(b,jsonb_build_array(buy||jsonb_build_object('player',bcode)));raise exception 'CROSS PLAYER REPLAY ALLOWED';
 exception when raise_exception then if sqlerrm<>'Conflicting approved entry' then raise;end if;end;
 execute 'set local role authenticated';perform set_config('request.jwt.claims',claims,true);
 v:=public.practice_store('start_skill',op,'{"consent":"fixed-skill-access-v1"}');skill_id:=(v#>>'{store_skill,id}')::uuid;
 if v#>>'{player,coins}' is distinct from '199' or skill_id is null then raise exception 'Fixed price failed';end if;
 v:=public.practice_store('start_skill',op,'{"consent":"fixed-skill-access-v1"}');
 if v#>>'{player,coins}' is distinct from '199' or v#>>'{store_skill,id}' is distinct from skill_id::text then raise exception 'Double charge';end if;
 select jsonb_agg((q->>'a')::int+(q->>'b')::int) into answers from jsonb_array_elements(v#>'{store_skill,questions}') q;
 perform set_config('request.jwt.claims',bclaims,true);
 begin perform public.practice_store('finish_skill',gen_random_uuid(),jsonb_build_object('id',skill_id,'answers',answers));raise exception 'CROSS PLAYER SESSION';
 exception when raise_exception then if sqlerrm<>'Skill session unavailable' then raise;end if;end;
 perform set_config('request.jwt.claims',claims,true);
 v:=public.practice_store('finish_skill',gen_random_uuid(),jsonb_build_object('id',skill_id,'answers',answers));
 if v#>>'{store_skill,score}' is distinct from '10' or v#>>'{player,coins}' is distinct from '199' then raise exception 'Skill session score or debit incorrect';end if;
 for bad in select value from jsonb_array_elements(jsonb_build_array('practice','promo','sandbox','compound','earned')) loop
  if v->'player'->(bad#>>'{}') is distinct from base->'player'->(bad#>>'{}') then raise exception 'Practice balance changed';end if;
 end loop;
 if v->'ledger' is distinct from base->'ledger' or v->'stats' is distinct from base->'stats' or v->'today' is distinct from base->'today' then raise exception 'Paid skill session leaked into game rewards';end if;
 execute 'reset role';
 refund:=jsonb_build_object('id',gen_random_uuid(),'settlement_id',gen_random_uuid(),'player',code,'coins',-200,'kind','reversal','status','approved','original_purchase_id',buy_id,'approved_at',now());
 begin perform aurum.store_apply(b,jsonb_build_array(refund||jsonb_build_object('player',bcode)));raise exception 'CROSS-OWNER REFUND';
 exception when raise_exception then if sqlerrm<>'Invalid linked reversal' then raise;end if;end;
 begin perform aurum.store_apply(u,jsonb_build_array(refund-'original_purchase_id'));raise exception 'UNLINKED REFUND';
 exception when raise_exception then if sqlerrm<>'Invalid approved feed' then raise;end if;end;
 signed:=(refund-'original_purchase_id')||jsonb_build_object('order_id',ord,'merchant',merch,'kind','refund','original_id',buy_id,
  'coins',200,'approval_id',gen_random_uuid(),'receipt_id',gen_random_uuid(),'received_at',now(),'receipt_status','settled',
  'currency','INR','paise',20000,'utr_digest',replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''));
 if aurum.payment_post(signed)<>'refunded' then raise exception 'Refund failed';end if;
 delta:=aurum.store_apply(u,jsonb_build_array(refund));if delta<>0 then raise exception 'Refund replay %',delta;end if;
 select aurum.store_net(u) into raw_net;if raw_net<>-1 then raise exception 'Refund net %',raw_net;end if;
 execute 'set local role authenticated';perform set_config('request.jwt.claims',claims,true);
 v:=public.practice_store('read',null,'{}');
 if v#>>'{player,coins}' is distinct from '0' or v->>'store_shortfall' is distinct from '1' then raise exception 'Refund shortfall missing';end if;
 begin perform public.practice_store('start_skill',gen_random_uuid(),'{"consent":"fixed-skill-access-v1"}');raise exception 'SPEND AFTER REFUND';
 exception when raise_exception then if sqlerrm<>'Insufficient purchased skill credits' then raise;end if;end;
 execute 'reset role';
end $test$;
select 'approved-skill-store-ok' as result;
rollback;