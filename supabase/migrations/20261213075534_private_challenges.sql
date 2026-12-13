-- Free, simultaneous hidden picks. No credits, stakes or controlled outcomes.
create table aurum.challenges (
 id uuid primary key default gen_random_uuid(),
 invite uuid unique not null default gen_random_uuid(), viewer uuid unique not null default gen_random_uuid(),
 host uuid not null references aurum.players, guest uuid references aurum.players,
 target uuid references aurum.players, queued boolean not null default false,
 game text not null check(game in ('wingo','trx','k3','fived','motorace','sum')),
 phase text not null default 'waiting' check(phase in ('waiting','active','finished','closed')),
 a int,b int,h_pick int,g_pick int,answer int,details text,
 h_watch boolean not null default false,g_watch boolean not null default false,
 winner text check(winner in ('host','guest','draw')), created_at timestamptz not null default now(),
 expires timestamptz not null default now()+interval '30 minutes',
 check(host is distinct from guest and host is distinct from target),
 check(not queued or target is null),check(target is null or guest is null or guest=target),
 check((phase='finished')=(winner is not null))
);
create index challenge_host on aurum.challenges(host,created_at desc);
create index challenge_guest on aurum.challenges(guest,created_at desc);
create index challenge_target on aurum.challenges(target,created_at desc);
create index challenge_queue on aurum.challenges(game,created_at) where queued and phase='waiting';
alter table aurum.challenges enable row level security;
revoke all on aurum.challenges from public,anon,authenticated,service_role;

-- Do not expose unrevealed picks, participant IDs or spectator codes without consent.
create function aurum.challenge_view(r aurum.challenges,u uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'game',r.game,'phase',r.phase,'expires',r.expires,
 'side',case when r.host=u then 'host' when r.guest=u then 'guest' when r.target=u then 'invited' else 'spectator' end,
 'invite',case when r.phase='waiting' and not r.queued and u in(r.host,r.target) then r.invite end,
 'viewer',case when r.h_watch and r.g_watch and u in(r.host,r.guest) then r.viewer end,
 'watchAllowed',case when u=r.host then r.h_watch when u=r.guest then r.g_watch else false end,
 'prompt',case when r.phase='active' and r.game='sum' then r.a||' + '||r.b end,
 'submitted',case when u=r.host then r.h_pick is not null when u=r.guest then r.g_pick is not null else false end,
 'winner',r.winner,'details',r.details,
 'canRematch',r.phase='finished' and u in(r.host,r.guest) and exists(select from aurum.friends
  where accepted and (sender,receiver) in ((r.host,r.guest),(r.guest,r.host))),
 'hostPick',case when r.phase='finished' then r.h_pick end,
 'guestPick',case when r.phase='finished' then r.g_pick end)
$$;

create function aurum.challenge(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); r aurum.challenges; dest uuid; g text:=p->>'game'; choice int;
 nums int[]; fresh boolean:=true; role_host boolean;
