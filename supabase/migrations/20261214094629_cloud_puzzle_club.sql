-- Cloud puzzle saves are independent of all wallets, daily tasks and prize systems.
create table aurum.club_levels(
 game text not null, level smallint not null check(level between 1 and 3),
 width smallint not null check(width between 3 and 9),
 start_board text not null, goal text not null, clues jsonb not null,
 primary key(game,level),
 check(length(start_board)=width*width and length(goal)=width*width)
);
create table aurum.club_saves(
 owner_id uuid references aurum.players, game text, level smallint,
 board text not null, revision integer not null check(revision>0),
 moves integer not null check(moves>=0), complete boolean not null,
 best integer check(best>0), updated_at timestamptz not null default now(),
 primary key(owner_id,game,level),foreign key(game,level) references aurum.club_levels
);
create index club_best on aurum.club_saves(game,level,best) where best is not null;
create index club_recent on aurum.club_saves(updated_at desc);
create index reports_open on aurum.tickets(subject_id,at desc) where subject_id is not null and reply is null;
alter table aurum.club_levels enable row level security;
alter table aurum.club_saves enable row level security;
revoke all on aurum.club_levels,aurum.club_saves from public,anon,authenticated,service_role;
insert into aurum.club_levels values
('slide',1,3,'123056478','123456780','{}'),
('slide',2,3,'123685407','123456780','{}'),
('slide',3,3,'612350847','123456780','{}'),
('maze-escape',1,5,'@....####.......####.....','.....####.......####.....','{}'),
('maze-escape',2,7,'@....#.####.#....#.#.##.#.#....#....#####........','.....#.####.#....#.#.##.#.#....#....#####........','{}'),
('maze-escape',3,9,'@#...#....#.#.#.##.#.#.#....#.#.#.#..#.#.#.#..#.#.#.#..#.#.#.#..#.#.###....#.....','.#...#....#.#.#.##.#.#.#....#.#.#.#..#.#.#.#..#.#.#.#..#.#.#.#..#.#.###....#.....','{}'),
('sokoban',1,5,'######...##@$.##...######','######...##...##..X######','{"goals":[18]}'),
('sokoban',2,6,'#######....##.##.##.$..##@...#######','#######...X##.##.##....##....#######','{"goals":[10]}'),
('sokoban',3,7,'########.....##..$..##..#..##..$..##@....########','########..X..##.....##..#..##.....##..X..########','{"goals":[10,38]}'),
('nonogram',1,5,'0000000000000000000000000','0010001110111110111000100','{"rows":[[1],[3],[5],[3],[1]],"cols":[[1],[3],[5],[3],[1]]}'),
('nonogram',2,7,'0000000000000000000000000000000000000000000000000','0110110111111111111110111110001110000010000001000','{"rows":[[2,2],[7],[7],[5],[3],[1],[1]],"cols":[[2],[4],[5],[6],[5],[4],[2]]}'),
('nonogram',3,9,'000000000000000000000000000000000000000000000000000000000000000000000000000000000','000111000001111100011101110111000111111111111001111100011010110110010011100010001','{"rows":[[3],[5],[3,3],[3,3],[9],[5],[2,1,2],[2,1,2],[1,1,1]],"cols":[[2,2],[3,2],[6],[3,2],[2,5],[3,2],[6],[3,2],[2,2]]}');
insert into aurum.game_controls(game) select distinct 'club_'||game from aurum.club_levels;

-- Each move is a zero-based board index. Final boards, scores and owners are never inputs.
create function aurum.club(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); a aurum.players; job text; layout aurum.club_levels;
 saved aurum.club_saves; b text; g text; lev int; ver int; n int; i int; j int; dest int;
 step jsonb; piece text; won boolean; total int; valid boolean;
