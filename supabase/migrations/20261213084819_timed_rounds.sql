-- A countdown locks one selection per player. Draw only when the player returns and finishes.
create table aurum.timed_rounds(
 owner_id uuid primary key references aurum.players, id uuid not null default gen_random_uuid(),
 selection jsonb not null, seconds integer not null check(seconds in (30,60,180,300,600)),
 ready_at timestamptz not null
);
alter table aurum.timed_rounds enable row level security;
revoke all on aurum.timed_rounds from public,anon,authenticated,service_role;

create function aurum.timed_hub(act text,k uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); response jsonb; t aurum.timed_rounds; a aurum.players;
 g text; v text; pos int; n int; duration int;
begin
 if act in ('timer_start','timer_end','timer_cancel') then
   u:=aurum.identity();
   if exists(select from aurum.staff where id=u) then raise exception 'Player required'; end if;
   select * into strict a from aurum.players where id=u and not suspended for update;
   if aurum.once_only(u,k,act,p) then
     if act='timer_start' then
       if a.excluded_until>now() or exists(select from aurum.rules where maintenance) then raise exception 'Play paused'; end if;
       g:=p->>'game';v:=p->>'variant';pos:=(p->>'position')::int;
       n:=(p->>'pick')::int;duration:=(p->>'seconds')::int;
       if (case g when 'wingo' then duration in (30,60,180,300)
         when 'motorace' then duration=60 else g in ('k3','fived','trx') and duration in (60,180,300,600) end)
         is not true then raise exception 'Unsupported time'; end if;
       if ((pos=1 or (g='fived' and pos between 0 and 5)) and case v
         when 'exact' then case g when 'motorace' then n between 1 and 5 when 'k3' then n between 3 and 18
           else pos>0 and n between 0 and 9 end
         when 'parity' then g in ('k3','fived') and n in (0,1)
         when 'size' then g<>'motorace' and n in (0,1)
         when 'color' then g in ('wingo','trx') and n in (0,1,2)
         else false end) is not true then raise exception 'Invalid choice'; end if;
       perform aurum.allow_game(g);
       insert into aurum.timed_rounds(owner_id,selection,seconds,ready_at)
         values(u,jsonb_build_object('game',g,'variant',v,'position',pos,'pick',n),
           duration,clock_timestamp()+make_interval(secs=>duration));
     else
       delete from aurum.timed_rounds where owner_id=u and id=(p->>'id')::uuid returning * into strict t;
       if act='timer_end' then
         if t.ready_at>clock_timestamp() then raise exception 'Countdown active'; end if;
         response:=aurum.hub('play',gen_random_uuid(),t.selection||jsonb_build_object('timer_id',t.id,'seconds',t.seconds));
       end if;
     end if;
   end if;
   if response is null then response:=aurum.hub('read',null,'{}'); end if;
 else
   response:=aurum.hub(act,k,p);
 end if;
 if response ? 'needsAcceptance' then return response; end if;
 return response||jsonb_build_object('timer',(select to_jsonb(x)-'owner_id' from aurum.timed_rounds x where owner_id=u));
end $$;
create or replace function public.practice_hub(act text,k uuid,p jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select aurum.timed_hub(act,k,p)
$$;
revoke all on function aurum.timed_hub(text,uuid,jsonb),public.practice_hub(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function aurum.timed_hub(text,uuid,jsonb),public.practice_hub(text,uuid,jsonb) to authenticated;
