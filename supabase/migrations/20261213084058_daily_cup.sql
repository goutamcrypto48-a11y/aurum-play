-- All additional solo choices are recorded with the server outcome. No stakes or multipliers.
alter table aurum.results add column variant text not null default 'exact',
 add column position smallint not null default 1 check(position between 0 and 5);
create or replace function aurum.play(u uuid,p jsonb) returns boolean language plpgsql set search_path='' as $$
declare
 g text:=p->>'game'; choice int:=(p->>'pick')::int; answer int; details text;
 q aurum.puzzle; nums int[]; v text:=coalesce(p->>'variant','exact');
 pos int:=coalesce((p->>'position')::int,1); correct boolean; cutoff int;
begin
 if choice is null or pos not between 0 and 5 or (g<>'fived' and pos<>1)
 then raise exception 'Invalid choice'; end if;
 if g='sum' and v='exact' and choice between 2 and 400 then
   delete from aurum.puzzle where owner_id=u and challenge=(p->>'challenge')::uuid and expires>clock_timestamp() returning * into strict q;
   answer:=q.a+q.b; details:=q.a||' + '||q.b||' = '||answer;
 elsif g='k3' then
   nums:=array[1+aurum.draw(6),1+aurum.draw(6),1+aurum.draw(6)];
   answer:=nums[1]+nums[2]+nums[3];details:=array_to_string(nums,' + ')||' = '||answer;
 elsif g='fived' then
   nums:=array[aurum.draw(10),aurum.draw(10),aurum.draw(10),aurum.draw(10),aurum.draw(10)];
   answer:=case when pos=0 then nums[1]+nums[2]+nums[3]+nums[4]+nums[5] else nums[pos] end;
   details:=array_to_string(nums,' · ');
 elsif g='motorace' and v='exact' and choice between 1 and 5 then
   answer:=1+aurum.draw(5);details:='Rider '||answer;
 elsif g in ('wingo','trx') then
   answer:=aurum.draw(10);details:=answer::text;
 else raise exception 'Invalid choice'; end if;
 if v='exact' and (g in ('sum','motorace') or (g='k3' and choice between 3 and 18)
   or (g in ('fived','wingo','trx') and pos>0 and choice between 0 and 9)) then correct:=answer=choice;
 elsif v='size' and choice in (0,1) and g in ('fived','k3','wingo','trx') then
   cutoff:=case when g='k3' then 11 when pos=0 then 23 else 5 end;
   correct:=(answer>=cutoff)=(choice=1);
 elsif v='parity' and choice in (0,1) and g in ('k3','fived') then correct:=answer%2=choice;
 elsif v='color' and choice in (0,1,2) and g in ('wingo','trx') then
   correct:=case when choice=2 then answer in (0,5) else answer%2=choice end;
 else raise exception 'Invalid choice'; end if;
 insert into aurum.results(owner_id,game,pick,outcome,won,variant,position) values(u,g,choice,details,correct,v,pos);
 return g='sum' and correct;
end $$;

-- A single opt-in attempt per UTC day. All players get the same number and difficulty of questions.
create table aurum.cup_entries(
 owner_id uuid references aurum.players, day date, entry uuid not null default gen_random_uuid(),
 prompts jsonb not null, deadline timestamptz not null, score smallint check(score between 0 and 50),
 primary key(owner_id,day)
);
create index cup_scores on aurum.cup_entries(day,score desc) where score is not null;
alter table aurum.cup_entries enable row level security;
revoke all on aurum.cup_entries from public,anon,authenticated,service_role;
create function aurum.cup(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); d date:=(clock_timestamp() at time zone 'UTC')::date;
 closing timestamptz:=(d+1)::timestamp at time zone 'UTC'; r aurum.cup_entries;
 marks int:=0; ans text; questions jsonb; fresh boolean:=false;
begin
 if act is null or act not in ('read','start','submit') then raise exception 'Invalid action'; end if;
 if act<>'read' then fresh:=aurum.once_only(u,k,'cup_'||act,p); end if;
 perform from aurum.players where id=u and not suspended and coalesce(excluded_until<=now(),true) for share;
 if not found or exists(select from aurum.staff where id=u) or exists(select from aurum.rules where maintenance)
   then raise exception 'Play unavailable'; end if;
 perform aurum.allow_game('sum');
 if fresh and act='start' then
   if p->>'day' is distinct from d::text or closing-clock_timestamp()<=interval '90 seconds' then raise exception 'Day closing'; end if;
   select jsonb_agg(jsonb_build_array(10+aurum.draw(90),10+aurum.draw(90))) into questions from generate_series(1,5);
   insert into aurum.cup_entries(owner_id,day,prompts,deadline) values(u,d,questions,clock_timestamp()+interval '90 seconds');
 elsif fresh and act='submit' then
   select * into strict r from aurum.cup_entries where owner_id=u and day=d and entry=(p->>'entry')::uuid
    and score is null for update;
   for i in 0..4 loop
     ans:=p->>('answer'||i);
     if ans is null or ans!~'^[0-9]{1,3}$' then raise exception 'Invalid answer'; end if;
     if ans::int=(r.prompts->i->>0)::int+(r.prompts->i->>1)::int then marks:=marks+10; end if;
   end loop;
   update aurum.cup_entries set score=marks where owner_id=u and day=d and deadline>clock_timestamp() and closing>clock_timestamp();
   if not found then raise exception 'Time expired'; end if;
 end if;
 select * into r from aurum.cup_entries where owner_id=u and day=d;
 return jsonb_build_object('day',d,'reset',closing,'entry',r.entry,'deadline',r.deadline,'score',r.score,
   'prompts',case when r.score is null and r.deadline>clock_timestamp() then r.prompts end,
   'standings',(select jsonb_agg(x order by score desc) from
    (select c.score,count(*) players,1+coalesce(sum(count(*)) over(order by c.score desc rows between unbounded preceding and 1 preceding),0) place
      from aurum.cup_entries c join aurum.players a on a.id=c.owner_id
      where c.day=d and c.score is not null and not a.suspended group by c.score)x),
   'history',(select jsonb_agg(x order by day desc) from
    (select day,score from aurum.cup_entries where owner_id=u and day<d order by day desc limit 7)x));
end $$;
create function public.practice_cup(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.cup(act,k,p)
$$;
revoke all on function aurum.play(uuid,jsonb),aurum.cup(text,uuid,jsonb),public.practice_cup(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.cup(text,uuid,jsonb),public.practice_cup(text,uuid,jsonb) to authenticated;
