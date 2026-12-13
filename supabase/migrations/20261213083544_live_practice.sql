-- Only an opaque change counter is replicated. Re-read the permission-checked RPC for all content.
create table public.practice_signals (
 owner_id uuid primary key references auth.users on delete cascade,
 revision bigint not null default 1
);
alter table public.practice_signals enable row level security;
revoke all on public.practice_signals from public,anon,authenticated,service_role;
grant select on public.practice_signals to authenticated;
create policy own_signal on public.practice_signals for select to authenticated
 using (owner_id=(select auth.uid()));
do $$
begin
 if exists(select from pg_publication where pubname='supabase_realtime') then
   execute 'alter publication supabase_realtime add table public.practice_signals';
 end if;
end $$;

create function aurum.signal_players() returns trigger language plpgsql set search_path='' as $$
declare ids uuid[];
begin
 if tg_table_name='rooms' then ids:=array[new.host_id,new.guest_id];
 elsif tg_table_name='challenges' then ids:=array[new.host,new.guest,new.target];
 else ids:=array[new.receiver]; end if;
 insert into public.practice_signals(owner_id)
 select distinct x from unnest(ids) x where x is not null order by x
 on conflict(owner_id) do update set revision=public.practice_signals.revision+1;
 return new;
end $$;
create trigger signal_rooms after insert or update on aurum_social.rooms for each row execute function aurum.signal_players();
create trigger signal_duels after insert or update on aurum.challenges for each row execute function aurum.signal_players();
create trigger signal_invitations after insert on aurum.invites for each row execute function aurum.signal_players();

create table aurum.game_controls(game text primary key, enabled boolean not null default true);
insert into aurum.game_controls(game) values('wingo'),('trx'),('fived'),('k3'),('motorace'),('sum'),('tic');
alter table aurum.game_controls enable row level security;
revoke all on aurum.game_controls from public,anon,authenticated,service_role;
create function aurum.allow_game(g text) returns void language plpgsql set search_path='' as $$
begin
 perform from aurum.game_controls where game=g and enabled for share;
 if not found then raise exception 'Game paused'; end if;
end $$;
create function aurum.match_clock() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='rooms' then
   if new.status='cancelled' then return new; end if;
   perform aurum.allow_game('tic');
   if tg_op='UPDATE' then
     if old.expires_at<=clock_timestamp() then raise exception 'Turn expired'; end if;
     new.expires_at:=clock_timestamp()+case when new.status='active' then interval '2 minutes' else interval '24 hours' end;
   end if;
 elsif tg_table_name='challenges' then
   if new.phase='closed' or (tg_op='UPDATE' and old.phase='finished') then return new; end if;
   if tg_op='INSERT' or new.phase<>old.phase or (new.h_pick,new.g_pick) is distinct from (old.h_pick,old.g_pick) then
     perform aurum.allow_game(new.game);
   end if;
   if tg_op='UPDATE' then
     if old.expires<=clock_timestamp() then raise exception 'Challenge expired'; end if;
     if new.phase='active' and old.phase='waiting' then new.expires:=clock_timestamp()+interval '90 seconds';
     elsif new.phase='finished' then new.expires:=clock_timestamp()+interval '30 minutes'; end if;
   end if;
 elsif tg_table_name='puzzle' then perform aurum.allow_game('sum');
 else perform aurum.allow_game(new.game);
 end if;
 return new;
end $$;
create trigger turn_timer before insert or update on aurum_social.rooms for each row execute function aurum.match_clock();
create trigger pick_timer before insert or update on aurum.challenges for each row execute function aurum.match_clock();
create trigger puzzle_control before insert or update on aurum.puzzle for each row execute function aurum.match_clock();
create trigger round_control before insert on aurum.results for each row execute function aurum.match_clock();

-- Return only assignment eligibility before enrollment. No role or staff data until AAL2.
create function aurum.staff_eligible() returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity();
begin
 return exists(select from aurum.staff where id=u) and not exists(select from aurum.players where id=u);
end $$;
create function public.practice_staff_eligible() returns boolean language sql security invoker set search_path='' as $$
 select aurum.staff_eligible()
$$;
revoke all on function aurum.match_clock(),aurum.signal_players(),aurum.allow_game(text),
 aurum.staff_eligible(),public.practice_staff_eligible() from public,anon,authenticated,service_role;
grant execute on function aurum.staff_eligible(),public.practice_staff_eligible() to authenticated;

create table aurum.notices(
 id uuid primary key default gen_random_uuid(), receiver uuid not null references aurum.players,
 actor uuid not null references aurum.staff, message text not null check(length(message) between 3 and 240),
 sent timestamptz not null default clock_timestamp(), opened timestamptz
);
create index notices_inbox on aurum.notices(receiver,sent desc);
create index notices_sender on aurum.notices(actor);
create trigger signal_inbox after insert on aurum.notices for each row execute function aurum.signal_players();
create table aurum.referrals(
 member uuid primary key references aurum.players, sponsor uuid not null references aurum.players,
 submitted timestamptz not null default clock_timestamp(),
 decision text check(decision in ('approved','declined')), reviewed_by uuid references aurum.staff,
 reviewed_at timestamptz, check(member<>sponsor)
);
create index referral_sender on aurum.referrals(sponsor);
create index referral_queue on aurum.referrals(submitted) where decision is null;
create index referral_reviewer on aurum.referrals(reviewed_by);
alter table aurum.referrals enable row level security;
alter table aurum.notices enable row level security;
revoke all on aurum.referrals,aurum.notices from public,anon,authenticated,service_role;
create index results_recent on aurum.results(at desc,game);
create function aurum.center(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); job text; a aurum.players; recipient uuid; ref aurum.referrals;
 msg text:=btrim(p->>'reason'); result jsonb;
