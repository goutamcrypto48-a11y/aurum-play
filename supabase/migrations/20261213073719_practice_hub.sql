-- New sandbox only. Apply once AFTER verifying both earlier migrations.
create schema aurum;
revoke all on schema aurum from public,anon,authenticated,service_role;
grant usage on schema aurum to authenticated;

create table aurum.staff (
 id uuid primary key references auth.users, role text not null check(role in ('super','finance','support','moderator'))
);
create table aurum.players (
 id uuid primary key references auth.users, code uuid not null unique default gen_random_uuid(),
 accepted_at timestamptz not null default now(), terms_version text not null default 'practice-v1',
 suspended boolean not null default false, excluded_until timestamptz,
 last_seen timestamptz not null default now(),
 practice bigint not null default 0 check(practice between 0 and 1000000000000),
 promo bigint not null default 0 check(promo between 0 and 1000000000000),
 sandbox bigint not null default 0 check(sandbox between 0 and 1000000000000),
 compound bigint not null default 0 check(compound between 0 and 1000000000000),
 earned bigint not null default 0 check(earned between 0 and 1000000000000)
);
create table aurum.rules (
 singleton boolean primary key default true check(singleton),
 paused boolean not null default false, bps int not null default 300 check(bps between 0 and 1000),
 required int not null default 1 check(required between 1 and 20),
 task text not null default 'round' check(task in ('round','skill','login')),
 maintenance boolean not null default false, announcement text not null default '' check(length(announcement)<=240)
);
insert into aurum.rules default values;
create table aurum.operations (
 actor uuid not null references auth.users, op uuid not null, action text not null, payload jsonb not null,
 at timestamptz not null default clock_timestamp(), primary key(actor,op)
);
create index ops_rate on aurum.operations(actor,at desc);
create table aurum.ledger (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references aurum.players,
 actor uuid not null references auth.users, op uuid not null, kind text not null,
 practice bigint not null default 0, promo bigint not null default 0, sandbox bigint not null default 0,
 compound bigint not null default 0, reason text not null, at timestamptz not null default now(),
 unique(actor,op,kind),foreign key(actor,op) references aurum.operations
);
create index ledger_history on aurum.ledger(owner_id,at desc,id);
create table aurum.days (
 owner_id uuid references aurum.players, day date, rounds int not null default 0, skill int not null default 0,
 task text not null, required int not null, bps int not null, basis bigint, reward bigint, paid_at timestamptz,
 primary key(owner_id,day)
);
create table aurum.requests (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references aurum.players,
 amount bigint not null check(amount between 100 and 1000000000000), status text not null
 check(status in ('pending','under_review','approved','rejected','cancelled','completed')),
 at timestamptz not null default now()
);
create unique index one_open on aurum.requests(owner_id) where status in ('pending','under_review','approved');
create index request_history on aurum.requests(owner_id,at desc);
create index request_queue on aurum.requests(status,at);
create table aurum.events (
 id bigint generated always as identity primary key, request_id uuid not null references aurum.requests,
 actor uuid not null references auth.users, status text not null, note text not null, at timestamptz not null default now()
);
create index event_actor on aurum.events(actor);
create index event_history on aurum.events(request_id,id);
create table aurum.results (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references aurum.players,
 game text not null, pick int not null, outcome text not null, won boolean not null, at timestamptz not null default now()
);
create index player_games on aurum.results(owner_id,at desc);
create table aurum.puzzle (
 owner_id uuid primary key references aurum.players, challenge uuid not null default gen_random_uuid(),
 a int not null, b int not null, expires timestamptz not null default now()+interval '5 minutes'
);
create table aurum.friends (
 sender uuid references aurum.players, receiver uuid references aurum.players, accepted boolean not null default false,
 at timestamptz not null default now(), check(sender<>receiver),primary key(sender,receiver)
);
create unique index one_pair on aurum.friends(least(sender,receiver),greatest(sender,receiver));
create index incoming on aurum.friends(receiver);
create table aurum.blocks (
 owner_id uuid references aurum.players, target uuid references aurum.players, check(owner_id<>target), primary key(owner_id,target)
);
create table aurum.invites (
 room_id uuid primary key references aurum_social.rooms on delete cascade, receiver uuid not null references aurum.players
);
create index inbox on aurum.invites(receiver);
create table aurum.tickets (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references aurum.players,
 subject_id uuid references aurum.players, message text not null, reply text, at timestamptz not null default now()
);
create index block_target on aurum.blocks(target);
create index ticket_reported on aurum.tickets(subject_id);
create index ticket_history on aurum.tickets(owner_id,at desc);
create index ticket_queue on aurum.tickets(at) where reply is null;

