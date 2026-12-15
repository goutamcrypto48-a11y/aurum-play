-- Practice-only admin operations. No gateway, monetary balance or game outcome changes.
alter table aurum.players add column closed_at timestamptz;
alter table aurum.players add constraint players_closed_suspended check (closed_at is null or suspended);
create table aurum.credit_reversals (
 original_id uuid primary key references aurum.ledger(id),
 reversal_id uuid not null unique references aurum.ledger(id),
 check (original_id<>reversal_id)
);
alter table aurum.credit_reversals enable row level security;
revoke all on table aurum.credit_reversals from public,anon,authenticated;

-- No debit, entry fee, wager, prize or balance reservation. Applies to new private rooms only.
create function aurum.enforce_private_room_minimum() returns trigger
language plpgsql set search_path='' as $$
declare host_uid uuid; available bigint;
begin
 if tg_table_schema='aurum_social' then host_uid:=new.host_id; else host_uid:=new.host; end if;
 select practice+promo into available from aurum.players
   where id=host_uid and not suspended and coalesce(excluded_until<=now(),true) for share;
 if coalesce(available,0)<100000 then
   raise exception 'Private rooms require 1000 available practice points (no fee)';
 end if;
 return new;
end $$;
revoke all on function aurum.enforce_private_room_minimum() from public,anon,authenticated;
create trigger private_room_minimum before insert on aurum_social.rooms
 for each row execute function aurum.enforce_private_room_minimum();
create trigger private_challenge_minimum before insert on aurum.challenges
 for each row when (not new.queued) execute function aurum.enforce_private_room_minimum();

-- Private invoker helper used by the existing verified MFA staff RPC; no direct browser grants.
-- Never returns room invitations, viewer codes, unfinished selections, answers, or auth secrets.
create function aurum.staff_monitor_report() returns jsonb
language sql stable set search_path='' as $$
 with clock as (select date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' as day_start),
 room_index as (
  select r.id,'tic'::text game,r.status,r.host_id host,r.guest_id guest,r.created_at,r.expires_at expires
   from aurum_social.rooms r
  union all
  select c.id,c.game,c.phase,c.host,c.guest,c.created_at,c.expires
   from aurum.challenges c
 ),
 recent_rooms as (
  select r.id,r.game,r.status,h.code host_code,g.code guest_code,r.created_at,r.expires
  from room_index r left join aurum.players h on h.id=r.host left join aurum.players g on g.id=r.guest
  where r.created_at>=now()-interval '7 days' or (r.status in ('waiting','active') and r.expires>now())
  order by r.created_at desc limit 60
 ),
 recent_results as (
  select p.code player_code,r.game,r.at,r.won
  from aurum.results r join aurum.players p on p.id=r.owner_id
  where r.at>=(select day_start from clock)
  order by r.at desc,r.id limit 60
 ),
 current_rounds as (
  select p.code player_code,t.selection->>'game' game,t.ready_at
  from aurum.timed_rounds t join aurum.players p on p.id=t.owner_id
  where t.ready_at>now() and not p.suspended
  order by t.ready_at limit 60
 )
 select jsonb_build_object('generated_at',now(),'day_start',(select day_start from clock),
  'created_today',(select count(*) from room_index where created_at>=(select day_start from clock)),
  'waiting_now',(select count(*) from room_index where status='waiting' and expires>now()),
  'active_now',(select count(*) from room_index where status='active' and expires>now()),
  'rounds_today',(select count(*) from aurum.results where at>=(select day_start from clock)),
  'rooms',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from recent_rooms r),
  'completed_rounds',(select coalesce(jsonb_agg(to_jsonb(r) order by r.at desc),'[]'::jsonb) from recent_results r),
  'current_rounds',(select coalesce(jsonb_agg(to_jsonb(t) order by t.ready_at),'[]'::jsonb) from current_rounds t));
$$;
revoke all on function aurum.staff_monitor_report() from public,anon,authenticated;