begin
 select role into job from aurum.staff where id=u for share;
 if job is not null then
   if job<>'super' or auth.jwt()->>'aal' is distinct from 'aal2' or exists(select from aurum.players where id=u)
     then raise exception 'Restricted' using errcode='42501'; end if;
   if act is null or act not in ('read','notify','toggle','approve','decline') then raise exception 'Invalid operation'; end if;
   if act<>'read' and aurum.once_only(u,k,'center_'||act,p) then
     if msg is null or length(msg) not between 3 and 240 then raise exception 'Provide a reason'; end if;
     if act='toggle' then
       if jsonb_typeof(p->'enabled') is distinct from 'boolean' then raise exception 'Invalid switch'; end if;
       update aurum.game_controls gc set enabled=(p->>'enabled')::boolean where game=p->>'game';
       if not found then raise exception 'Unknown game'; end if;
     else
       select id into strict recipient from aurum.players where code=(p->>'code')::uuid and not suspended for update;
       if act='notify' then
         insert into aurum.notices(receiver,actor,message) values(recipient,u,msg);
       else
         select * into strict ref from aurum.referrals where member=recipient and decision is null for update;
         if act='approve' then
           perform from aurum.players where id=ref.sponsor and not suspended and coalesce(excluded_until<=now(),true) for update;
           if not found or not exists(select from aurum.results where owner_id=recipient and game='sum' and won)
              or exists(select from aurum.players where id=recipient and excluded_until>now())
              or exists(select from aurum.blocks where (owner_id,target) in ((recipient,ref.sponsor),(ref.sponsor,recipient)))
              then raise exception 'Not qualified'; end if;
           perform aurum.post(ref.sponsor,k,'referral',msg,0,2500);
           insert into aurum.notices(receiver,actor,message) values(ref.sponsor,u,'Referral approved. 25 promotional points added.');
         end if;
         update aurum.referrals set decision=case when act='approve' then 'approved' else 'declined' end,
           reviewed_by=u,reviewed_at=clock_timestamp() where member=recipient;
         insert into aurum.notices(receiver,actor,message) values(recipient,u,
           case when act='approve' then 'Your referral was approved.' else 'Your referral was declined.' end);
       end if;
     end if;
   end if;
   result:=jsonb_build_object('queue',(select jsonb_agg(x order by x.submitted) from
    (select a1.code member,a2.code sponsor,r.submitted,
      exists(select from aurum.results where owner_id=r.member and game='sum' and won) qualified
      from aurum.referrals r join aurum.players a1 on a1.id=r.member join aurum.players a2 on a2.id=r.sponsor
      where decision is null order by r.submitted limit 50)x),
    'report',(select jsonb_agg(x order by game) from
     (select game,count(*) rounds,count(distinct owner_id) players,count(*) filter(where won) wins
       from aurum.results where at>=now()-interval '7 days' group by game)x),
    'approved',(select count(*) from aurum.referrals where decision='approved'),
    'delivered',(select count(*) from aurum.notices where opened is not null));
 else
   if act is null or act not in ('read','refer','open') then raise exception 'Restricted' using errcode='42501'; end if;
   if act<>'read' and aurum.once_only(u,k,'center_'||act,p) then
     select * into strict a from aurum.players where id=u and not suspended for update;
     if act='refer' then
       if a.excluded_until>now() or a.accepted_at<now()-interval '7 days' or exists(select from aurum.rules where maintenance)
        then raise exception 'Referral unavailable'; end if;
       select id into strict recipient from aurum.players where code=(p->>'code')::uuid and not suspended
         and id<>u and accepted_at<a.accepted_at and coalesce(excluded_until<=now(),true);
       if exists(select from aurum.blocks where (owner_id,target) in ((recipient,u),(u,recipient))) then raise exception 'Unavailable'; end if;
       insert into aurum.referrals(member,sponsor) values(u,recipient);
     else
       update aurum.notices set opened=coalesce(opened,clock_timestamp()) where receiver=u and id=(p->>'id')::uuid;
       if not found then raise exception 'Unavailable'; end if;
     end if;
   end if;
   if not exists(select from aurum.players where id=u and not suspended) then raise exception 'Access denied' using errcode='42501'; end if;
   result:=jsonb_build_object('inbox',(select jsonb_agg(x order by x.sent desc) from
     (select id,message,sent,opened from aurum.notices where receiver=u order by sent desc limit 50)x),
    'eligible',(select accepted_at>=now()-interval '7 days' from aurum.players where id=u),
    'referral',(select coalesce(decision,'pending') from aurum.referrals where member=u),
    'approved',(select count(*) from aurum.referrals where sponsor=u and decision='approved'));
 end if;
 return result||jsonb_build_object('controls',(select jsonb_object_agg(gc.game,gc.enabled) from aurum.game_controls gc));
end $$;
create function public.practice_center(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.center(act,k,p)
$$;
revoke all on function aurum.center(text,uuid,jsonb),public.practice_center(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.center(text,uuid,jsonb),public.practice_center(text,uuid,jsonb) to authenticated;