do $$ declare t text; begin
 for t in select tablename from pg_tables where schemaname='aurum' loop
   execute format('alter table aurum.%I enable row level security',t);
 end loop;
end $$;
revoke all on all tables in schema aurum from public,anon,authenticated,service_role;
revoke all on all sequences in schema aurum from public,anon,authenticated,service_role;

create function aurum.identity() returns uuid language plpgsql set search_path='' as $$
declare u uuid := auth.uid();
begin
 if (auth.jwt()->>'aal' is distinct from 'aal2' and exists(select from auth.mfa_factors where user_id=u and status='verified'))
 or u is null or auth.jwt()->>'is_anonymous' is distinct from 'false'
 or not exists (select 1 from auth.users a join auth.sessions s on s.user_id=a.id
 where a.id=u and not a.is_anonymous and a.email_confirmed_at is not null
 and (a.banned_until is null or a.banned_until<=now()) and s.id=(auth.jwt()->>'session_id')::uuid
 and (s.not_after is null or s.not_after>now()))
 then raise exception 'Verified session required' using errcode='42501'; end if;
 return u;
end $$;

-- Count only committed writes. A retry with an identical key and input is a read.
create function aurum.once_only(u uuid,k uuid,act text,p jsonb) returns boolean language plpgsql set search_path='' as $$
begin
 if k is null or p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>1500 then raise exception 'Invalid command'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,884));
 insert into aurum.operations(actor,op,action,payload) values(u,k,act,p) on conflict do nothing;
 if not found then
   if not exists(select from aurum.operations where actor=u and op=k and action=act and payload=p) then raise exception 'Operation conflict'; end if;
   return false;
 end if;
 if (select count(*) from aurum.operations where actor=u and at>clock_timestamp()-interval '1 minute')>30 then raise exception 'Slow down'; end if;
 return true;
end $$;

-- All quantities use integer hundredths of a non-redeemable point.
create function aurum.post(target uuid,k uuid,kind text,reason text,pr bigint default 0,pm bigint default 0,
 sb bigint default 0,cp bigint default 0) returns void language plpgsql set search_path='' as $$
begin
 update aurum.players set practice=practice+pr,promo=promo+pm,sandbox=sandbox+sb,compound=compound+cp,
 earned=earned+case when kind='reward' then cp else 0 end where id=target;
 if not found then raise exception 'Account unavailable'; end if;
 insert into aurum.ledger(owner_id,actor,op,kind,reason,practice,promo,sandbox,compound)
 values(target,auth.uid(),k,kind,reason,pr,pm,sb,cp);
end $$;

create function aurum.transition(rid uuid,next_status text,note text,k uuid,customer boolean)
returns void language plpgsql set search_path='' as $$
declare r aurum.requests; u uuid:=auth.uid();
begin
 select * into strict r from aurum.requests where id=rid for update;
 if customer then
   if r.owner_id<>u or next_status<>'cancelled' or r.status<>'pending' then raise exception 'Cannot cancel'; end if;
 elsif r.owner_id=u or next_status is null or not (
   (r.status='pending' and next_status='under_review') or (r.status='under_review' and next_status in ('approved','rejected'))
   or (r.status='approved' and next_status='completed')) then raise exception 'Invalid transition'; end if;
 if next_status='rejected' and length(btrim(coalesce(note,'')))<3 then raise exception 'Reason required'; end if;
 if next_status in ('rejected','cancelled') then perform aurum.post(r.owner_id,k,'release','Sandbox hold released',r.amount); end if;
 update aurum.requests set status=next_status where id=rid;
 insert into aurum.events(request_id,actor,status,note) values(rid,u,next_status,coalesce(note,''));