CREATE OR REPLACE FUNCTION aurum.staff_hub(act text, k uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=aurum.identity(); job text; amount bigint; target uuid; msg text:=btrim(p->>'reason');
 term text:=lower(left(coalesce(p->>'search',''),80)); focus jsonb; credit aurum.ledger; reverse_id uuid;
begin
 select role into job from aurum.staff where id=u for share;
 if job is null or auth.jwt()->>'aal' is distinct from 'aal2' or exists(select from aurum.players where id=u) then raise exception 'Staff MFA required' using errcode='42501'; end if;
 if act is null or not (act='read' or (job in ('super','finance') and act='review')
 or (job in ('super','moderator') and act in ('suspend','resume'))
 or (job in ('super','support','moderator') and act='reply')
 or (job='super' and act in ('grant','remove','allocate','rules','reverse_credit','close_account','reopen_account'))) then raise exception 'Not permitted' using errcode='42501'; end if;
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
   elsif act='reverse_credit' then
     select l.* into strict credit from aurum.ledger l join aurum.players a on a.id=l.owner_id
     where l.id=(p->>'credit_id')::uuid and a.code=(p->>'code')::uuid and a.id<>u for update of l;
     if not ((credit.kind='topup' and credit.sandbox>0 and credit.practice=0 and credit.promo=0 and credit.compound=0)
         or (credit.kind='promotion' and credit.promo>0 and credit.practice=0 and credit.sandbox=0 and credit.compound=0))
        then raise exception 'Only original positive sandbox or promotional credits can be reversed'; end if;
     if exists(select from aurum.credit_reversals where original_id=credit.id) then raise exception 'Credit already reversed'; end if;
     perform from aurum.players where id=credit.owner_id and sandbox>=credit.sandbox and promo>=credit.promo for update;
     if not found then raise exception 'Insufficient remaining virtual credit; review required'; end if;
     perform aurum.post(credit.owner_id,k,'credit_reversal',msg,0,-credit.promo,-credit.sandbox,0);
     select id into strict reverse_id from aurum.ledger where actor=u and op=k and kind='credit_reversal';
     insert into aurum.credit_reversals(original_id,reversal_id) values(credit.id,reverse_id);
     insert into aurum.notices(receiver,actor,message) values(credit.owner_id,u,'A virtual credit was corrected. Review the wallet ledger.');
   else
     select id into strict target from aurum.players where code=(p->>'code')::uuid and id<>u for update;
     if act='close_account' then
       update aurum.players set suspended=true,closed_at=coalesce(closed_at,clock_timestamp()) where id=target;
     elsif act='reopen_account' then
       update aurum.players set suspended=false,closed_at=null where id=target and closed_at is not null;
       if not found then raise exception 'Account is not closed'; end if;
     elsif act in ('suspend','resume') then
       if act='resume' and exists(select from aurum.players where id=target and closed_at is not null)
          then raise exception 'Closed account requires administrator reopen'; end if;
       update aurum.players set suspended=(act='suspend') where id=target;
     else
       amount:=(p->>'amount')::bigint;
       if amount is null or amount not between 1 and 1000000000000 then raise exception 'Out of range'; end if;
       if act='allocate' then perform aurum.post(target,k,'staff_allocation',msg,-amount,0,0,amount);
       else perform aurum.post(target,k,'promotion',msg,0,case when act='grant' then amount else -amount end); end if;
     end if;
   end if;
 end if;
 if act in ('read','reverse_credit','close_account','reopen_account') and job in ('super','finance') and p->>'code' is not null then
   select id into strict target from aurum.players where code=(p->>'code')::uuid;
   focus:=aurum.summary(target,0)-array['friends','puzzle','tickets','invites','rooms'];
   if job='super' then
     focus:=focus||jsonb_build_object('reversible_credits',
       (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc),'[]'::jsonb) from
        (select l.id,l.kind,l.at,l.promo,l.sandbox from aurum.ledger l
         where l.owner_id=target and ((l.kind='topup' and l.sandbox>0 and l.practice=0 and l.promo=0 and l.compound=0)
            or (l.kind='promotion' and l.promo>0 and l.practice=0 and l.sandbox=0 and l.compound=0))
          and not exists(select from aurum.credit_reversals c where c.original_id=l.id)
         order by l.at desc limit 20)x));
   end if;
 end if;
 return jsonb_build_object('role',job,'settings',to_jsonb(s),'focus',focus,
 'monitor',case when job in ('super','moderator') and act='read' and p->>'monitor'='true' then aurum.staff_monitor_report() end,
 'metrics',(select jsonb_build_object('players',count(*),'online',count(*) filter(where last_seen>now()-interval '2 minutes'),
 'new',count(*) filter(where accepted_at>now()-interval '1 day'),'practice',sum(practice),'compound',sum(compound),
 'active',count(*) filter(where last_seen>now()-interval '1 day')) from aurum.players),
 'rooms',(select count(*) from aurum_social.rooms where status='active' and expires_at>now()),
 'rewards',(select count(*) from aurum.days where paid_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'),
 'popularity',(select jsonb_object_agg(game,n) from (select game,count(*) n from aurum.results group by game)x),
 'queue',(select jsonb_object_agg(status,n) from (select status,count(*) n from aurum.requests group by status)x),
 'customers',(select jsonb_agg(to_jsonb(c)) from
 (select a.code,pr.display_name,a.suspended,a.closed_at,case when job in ('super','support') then us.email end as email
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
end $function$;