begin
 if not exists(select from aurum.players where id=u and not suspended and coalesce(excluded_until<=now(),true))
 or exists(select from aurum.staff where id=u) or exists(select from aurum.rules where maintenance)
 then raise exception 'Play unavailable'; end if;
 if act is null or act not in ('create','queue','join','read','pick','close','watch','consent','rematch') then raise exception 'Invalid action'; end if;
 if act not in ('read','watch') then fresh:=aurum.once_only(u,k,'challenge_'||act,p); end if;
 if fresh and act in ('queue','join') and (select count(*) from aurum.challenges
    where guest=u and phase='active' and expires>now())>=5 then raise exception 'Room limit'; end if;
 if fresh and act in ('create','queue','rematch') then
   if act='rematch' then
     select game,case when host=u then guest else host end into strict g,dest from aurum.challenges
       where id=(p->>'id')::uuid and u in(host,guest) and phase='finished' and expires>now();
     if not exists(select from aurum.friends where accepted and (sender,receiver) in ((u,dest),(dest,u))) then raise exception 'Friends only'; end if;
   elsif act='create' and coalesce(p->>'code','')<>'' then
     select id into strict dest from aurum.players where code=(p->>'code')::uuid and not suspended;
     if not exists(select from aurum.friends where accepted and (sender,receiver) in ((u,dest),(dest,u))) then raise exception 'Friends only'; end if;
   end if;
   if (select count(*) from aurum.challenges where host=u and phase in ('waiting','active') and expires>now())>=5
   or (select count(*) from aurum.challenges where host=u and created_at>now()-interval '1 day')>=30 then raise exception 'Room limit'; end if;
   if act='queue' then
     perform pg_advisory_xact_lock(hashtextextended(g,5952));
     if exists(select from aurum.challenges where host=u and queued and game=g and phase='waiting' and expires>now()) then raise exception 'Already waiting'; end if;
     select * into r from aurum.challenges c where queued and game=g and phase='waiting' and host<>u and expires>now()
       and exists(select from aurum.players where id=c.host and not suspended and coalesce(excluded_until<=now(),true))
       and not exists(select from aurum.blocks where (owner_id,target) in ((u,c.host),(c.host,u)))
       order by created_at limit 1 for update skip locked;
   end if;
   if r.id is null then
     insert into aurum.challenges(host,target,game,queued) values(u,dest,g,act='queue') returning * into r;
   else
     update aurum.challenges set guest=u,phase='active',a=1+aurum.draw(100),b=1+aurum.draw(100) where id=r.id returning * into r;
   end if;
 elsif fresh and act='join' then
   select * into strict r from aurum.challenges where invite=(p->>'invite')::uuid and phase='waiting' and not queued
    and host<>u and (target is null or target=u) and expires>now() for update;
   if exists(select from aurum.blocks where (owner_id,target) in ((u,r.host),(r.host,u)))
    or not exists(select from aurum.players where id=r.host and not suspended and coalesce(excluded_until<=now(),true))
    then raise exception 'Room unavailable'; end if;
   update aurum.challenges set guest=u,phase='active',a=1+aurum.draw(100),b=1+aurum.draw(100) where id=r.id returning * into r;
 elsif act='watch' then
   select * into strict r from aurum.challenges where viewer=(p->>'viewer')::uuid and h_watch and g_watch
     and u not in (host,guest) and phase in ('active','finished') and expires>now();
   if exists(select from aurum.blocks bl where (bl.owner_id=u and bl.target in (r.host,r.guest))
    or (bl.target=u and bl.owner_id in (r.host,r.guest))) then raise exception 'Unavailable'; end if;
 elsif fresh and act in ('close','pick','consent') then
   select * into strict r from aurum.challenges where id=(p->>'id')::uuid and u in(host,guest) and expires>now() for update;
   role_host:=r.host=u;
   if act='close' and r.phase in ('waiting','active') then
     update aurum.challenges set phase='closed',viewer=gen_random_uuid(),h_watch=false,g_watch=false where id=r.id returning * into r;
   elsif act='consent' and r.phase in ('active','finished') then
     update aurum.challenges set h_watch=case when role_host then (p->>'allow')::boolean else h_watch end,
       g_watch=case when not role_host then (p->>'allow')::boolean else g_watch end,
       viewer=gen_random_uuid() where id=r.id returning * into r;
   elsif act='pick' and r.phase='active' then
     if exists(select from aurum.blocks where (owner_id,target) in ((r.host,r.guest),(r.guest,r.host)))
       or exists(select from aurum.players where id in(r.host,r.guest) and (suspended or excluded_until>now())) then raise exception 'Match unavailable'; end if;
     choice:=(p->>'pick')::int;
     if choice is null or not (case r.game when 'sum' then choice between 2 and 200 when 'k3' then choice between 3 and 18
       when 'motorace' then choice between 1 and 5 else choice between 0 and 9 end)
       or (case when role_host then r.h_pick else r.g_pick end) is not null then raise exception 'Invalid pick'; end if;
     if role_host then r.h_pick:=choice;else r.g_pick:=choice;end if;
     if r.h_pick is not null and r.g_pick is not null then
       if r.game='sum' then r.answer:=r.a+r.b;r.details:=r.a||' + '||r.b||' = '||r.answer;
       elsif r.game='k3' then
         nums:=array[1+aurum.draw(6),1+aurum.draw(6),1+aurum.draw(6)];
         r.answer:=nums[1]+nums[2]+nums[3];r.details:=array_to_string(nums,' + ')||' = '||r.answer;
       elsif r.game='fived' then
         nums:=array[aurum.draw(10),aurum.draw(10),aurum.draw(10),aurum.draw(10),aurum.draw(10)];
         r.answer:=nums[1];r.details:=array_to_string(nums,' · ');
       elsif r.game='motorace' then r.answer:=1+aurum.draw(5);r.details:='Rider '||r.answer;
       else r.answer:=aurum.draw(10);r.details:=r.answer::text; end if;
       r.phase:='finished';
       r.winner:=case when (r.h_pick=r.answer)=(r.g_pick=r.answer) then 'draw' when r.h_pick=r.answer then 'host' else 'guest' end;
     end if;
     update aurum.challenges set h_pick=r.h_pick,g_pick=r.g_pick,phase=r.phase,winner=r.winner,answer=r.answer,details=r.details
       where id=r.id returning * into r;
   else raise exception 'Action unavailable'; end if;
 end if;
 if act='read' and p->>'id' is not null then
   select * into strict r from aurum.challenges where id=(p->>'id')::uuid and u in(host,guest,target) and expires>now()
    and not exists(select from aurum.blocks bl where (bl.owner_id=u and bl.target in(host,guest)) or (bl.target=u and bl.owner_id in(host,guest)));
 end if;
 return jsonb_build_object('current',case when r.id is not null then aurum.challenge_view(r,u) end,
   'rooms',(select jsonb_agg(aurum.challenge_view(c::aurum.challenges,u) order by c.created_at desc) from
      (select * from aurum.challenges where (u in(host,guest) or (target=u and phase='waiting')) and expires>now()
       and not exists(select from aurum.blocks bl where (bl.owner_id=u and bl.target in(host,guest)) or (bl.target=u and bl.owner_id in(host,guest)))
       order by created_at desc limit 30)c));
end $$;
create function public.practice_challenge(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.challenge(act,k,p)
$$;
revoke all on function aurum.challenge_view(aurum.challenges,uuid),aurum.challenge(text,uuid,jsonb),
 public.practice_challenge(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.challenge(text,uuid,jsonb),public.practice_challenge(text,uuid,jsonb) to authenticated;
