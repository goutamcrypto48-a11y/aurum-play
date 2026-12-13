-- Friends-only competition. Scores never grant credits. Track future matches from completion.
create table aurum.finishes (
 room uuid primary key references aurum_social.rooms on delete cascade,
 host uuid not null references aurum.players, guest uuid not null references aurum.players,
 winner text not null check(winner in ('X','O','draw')), finished timestamptz not null default now()
);
create index finishes_host on aurum.finishes(host,finished desc);
create index finishes_guest on aurum.finishes(guest,finished desc);
create table aurum.moves (
 room uuid references aurum_social.rooms on delete cascade, revision int, board text not null,
 mark text not null, at timestamptz not null default now(),primary key(room,revision)
);
alter table aurum.finishes enable row level security;
alter table aurum.moves enable row level security;
revoke all on aurum.finishes,aurum.moves from public,anon,authenticated,service_role;

create function aurum.record_board() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is distinct from (case old.next_mark when 'X' then old.host_id else old.guest_id end)
 or auth.uid() is null then raise exception 'Invalid participant'; end if;
 insert into aurum.moves(room,revision,board,mark) values(new.id,new.revision,new.board,old.next_mark);
 if new.status='finished' then
  insert into aurum.finishes(room,host,guest,winner) values(new.id,new.host_id,new.guest_id,new.winner);
 end if;
 return new;
end $$;
revoke all on function aurum.record_board() from public,anon,authenticated,service_role;
create trigger record_board after update of board on aurum_social.rooms
 for each row when (old.board is distinct from new.board) execute function aurum.record_board();

-- One score for each opponent. A win is worth three points, a draw one.
create function aurum.standings(u uuid,since_at timestamptz) returns jsonb language sql stable set search_path='' as $$
 with circle as (
   select u as id union
   select case when sender=u then receiver else sender end from aurum.friends where accepted and u in (sender,receiver)
 ), best as (
   select c.id,case when c.id=f.host then f.guest else f.host end opponent,
   max(case when f.winner='draw' then 1 when (c.id=f.host and f.winner='X') or (c.id=f.guest and f.winner='O') then 3 else 0 end) score
   from circle c join aurum.finishes f on c.id in (f.host,f.guest)
   where f.finished>=since_at and f.host in (select id from circle) and f.guest in (select id from circle)
   and not exists(select from aurum.players x where x.id in (f.host,f.guest) and x.suspended)
   group by c.id,opponent
 ), totals as (select id,sum(score) score from best group by id)
 select jsonb_agg(jsonb_build_object('me',t.id=u,'name',coalesce(p.display_name,'Player'),'score',t.score)
 order by t.score desc,t.id) from totals t left join public.practice_profiles p on p.user_id=t.id
$$;
revoke all on function aurum.standings(uuid,timestamptz) from public,anon,authenticated,service_role;

create function aurum.activity() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); midnight timestamptz:=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC');
begin
 if not exists(select from aurum.players where id=u and not suspended)
 or exists(select from aurum.staff where id=u) then raise exception 'Player required'; end if;
 return jsonb_build_object(
 'daily',aurum.standings(u,midnight),
 'weekly',aurum.standings(u,date_trunc('week',now() at time zone 'UTC') at time zone 'UTC'),
 'sessions',(select jsonb_agg(jsonb_build_object('current',id=(auth.jwt()->>'session_id')::uuid,
 'agent',left(coalesce(user_agent,'Unknown device'),120),'at',created_at) order by created_at desc)
 from (select * from auth.sessions where user_id=u and (not_after is null or not_after>now()) order by created_at desc limit 10) s),
 'streak',(select count(*) from (select day,row_number() over(order by day desc) n from aurum.days where owner_id=u) x
 where day=(now() at time zone 'UTC')::date-(n::int-1)),
 'skill',(select coalesce(sum(skill),0) from aurum.days where owner_id=u),
 'matches',(select jsonb_agg(jsonb_build_object('id',f.room,'finished',f.finished,
   'outcome',case when f.winner='draw' then 'Draw' when (f.host=u and f.winner='X') or (f.guest=u and f.winner='O') then 'Won' else 'Lost' end,
   'rematch',case when exists(select from aurum.friends where accepted and (sender,receiver) in ((f.host,f.guest),(f.guest,f.host))) then p.code end,
   'boards',(select jsonb_agg(board order by revision) from aurum.moves where room=f.room)
 ) order by f.finished desc)
 from (select * from aurum.finishes where u in(host,guest) order by finished desc limit 15) f
 join aurum.players p on p.id=case when f.host=u then f.guest else f.host end)
 );
end $$;
create function public.practice_activity() returns jsonb language sql security invoker set search_path='' as $$
 select aurum.activity()
$$;
revoke all on function aurum.activity(),public.practice_activity() from public,anon,authenticated,service_role;
grant execute on function aurum.activity(),public.practice_activity() to authenticated;
