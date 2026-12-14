-- Puzzle trail v2. Preserve old client responses and every existing save.
-- New input is always a sequence of integers. Never accept a client board or result.
insert into aurum.club_levels(game,level,width,start_board,goal,clues) values
('sudoku',1,4,'0200301223404003','1234341223414123','{"fixed":"0200301223404003"}'),
('sudoku',2,9,'120456789450000123780123406234000800000800200801204567005670012078900345900000670','123456789456789123789123456234567891567891234891234567345678912678912345912345678','{"fixed":"120456789450000123780123406234000800000800200801204567005670012078900345900000670"}'),
('sudoku',3,9,'120056080000700123000000406004000801060801004801230000000608902670000005010000670','123456789456789123789123456234567891567891234891234567345678912678912345912345678','{"fixed":"120056080000700123000000406004000801060801004801230000000608902670000005010000670"}'),
('jigsaw',1,3,'DHGIACFEB','ABCDEFGHI','{}'),
('jigsaw',2,4,'NEGAIBPKCODFLHJM','ABCDEFGHIJKLMNOP','{}'),
('jigsaw',3,5,'FTOVEGNQXCPRSBLAUJHDKIMWY','ABCDEFGHIJKLMNOPQRSTUVWXY','{}'),
('word-search',1,5,'SUNSVMYNUPQFGLLHTWMADLOGY','sunSVMYNUpQFGLlHTWMadlogy','{"words":["SUN","PLAY","GOLD"]}'),
('word-search',2,6,'WVGEMCBAXRCOIJVGBIOFWEPNQYTVNZRATSOC','wVgemcBaXRCoIJvGBiOFWePnQYTVNZratsOC','{"words":["WAVE","COIN","GEM","STAR"]}'),
('word-search',3,7,'MTILEZCAUZOJLPZQUTOBTEFPUQVREQDRJPAWQTFHKCJNOOMFE','mtileZcaUZOJlPzQUToBTeFPuQVrEQdRJPaWQTFHKcJnoomFe','{"words":["CLOUD","MAZE","RACE","MOON","TILE"]}'),
('crossword',1,3,'.........','CATARETEN','{"hints":["A pet that purrs","You ___ here","Five plus five"]}'),
('crossword',2,4,'................','BALLAREALEADLADY','{"hints":["Round sports equipment","Space inside a shape","Guide the team","A woman"]}'),
('crossword',3,5,'.........................','HEARTEMBERABUSERESINTREND','{"hints":["Organ that pumps blood","Glowing piece of coal","Misuse","Sticky substance from a pine","Direction of change"]}');
insert into aurum.game_controls(game) values('club_sudoku'),('club_jigsaw'),('club_word-search'),('club_crossword');

create or replace function aurum.club(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); a aurum.players; job text; layout aurum.club_levels;
 saved aurum.club_saves; b text; g text; lev int; ver int; n int; i int; j int; dest int;
 expanded boolean:=coalesce(p->'trail'='2'::jsonb,false);
 pos int; dx int; dy int; span int; word text; prior text; newchar text;
 step jsonb; piece text; won boolean; total int; valid boolean;
begin
 if act is null or act not in ('read','save','reset','review') or jsonb_typeof(p) is distinct from 'object'
    or octet_length(p::text)>1200 then raise exception 'Invalid puzzle request';end if;
 if expanded then p:=p-'trail';end if;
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
   if not expanded and g not in ('nonogram','maze-escape','slide','sokoban') then raise exception 'Update client';end if;
   perform aurum.allow_game('club_'||g);
   select * into saved from aurum.club_saves where owner_id=u and game=g and level=lev for update;
   if ver<>coalesce(saved.revision,0) then raise exception 'Reload latest progress' using errcode='PT409';end if;
   if act='save' and saved.complete then raise exception 'Restart puzzle first';end if;
   n:=layout.width;
   if act='reset' then b:=layout.start_board;total:=0;
   else b:=coalesce(saved.board,layout.start_board);total:=coalesce(saved.moves,0);end if;
   won:=false;
   for step in select value from jsonb_array_elements(p->'steps') loop
     if won or jsonb_typeof(step)<>'number' or step::text!~'^[0-9]{1,4}$' then raise exception 'Invalid step';end if;
     j:=step::text::int; i:=j/100;
     if g in ('sudoku','crossword','jigsaw','word-search') then j:=j%100;end if;
     if j>=n*n then raise exception 'Outside board';end if;
     piece:=substr(b,j+1,1);total:=total+1;
     -- The low two digits identify the cell. Higher digits encode a value or the other cell.
     if g='sudoku' or g='crossword' then
       if g='sudoku' then
         if i>n or substr(layout.start_board,j+1,1)<>'0' then raise exception 'Fixed cell or invalid digit';end if;
         newchar:=i::text;
       else
         if i>26 then raise exception 'Invalid letter';end if;
         newchar:=case when i=0 then '.' else chr(64+i) end;
       end if;
       if newchar=piece then raise exception 'Unchanged cell';end if;
       b:=overlay(b placing newchar from j+1 for 1);
       won:=b=layout.goal;
     elsif g='jigsaw' then
       if i>=n*n or i=j then raise exception 'Invalid tile swap';end if;
       b:=overlay(overlay(b placing substr(b,i+1,1) from j+1 for 1) placing piece from i+1 for 1);
       won:=b=layout.goal;
     elsif g='word-search' then
       if i>=n*n or i=j then raise exception 'Invalid endpoints';end if;
       dx:=j%n-i%n;dy:=j/n-i/n;span:=greatest(abs(dx),abs(dy));
       if dx<>0 and dy<>0 and abs(dx)<>abs(dy) then raise exception 'Not a line';end if;
       prior:=b;word:='';
       for offset_no in 0..span loop
         pos:=1+i+offset_no*(j-i)/span;
         piece:=substr(b,pos,1);word:=word||upper(piece);
         b:=overlay(b placing lower(piece) from pos for 1);
       end loop;
       if b=prior or not ((layout.clues->'words') ? word or (layout.clues->'words') ? reverse(word)) then
         raise exception 'Find a new word';end if;
       won:=b=layout.goal;
     elsif g='nonogram' then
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
    left join aurum.club_saves s on s.game=l.game and s.level=l.level and s.owner_id=u
    where expanded or l.game in ('nonogram','maze-escape','slide','sokoban')));
end $$;
