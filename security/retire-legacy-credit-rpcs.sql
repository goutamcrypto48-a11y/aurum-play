-- Retire obsolete simulated wallet commands and outcome demo API. No historical rows are removed.
CREATE OR REPLACE FUNCTION aurum.hub(act text, k uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$

declare
 u uuid:=aurum.identity(); peer_id uuid; a aurum.players; cfg aurum.rules; d aurum.days;
 today date:=(now() at time zone 'UTC')::date; amount bigint; rid uuid; bonus bigint;
 skill_ok boolean:=false; msg text:=btrim(p->>'message'); scale int;
begin
 if exists(select from aurum.staff where id=u) then raise exception 'Use a separate player account'; end if;
 select * into strict cfg from aurum.rules;
 if act is null then raise exception 'Invalid command'; end if;
 if act in ('topup','convert') then raise exception 'Legacy simulated purchases and conversions are disabled' using errcode='42501'; end if;
 if act='accept' and p->>'version'='practice-v1' and aurum.once_only(u,k,act,p) then
   insert into aurum.players(id) values(u) on conflict do nothing;
   if found then perform aurum.post(u,k,'welcome','Welcome practice points',1000000); end if;
 end if;
 if act='read' then
   select * into a from aurum.players where id=u;
 else
   select * into a from aurum.players where id=u for update;
 end if;
 if not found then
   if act='read' then return '{"needsAcceptance":true}'::jsonb; end if;
   raise exception 'Consent required';
 end if;
 if a.suspended then raise exception 'Account suspended' using errcode='42501'; end if;
 if act='read' then return aurum.summary(u,greatest(0,least(10000,coalesce((p->>'page')::int,0)))); end if;
 if act<>'accept' and not aurum.once_only(u,k,act,p) then return aurum.summary(u,0); end if;
 if (cfg.maintenance or a.excluded_until>now()) and act not in ('cancel','ticket','exclude','accept') then raise exception 'Play paused'; end if;
 if act in ('topup','allocate','convert') then
   amount:=(p->>'amount')::bigint;
   if amount is null or amount not between 100 and 1000000000000 then raise exception 'Invalid amount'; end if;
   if act='topup' then
     if amount not between 10000 and 10000000 or amount%100<>0 then raise exception 'Use 100–100000 whole test coins'; end if;
     perform aurum.post(u,k,'topup','Sandbox purchase • no charge',0,0,amount);
   elsif act='allocate' then
     perform aurum.post(u,k,'allocate','Practice allocation',-amount,0,0,amount);
   else
     insert into aurum.requests(owner_id,amount,status) values(u,amount,'pending') returning id into rid;
     insert into aurum.events(request_id,actor,status,note) values(rid,u,'pending','Practice points reserved');
     perform aurum.post(u,k,'hold','Sandbox request '||rid,-amount);
   end if;
 elsif act='cancel' then perform aurum.transition((p->>'id')::uuid,'cancelled','Cancelled by player',k,true);
 elsif act='puzzle' then
   scale:=case p->>'level' when 'expert' then 200 when 'medium' then 80 else 20 end;
   insert into aurum.puzzle(owner_id,a,b) values(u,aurum.draw(scale)+1,aurum.draw(scale)+1)
   on conflict(owner_id) do update set a=excluded.a,b=excluded.b,challenge=excluded.challenge,expires=excluded.expires;
 elsif act='play' then skill_ok:=aurum.play(u,p);
 elsif act='exclude' then
   update aurum.players set excluded_until=greatest(excluded_until,now()+interval '24 hours') where id=u;
 elsif act in ('friend','confirm','decline','block','report','invite','remove') then
   select id into strict peer_id from aurum.players where code=(p->>'code')::uuid and id<>u and not suspended;
   perform pg_advisory_xact_lock(hashtextextended(least(u,peer_id)::text||greatest(u,peer_id)::text,982));
   if act='block' then
     insert into aurum.blocks values(u,peer_id) on conflict do nothing;
     delete from aurum.friends where (sender,receiver) in ((u,peer_id),(peer_id,u));
     delete from aurum.invites i using aurum_social.rooms r where r.id=i.room_id and (r.host_id,i.receiver) in ((u,peer_id),(peer_id,u));
   elsif act='report' then
     if coalesce(length(msg),0) not between 3 and 500 then raise exception 'Report required'; end if;
     insert into aurum.tickets(owner_id,subject_id,message) values(u,peer_id,msg);
   elsif exists(select from aurum.blocks bl where (owner_id,bl.target) in ((u,peer_id),(peer_id,u))) then raise exception 'Unavailable';
   elsif act='friend' then
     if (select count(*) from aurum.friends where sender=u or receiver=u)>=100 then raise exception 'Friend limit'; end if;
     insert into aurum.friends(sender,receiver) values(u,peer_id);
   elsif act='confirm' then
     update aurum.friends set accepted=true where sender=peer_id and receiver=u and not accepted;
     if not found then raise exception 'No invitation'; end if;
   elsif act='invite' then
     if not exists(select from aurum.friends where (sender,receiver) in ((u,peer_id),(peer_id,u)) and accepted)
       then raise exception 'Friend required'; end if;
     rid:=(aurum_social.room_action('create',null,null,null,null)->>'id')::uuid;
     insert into aurum.invites values(rid,peer_id);
   else
     delete from aurum.friends where (sender=peer_id and receiver=u) or (sender=u and receiver=peer_id);
   end if;
 elsif act='ticket' then
   if coalesce(length(msg),0) not between 3 and 500 then raise exception 'Message required'; end if;
   insert into aurum.tickets(owner_id,message) values(u,msg);
 elsif act not in ('accept','checkin','claim') then raise exception 'Invalid action';
 end if;
 if act in ('play','checkin','claim') then
   update aurum.players set last_seen=now() where id=u;
   insert into aurum.days(owner_id,day,rounds,skill,task,required,bps)
   values(u,today,(act='play')::int,skill_ok::int,cfg.task,cfg.required,cfg.bps)
   on conflict(owner_id,day) do update set rounds=aurum.days.rounds+excluded.rounds,skill=aurum.days.skill+excluded.skill
   returning * into d;
   if not cfg.paused and d.paid_at is null and a.compound>0 and
     (case d.task when 'login' then 1 when 'skill' then d.skill else d.rounds end)>=d.required then
     bonus:=round(a.compound::numeric*d.bps/10000)::bigint;
     update aurum.days set basis=a.compound,reward=bonus,paid_at=now() where owner_id=u and day=today;
     perform aurum.post(u,k,'reward','Daily practice reward',0,0,0,bonus);
   end if;
 end if;
 return aurum.summary(u,0);
end $function$;
revoke execute on function public.practice_demo(text,uuid,jsonb),aurum.demo(text,uuid,jsonb) from public,anon,authenticated,service_role;
