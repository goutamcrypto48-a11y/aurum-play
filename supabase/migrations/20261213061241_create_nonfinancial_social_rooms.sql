-- Nonfinancial, two-player, server-authoritative social game. No credits or payment fields.
create schema aurum_social;
revoke all on schema aurum_social from public, anon, authenticated;
grant usage on schema aurum_social to authenticated;
create table aurum_social.rooms (
 id uuid primary key default gen_random_uuid(),
 invite uuid not null unique default gen_random_uuid(),
 host_id uuid not null references auth.users(id) on delete cascade,
 guest_id uuid references auth.users(id) on delete cascade,
 board text not null default '.........' check (board ~ '^[.XO]{9}$'),
 next_mark text not null default 'X' check (next_mark in ('X','O')),
 status text not null default 'waiting' check (status in ('waiting','active','finished','cancelled')),
 winner text check (winner in ('X','O','draw')),
 revision integer not null default 0 check (revision >= 0),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now() + interval '24 hours'),
 check (guest_id is distinct from host_id),
 check (status <> 'waiting' or guest_id is null),
 check (status not in ('active','finished') or guest_id is not null),
 check ((status = 'finished') = (winner is not null))
);
create index rooms_host_created_idx on aurum_social.rooms(host_id, created_at);
create index rooms_guest_idx on aurum_social.rooms(guest_id);
alter table aurum_social.rooms enable row level security;
revoke all on aurum_social.rooms from public, anon, authenticated;

create function aurum_social.room_action(p_action text, p_room_id uuid, p_invite uuid, p_cell integer, p_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 u uuid := auth.uid();
 r aurum_social.rooms%rowtype;
 mark text;
 b text;
 result_mark text;
 line integer[];
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','true') <> 'false'
    or not exists (select 1 from auth.users where id=u and email_confirmed_at is not null and not is_anonymous)
 then raise exception using errcode='42501', message='Verified account required'; end if;
 if p_action is null or p_action not in ('create','join','get','move','cancel') then
   raise exception using errcode='22023', message='Invalid action';
 end if;
 if p_action='create' then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text, 54123));
   if (select count(*) from aurum_social.rooms where host_id=u and created_at > now()-interval '24 hours') >= 20
   or (select count(*) from aurum_social.rooms where host_id=u and expires_at > now() and status in ('waiting','active')) >= 5
   then raise exception using errcode='54000', message='Room limit reached'; end if;
   insert into aurum_social.rooms(host_id) values (u) returning * into r;
 elsif p_action='join' then
   select * into r from aurum_social.rooms where invite=p_invite and expires_at>now() for update;
   if not found or r.host_id=u or (r.status<>'waiting' and r.guest_id is distinct from u)
   or r.status not in ('waiting','active') then
      raise exception using errcode='42501', message='Room unavailable';
   end if;
   if r.status='waiting' then
     update aurum_social.rooms set guest_id=u,status='active',revision=revision+1 where id=r.id returning * into r;
   end if;
 else
   select * into r from aurum_social.rooms where id=p_room_id and expires_at>now() for update;
   if not found or (u is distinct from r.host_id and u is distinct from r.guest_id) then
      raise exception using errcode='42501', message='Room unavailable';
   end if;
   if p_action in ('move','cancel') and p_revision is distinct from r.revision then
      raise exception using errcode='40001', message='Room changed; refresh first';
   end if;
   if p_action='move' then
     mark := case when u=r.host_id then 'X' else 'O' end;
     if r.status<>'active' or mark<>r.next_mark or p_cell is null or p_cell not between 1 and 9
       or substring(r.board from p_cell for 1)<>'.' then
       raise exception using errcode='22023', message='Move unavailable';
     end if;
     b := overlay(r.board placing mark from p_cell for 1);
     foreach line slice 1 in array array[[1,2,3],[4,5,6],[7,8,9],[1,4,7],[2,5,8],[3,6,9],[1,5,9],[3,5,7]] loop
       if substring(b from line[1] for 1)=mark and substring(b from line[2] for 1)=mark
          and substring(b from line[3] for 1)=mark then result_mark:=mark; exit; end if;
     end loop;
     if result_mark is null and position('.' in b)=0 then result_mark:='draw'; end if;
     update aurum_social.rooms set board=b, next_mark=case when mark='X' then 'O' else 'X' end,
       status=case when result_mark is null then 'active' else 'finished' end,
       winner=result_mark, revision=revision+1 where id=r.id returning * into r;
   elsif p_action='cancel' then
     if r.status not in ('waiting','active') then raise exception using errcode='22023',message='Room closed'; end if;
     update aurum_social.rooms set status='cancelled',revision=revision+1 where id=r.id returning * into r;
   end if;
 end if;
 return pg_catalog.jsonb_build_object('id',r.id,'mark',case when u=r.host_id then 'X' else 'O' end,
 'board',r.board,'next_mark',r.next_mark,'status',r.status,'winner',r.winner,'revision',r.revision,
 'expires_at',r.expires_at,'invite',case when u=r.host_id and r.status='waiting' then r.invite else null end);
end;
$$;
revoke all on function aurum_social.room_action(text,uuid,uuid,integer,integer) from public, anon, authenticated;
grant execute on function aurum_social.room_action(text,uuid,uuid,integer,integer) to authenticated;

create function public.practice_room_action(p_action text, p_room_id uuid default null, p_invite uuid default null, p_cell integer default null, p_revision integer default null)
returns jsonb language sql security invoker set search_path = '' as $$
 select aurum_social.room_action(p_action,p_room_id,p_invite,p_cell,p_revision)
$$;
revoke all on function public.practice_room_action(text,uuid,uuid,integer,integer) from public, anon, authenticated;
grant execute on function public.practice_room_action(text,uuid,uuid,integer,integer) to authenticated;