begin
 if act is null or act not in ('read','save','reset','review') or jsonb_typeof(p) is distinct from 'object'
    or octet_length(p::text)>1200 then raise exception 'Invalid puzzle request';end if;
 select role into job from aurum.staff where id=u for share;
 if act='review' then
   if job is null or job not in ('super','moderator') or auth.jwt()->>'aal' is distinct from 'aal2'
      or exists(select from aurum.players where id=u) or p<>'{}'::jsonb then
     raise exception 'Moderator MFA required' using errcode='42501';end if;
   perform aurum.once_only(u,k,'club_review',p);
   return jsonb_build_object('summary',(select jsonb_agg(to_jsonb(r) order by r.game)
     from (select l.game,count(distinct s.owner_id) players,count(s.best) solved,
           count(*) filter(where s.updated_at>now()-interval '7 days') recent
           from aurum.club_levels l left join aurum.club_saves s using(game,level) group by l.game)r),
    'flags',coalesce((select jsonb_agg(to_jsonb(f) order by f.last_at desc)
      from (select a1.code,count(*) reports,count(distinct t.owner_id) reporters,max(t.at) last_at
        from aurum.tickets t join aurum.players a1 on a1.id=t.subject_id
        where t.reply is null and t.subject_id is not null and t.at>now()-interval '7 days'
        group by a1.code having count(distinct t.owner_id)>=2 order by max(t.at) desc limit 25)f),'[]'));
 end if;
 if job is not null then raise exception 'Player only' using errcode='42501';end if;
 if act='read' then
   if p<>'{}'::jsonb then raise exception 'Invalid puzzle read';end if;
   select * into a from aurum.players where id=u;
 else
   valid:=aurum.once_only(u,k,'club_'||act,p);
   select * into a from aurum.players where id=u for update;
 end if;
 if a.id is null or a.suspended then raise exception 'Player unavailable' using errcode='42501';end if;
 if act<>'read' and valid then
   if a.excluded_until>now() or exists(select from aurum.rules where maintenance) then raise exception 'Play paused';end if;
   if p-array['game','level','revision','steps']<>'{}'::jsonb or jsonb_typeof(p->'game') is distinct from 'string'
    or jsonb_typeof(p->'level') is distinct from 'number' or (p->>'level')!~'^[123]$'
    or jsonb_typeof(p->'revision') is distinct from 'number' or (p->>'revision')!~'^[0-9]{1,9}$'
    or jsonb_typeof(p->'steps') is distinct from 'array' then raise exception 'Invalid puzzle input';end if;
   if (act='reset' and jsonb_array_length(p->'steps')<>0)
    or (act='save' and jsonb_array_length(p->'steps') not between 1 and 160) then raise exception 'Invalid step count';end if;
   g:=p->>'game';lev:=(p->>'level')::integer;ver:=(p->>'revision')::integer;
   select * into strict layout from aurum.club_levels where game=g and level=lev;
   perform aurum.allow_game('club_'||g);
   select * into saved from aurum.club_saves where owner_id=u and game=g and level=lev for update;
   if ver<>coalesce(saved.revision,0) then raise exception 'Reload latest progress' using errcode='PT409';end if;
   if act='save' and saved.complete then raise exception 'Restart puzzle first';end if;
   n:=layout.width;
   if act='reset' then b:=layout.start_board;total:=0;
   else b:=coalesce(saved.board,layout.start_board);total:=coalesce(saved.moves,0);end if;
   won:=false;
   for step in select value from jsonb_array_elements(p->'steps') loop
     if won or jsonb_typeof(step)<>'number' or step::text!~'^[0-9]{1,2}$' then raise exception 'Invalid step';end if;
     j:=step::text::int;
     if j>=n*n then raise exception 'Outside board';end if;
     piece:=substr(b,j+1,1);total:=total+1;
     if g='nonogram' then
       b:=overlay(b placing translate(piece,'012','120') from j+1 for 1);
       won:=replace(b,'2','0')=layout.goal;
     else
       i:=strpos(b,case when g='slide' then '0' else '@' end)-1;
       if abs(i/n-j/n)+abs(i%n-j%n)<>1 or piece='#' then raise exception 'Illegal move';end if;
       if g='slide' then
         b:=overlay(overlay(b placing piece from i+1 for 1) placing '0' from j+1 for 1);
         won:=b=layout.goal;
       else
         if piece='$' then
           dest:=j+j-i;
           if dest<0 or dest>=n*n or abs(dest/n-j/n)+abs(dest%n-j%n)<>1 or substr(b,dest+1,1)<>'.'
             then raise exception 'Cannot push';end if;
           b:=overlay(b placing '$' from dest+1 for 1);
         end if;
         b:=overlay(overlay(b placing '.' from i+1 for 1) placing '@' from j+1 for 1);
         if g='maze-escape' then won:=j=n*n-1;
         else won:=not exists(select from generate_series(1,n*n) x where substr(layout.goal,x,1)='X' and substr(b,x,1)<>'$');end if;
       end if;
     end if;
   end loop;
   insert into aurum.club_saves(owner_id,game,level,board,revision,moves,complete,best)
    values(u,g,lev,b,ver+1,total,won,least(saved.best,case when won then total end))
    on conflict(owner_id,game,level) do update set board=excluded.board,revision=excluded.revision,
      moves=excluded.moves,complete=excluded.complete,best=excluded.best,updated_at=clock_timestamp();
 end if;
 return jsonb_build_object('paused',coalesce(a.excluded_until>now(),false) or exists(select from aurum.rules where maintenance),
  'levels',(select jsonb_agg(jsonb_build_object('game',l.game,'level',l.level,'width',l.width,'enabled',gc.enabled,
    'board',coalesce(s.board,l.start_board),'revision',coalesce(s.revision,0),'moves',coalesce(s.moves,0),
    'complete',coalesce(s.complete,false),'best',s.best,'updated',s.updated_at,'clues',l.clues,
    'rank',case when s.best is not null then 1+(select count(*) from aurum.club_saves v join aurum.players z on v.owner_id=z.id
      where v.game=l.game and v.level=l.level and v.best<s.best and not z.suspended) end)
   order by l.game,l.level) from aurum.club_levels l join aurum.game_controls gc on gc.game='club_'||l.game
    left join aurum.club_saves s on s.game=l.game and s.level=l.level and s.owner_id=u));
end $$;
create function public.practice_club(act text,k uuid,p jsonb) returns jsonb
 language sql security invoker set search_path='' as $$select aurum.club(act,k,p)$$;
revoke all on function public.practice_club(text,uuid,jsonb),aurum.club(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.practice_club(text,uuid,jsonb),aurum.club(text,uuid,jsonb) to authenticated;