end $$;

-- Rejection sampling over uniformly random UUID bytes (outside version/variant bytes).
create function aurum.draw(n int) returns int language plpgsql set search_path='' as $$
declare x int;
begin
 if n<1 or n>256 then raise exception 'Invalid range'; end if;
 loop
  x:=get_byte(uuid_send(gen_random_uuid()),0);
  if x<256-(256%n) then return x%n; end if;
 end loop;
end $$;

create function aurum.play(u uuid,p jsonb) returns boolean language plpgsql set search_path='' as $$
declare g text:=p->>'game'; choice int:=(p->>'pick')::int; answer int; details text; q aurum.puzzle; nums int[];
begin
 if g='sum' then
   delete from aurum.puzzle where owner_id=u and challenge=(p->>'challenge')::uuid and expires>now() returning * into strict q;
   answer:=q.a+q.b; details:=q.a||' + '||q.b||' = '||answer;
 elsif g='k3' and choice between 3 and 18 then
   nums:=array[1+aurum.draw(6),1+aurum.draw(6),1+aurum.draw(6)];
   answer:=nums[1]+nums[2]+nums[3];details:=array_to_string(nums,' + ')||' = '||answer;
 elsif g='fived' and choice between 0 and 9 then
   nums:=array[aurum.draw(10),aurum.draw(10),aurum.draw(10),aurum.draw(10),aurum.draw(10)];
   answer:=nums[1];details:=array_to_string(nums,' · ');
 elsif g='motorace' and choice between 1 and 5 then
   answer:=1+aurum.draw(5);details:='Rider '||answer;
 elsif g in ('wingo','trx') and choice between 0 and 9 then
   answer:=aurum.draw(10);details:=answer::text;
 else raise exception 'Invalid choice'; end if;
 insert into aurum.results(owner_id,game,pick,outcome,won) values(u,g,choice,details,answer=choice);
 return g='sum' and answer=choice;
end $$;

create function aurum.summary(u uuid,page_no integer) returns jsonb language sql set search_path='' as $$
 select jsonb_build_object(
 'player',to_jsonb(p)-'id','settings',to_jsonb(s),
 'today',(select to_jsonb(d)-'owner_id' from aurum.days d where owner_id=u and day=(now() at time zone 'UTC')::date),
 'reset',(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')+interval '1 day',
 'days',(select jsonb_agg(to_jsonb(d)-'owner_id') from (select * from aurum.days where owner_id=u order by day desc limit 14)d),
 'ledger',(select jsonb_agg(to_jsonb(l)-'owner_id'-'actor'-'op') from
 (select * from aurum.ledger where owner_id=u order by at desc,id limit 20 offset page_no*20)l),
 'requests',(select jsonb_agg((to_jsonb(r)-'owner_id')||jsonb_build_object('events',
 (select jsonb_agg(jsonb_build_object('status',status,'note',note,'at',at) order by id) from aurum.events where request_id=r.id)))
 from (select * from aurum.requests where owner_id=u order by at desc limit 20)r),
 'games',(select jsonb_agg(to_jsonb(g)-'owner_id') from (select * from aurum.results where owner_id=u order by at desc limit 15)g),
 'stats',(select jsonb_build_object('won',count(*) filter(where won),'played',count(*)) from aurum.results where owner_id=u),
 'puzzle',(select to_jsonb(q)-'owner_id' from aurum.puzzle q where owner_id=u and expires>now()),
 'friends',(select jsonb_agg(jsonb_build_object('code',v.code,'name',coalesce(pr.display_name,'Player'),
 'state',case when f.accepted then 'friends' when sender=u then 'sent' else 'received' end,
 'online',f.accepted and v.last_seen>now()-interval '2 minutes'))
 from aurum.friends f join aurum.players v on v.id=case when f.sender=u then f.receiver else f.sender end
 left join public.practice_profiles pr on pr.user_id=v.id where u in (sender,receiver)),
 'invites',(select jsonb_agg(r.invite) from aurum.invites i join aurum_social.rooms r on i.room_id=r.id
 where i.receiver=u and r.status='waiting' and r.expires_at>now()),
 'rooms',(select jsonb_agg(jsonb_build_object('id',id,'status',status,'winner',winner,'mark',case when host_id=u then 'X' else 'O' end))
 from (select * from aurum_social.rooms where u in (host_id,guest_id) and expires_at>now() order by created_at desc limit 10)h),
 'tickets',(select jsonb_agg(to_jsonb(t)-'owner_id'-'subject_id') from
 (select * from aurum.tickets where owner_id=u order by at desc limit 10)t))
 from aurum.players p cross join aurum.rules s where p.id=u
$$;

create function aurum.hub(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$

declare
 u uuid:=aurum.identity(); peer_id uuid; a aurum.players; cfg aurum.rules; d aurum.days;
 today date:=(now() at time zone 'UTC')::date; amount bigint; rid uuid; bonus bigint;
 skill_ok boolean:=false; msg text:=btrim(p->>'message'); scale int;
begin
 if exists(select from aurum.staff where id=u) then raise exception 'Use a separate player account'; end if;
 select * into strict cfg from aurum.rules;
 if act is null then raise exception 'Invalid command'; end if;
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
end $$;

create function aurum.staff_hub(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); job text; amount bigint; target uuid; msg text:=btrim(p->>'reason');
 term text:=lower(left(coalesce(p->>'search',''),80)); focus jsonb;
begin
 select role into job from aurum.staff where id=u for share;
 if job is null or auth.jwt()->>'aal' is distinct from 'aal2' then raise exception 'Staff MFA required' using errcode='42501'; end if;
 if act is null or not (act='read' or (job in ('super','finance') and act='review')
 or (job in ('super','moderator') and act in ('suspend','resume'))
 or (job in ('super','support','moderator') and act='reply')
 or (job='super' and act in ('grant','remove','allocate','rules'))) then raise exception 'Not permitted' using errcode='42501'; end if;
 if act<>'read' and aurum.once_only(u,k,act,p) then
   if coalesce(length(msg),0) not between 3 and 240 then raise exception 'Reason required'; end if;
   if act='review' then perform aurum.transition((p->>'id')::uuid,p->>'status',msg,k,false);
   elsif act='reply' then
     update aurum.tickets set reply=msg where id=(p->>'id')::uuid and reply is null;
     if not found then raise exception 'Ticket unavailable'; end if;
   elsif act='rules' then
     update aurum.rules set paused=(p->>'paused')::boolean,bps=(p->>'bps')::int,required=(p->>'required')::int,
       task=p->>'task',maintenance=(p->>'maintenance')::boolean,announcement=coalesce(p->>'announcement','');
     if exists(select from aurum.rules where task='login' and required<>1) then raise exception 'Only one login per day'; end if;
   else
     select id into strict target from aurum.players where code=(p->>'code')::uuid and id<>u for update;
     if act in ('suspend','resume') then update aurum.players set suspended=(act='suspend') where id=target;
     else
       amount:=(p->>'amount')::bigint;
       if amount is null or amount not between 1 and 1000000000000 then raise exception 'Out of range'; end if;
       if act='allocate' then perform aurum.post(target,k,'staff_allocation',msg,-amount,0,0,amount);
       else perform aurum.post(target,k,'promotion',msg,0,case when act='grant' then amount else -amount end); end if;
     end if;
   end if;
 end if;
 if act='read' and job in ('super','finance') and p->>'code' is not null then
   select id into strict target from aurum.players where code=(p->>'code')::uuid;
   focus:=aurum.summary(target,0)-array['friends','puzzle','tickets','invites','rooms'];
 end if;
 return jsonb_build_object('role',job,'settings',to_jsonb(s),'focus',focus,
 'metrics',(select jsonb_build_object('players',count(*),'online',count(*) filter(where last_seen>now()-interval '2 minutes'),
 'new',count(*) filter(where accepted_at>now()-interval '1 day'),'practice',sum(practice),'compound',sum(compound),
 'active',count(*) filter(where last_seen>now()-interval '1 day')) from aurum.players),
 'rooms',(select count(*) from aurum_social.rooms where status='active' and expires_at>now()),
 'rewards',(select count(*) from aurum.days where paid_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'),
 'popularity',(select jsonb_object_agg(game,n) from (select game,count(*) n from aurum.results group by game)x),
 'queue',(select jsonb_object_agg(status,n) from (select status,count(*) n from aurum.requests group by status)x),
 'customers',(select jsonb_agg(to_jsonb(c)) from
 (select a.code,pr.display_name,a.suspended,case when job in ('super','support') then us.email end as email
 from aurum.players a join auth.users us on us.id=a.id left join public.practice_profiles pr on pr.user_id=a.id
 where term='' or a.code::text=term or strpos(lower(pr.display_name),term)>0 or
 (job in ('super','support') and lower(us.email)=term) order by a.accepted_at desc limit 30)c),
 'requests',case when job in ('super','finance') then (select jsonb_agg(to_jsonb(r)) from
 (select req.id,req.amount,req.status,req.at,a.code from aurum.requests req join aurum.players a on a.id=req.owner_id
 where req.status in ('pending','under_review','approved') order by req.at limit 30)r) end,
 'tickets',case when job<>'finance' then (select jsonb_agg(to_jsonb(t)) from
 (select t.id,t.message,a.code,b.code as reported from aurum.tickets t join aurum.players a on a.id=t.owner_id
 left join aurum.players b on t.subject_id=b.id where t.reply is null order by t.at limit 30)t) end,
 'audit',case when job='super' then (select jsonb_agg(to_jsonb(x)) from
 (select o.actor,o.action,o.at,o.payload from aurum.operations o join aurum.staff st on st.id=o.actor order by o.at desc limit 30)x) end)
 from aurum.rules s;
end $$;

-- Replace access to the old helper, leaving its original rules intact.
revoke execute on function aurum_social.room_action(text,uuid,uuid,integer,integer) from authenticated;
create function aurum.room_gate(act text,rid uuid,inv uuid,cell int,rev int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); r aurum_social.rooms;
begin
 if not exists(select from aurum.players where id=u and not suspended and coalesce(excluded_until<=now(),true))
 or exists(select from aurum.rules where maintenance) or exists(select from aurum.staff where id=u) then raise exception 'Play unavailable'; end if;
 if act<>'create' then
   select * into strict r from aurum_social.rooms where case when act='join' then invite=inv else id=rid end for update;
   if (act='join' and exists(select from aurum.invites where room_id=r.id and receiver<>u)) or
     exists(select from aurum.blocks b where (b.owner_id=u and b.target in (r.host_id,r.guest_id))
     or (b.target=u and b.owner_id in (r.host_id,r.guest_id))) then raise exception 'Room unavailable'; end if;
 end if;
 return aurum_social.room_action(act,rid,inv,cell,rev);
end $$;
create or replace function public.practice_room_action(p_action text,p_room_id uuid default null,p_invite uuid default null,
 p_cell integer default null,p_revision integer default null) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.room_gate(p_action,p_room_id,p_invite,p_cell,p_revision)
$$;
create function public.practice_hub(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.hub(act,k,p)
$$;
create function public.staff_hub(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.staff_hub(act,k,p)
$$;
revoke all on all functions in schema aurum from public,anon,authenticated,service_role;
revoke all on function public.practice_hub(text,uuid,jsonb),public.staff_hub(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.hub(text,uuid,jsonb),aurum.staff_hub(text,uuid,jsonb),aurum.room_gate(text,uuid,uuid,int,int),
 public.practice_hub(text,uuid,jsonb),public.staff_hub(text,uuid,jsonb) to authenticated;


-- Restrict the legacy profile API to an active verified session as well.
create function aurum.can_edit_profile() returns boolean language plpgsql stable security definer set search_path='' as $$
declare u uuid:=aurum.identity();
begin
 return not exists(select from aurum.players where id=u and suspended)
    and not exists(select from aurum.staff where id=u);
exception when insufficient_privilege then return false;
end $$;
revoke all on function aurum.can_edit_profile() from public,anon,authenticated,service_role;
grant execute on function aurum.can_edit_profile() to authenticated;
create policy active_session on public.practice_profiles as restrictive for all to authenticated
 using ((select aurum.can_edit_profile())) with check ((select aurum.can_edit_profile()));
