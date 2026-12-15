-- No public intake. Only the isolated trusted order worker can bind a receipt claim.
create table aurum.order_references (
 order_id uuid primary key references aurum.payment_orders(id),
 digest text not null unique check(digest ~ '^[a-f0-9]{64}$'),
 at timestamptz not null default clock_timestamp()
);
alter table aurum.order_references enable row level security;
revoke all on aurum.order_references from public,anon,authenticated,service_role;
create trigger keep_order_references before update or delete or truncate on aurum.order_references
 for each statement execute function aurum.reject_history_edit();
create function aurum.match_reference() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='purchase' and exists(select from aurum.order_references
      where order_id=new.order_id and digest<>new.utr_digest) then
    raise exception 'Receipt reference mismatch';end if;
 return new;
end $$;
revoke all on function aurum.match_reference() from public,anon,authenticated,service_role;
create trigger match_reference before insert on aurum.payment_receipts
 for each row execute function aurum.match_reference();
-- Dispute review never posts ledger entries, issues credits or changes game results.
create table aurum.order_reviews (
 order_id uuid not null references aurum.payment_orders(id),
 revision int not null check(revision>0),
 held boolean not null,
 actor uuid not null,
 op uuid not null,
 reason text not null,
 at timestamptz not null default clock_timestamp(),
 primary key(order_id,revision),unique(actor,op),
 foreign key(actor,op) references aurum.operations(actor,op)
);
alter table aurum.order_reviews enable row level security;
revoke all on aurum.order_reviews from public,anon,authenticated,service_role;
create trigger keep_order_reviews before update or delete or truncate on aurum.order_reviews
 for each statement execute function aurum.reject_history_edit();

create function aurum.held_total(u uuid) returns bigint language sql stable set search_path='' as $$
 select coalesce(sum(o.coins),0) from aurum.payment_orders o
 where o.owner_id=u and o.state='approved'
 and (select h.held from aurum.order_reviews h where h.order_id=o.id order by revision desc limit 1)
$$;
revoke all on function aurum.held_total(uuid) from public,anon,authenticated,service_role;
-- An approved purchase under review is unavailable. A later verified return
-- removes the approval automatically, so that it cannot be subtracted twice.
create or replace function aurum.store_net(u uuid) returns bigint language sql stable set search_path='' as $$
 select coalesce((select sum(coins) from aurum.store_entries where owner_id=u),0)
      - coalesce((select sum(cost) from aurum.store_skill_sessions where owner_id=u),0)
      - aurum.held_total(u)
$$;

create function aurum.staff_review(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); job text; who uuid; oid uuid; ord aurum.payment_orders;
 prev int; changed boolean; why text; result jsonb; cursor_id uuid; cutoff timestamptz;
begin
 select role into job from aurum.staff where id=u for share;
 if job is null or auth.jwt()->>'aal' is distinct from 'aal2' or exists(select from aurum.players where id=u)
 then raise exception 'Staff MFA required' using errcode='42501';end if;
 if k is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>1100 or
   p->>'code' is null then raise exception 'Invalid review request';end if;
 select id into strict who from aurum.players where code=(p->>'code')::uuid;
 if act='games' then
   if job not in ('super','moderator') or p-array['code','before']<>'{}'::jsonb
     then raise exception 'Game review restricted' using errcode='42501';end if;
   perform aurum.once_only(u,k,'review_games',p);
   cursor_id:=(p->>'before')::uuid;
   if cursor_id is not null then
     select at into strict cutoff from aurum.results where owner_id=who and id=cursor_id;
   end if;
   -- Only completed solo outcomes are visible. No unfinished picks, invites,
   -- spectator credentials, board contents, email addresses or device details.
   select jsonb_build_object('code',p->>'code',
    'rounds',coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc) from (
     select id,game,at,won,outcome,variant,position,pick from aurum.results
     where owner_id=who and (cutoff is null or (at,id)<(cutoff,cursor_id))
     order by at desc,id desc limit 26)x),'[]'::jsonb),
    'timer',(select jsonb_build_object('game',selection->>'game','ready',ready_at) from aurum.timed_rounds where owner_id=who),
    'puzzles',coalesce((select jsonb_agg(jsonb_build_object('game',game,'level',level,'moves',moves,'complete',complete,'at',updated_at) order by updated_at desc)
      from aurum.club_saves where owner_id=who),'[]'::jsonb),
    'cups',coalesce((select jsonb_agg(to_jsonb(x) order by x.day desc) from (
     select day,score,deadline from aurum.cup_entries where owner_id=who order by day desc limit 30)x),'[]'::jsonb),
    'rooms',coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from (
     select 'tic' game,created_at as at,
       case when status in ('waiting','active') and expires_at<=now() then 'expired' else status end as phase,
       case when status='finished' then case when winner='draw' then 'draw' when (host_id=who and winner='X') or (guest_id=who and winner='O') then 'won' else 'lost' end end as result
       from aurum_social.rooms where host_id=who or guest_id=who
     union all
     select game,created_at,
       case when phase in ('waiting','active') and expires<=now() then 'expired' else phase end,
       case when phase='finished' then case when winner='draw' then 'draw' when (host=who and winner='host') or (guest=who and winner='guest') then 'won' else 'lost' end end
       from aurum.challenges where host=who or guest=who
     order by at desc limit 30)x),'[]'::jsonb)
   ) into result;
   return result;
 end if;
 if job<>'super' or act is null or act not in ('hold','release') then
   raise exception 'Administrator required' using errcode='42501';end if;
 why:=btrim(p->>'reason');oid:=(p->>'order_id')::uuid;
 if p-array['code','order_id','purchase_id','revision','reason']<>'{}'::jsonb
    or oid is null or p->>'purchase_id' is null
    or jsonb_typeof(p->'revision') is distinct from 'number' or (p->>'revision')!~'^[0-9]{1,9}$'
    or jsonb_typeof(p->'reason') is distinct from 'string' or length(why) not between 5 and 220
    or why~'[[:cntrl:]]' then raise exception 'Invalid review details';end if;
 changed:=aurum.once_only(u,k,'payment_'||act,p);
 -- Same lock order as the trusted settlement importer. Only the database
 -- may determine ownership, amount and the identity of the original receipt.
 select * into strict ord from aurum.payment_orders where id=oid and owner_id=who for update;
 perform 1 from aurum.players where id=who for update;
 select coalesce(max(revision),0) into prev from aurum.order_reviews where order_id=oid;
 if changed then
   if ord.state<>'approved' or not exists(
     select from aurum.payment_receipts r join aurum.store_entries e on e.id=r.id
     where r.order_id=oid and r.kind='purchase' and r.id=(p->>'purchase_id')::uuid
       and e.owner_id=who and e.coins=ord.coins)
    then raise exception 'Original approved receipt required';end if;
   if prev<>(p->>'revision')::int or (prev%2=1)=(act='hold') then
     raise exception 'Refresh the order status' using errcode='PT409';end if;
   insert into aurum.order_reviews(order_id,revision,held,actor,op,reason)
      values(oid,prev+1,act='hold',u,k,why);
   prev:=prev+1;
 end if;
 return jsonb_build_object('order_id',oid,'revision',prev,'held',ord.state='approved' and prev%2=1);
end $$;
create function public.staff_review(act text,k uuid,p jsonb) returns jsonb language sql security invoker
 set search_path='' as $$select aurum.staff_review(act,k,p)$$;
revoke all on function public.staff_review(text,uuid,jsonb),aurum.staff_review(text,uuid,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.staff_review(text,uuid,jsonb),aurum.staff_review(text,uuid,jsonb) to authenticated;

create or replace function aurum.summary(u uuid,page_no integer) returns jsonb language sql set search_path='' as $$
 select jsonb_set(s,'{player,coins}',to_jsonb(aurum.store_balance(u)))||jsonb_build_object(
  'store_enabled',aurum.store_ready(),
  'store_url',case when aurum.store_ready() then (select url from aurum.store_config where singleton) else null end,
  'store_held',aurum.held_total(u),
  'store_shortfall',greatest(0,-aurum.store_net(u)-aurum.held_total(u)),
  'store_last_sync',(select at from aurum.store_syncs where owner_id=u),
  'store',(select coalesce(jsonb_agg(to_jsonb(x) order by at desc,id),'[]'::jsonb)
     from (select id,coins,kind,at,original_purchase_id from aurum.store_entries where owner_id=u order by at desc,id limit 10)x),
  'store_skill',(select to_jsonb(t)-'owner_id'-'op' from aurum.store_skill_sessions t where owner_id=u order by (completed_at is null) desc,created_at desc,id limit 1))
 from aurum.summary_base(u,page_no) s
$$;

create or replace function aurum.payment_history(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); job text; staff boolean; cursor_id uuid; stamp timestamptz;
 rows_json jsonb; filt text; section text; stats jsonb;
begin
 if act is distinct from 'read' or jsonb_typeof(p) is distinct from 'object'
    or octet_length(p::text)>200 or p-array['before','section','filter']<>'{}'::jsonb then
   raise exception 'Invalid history request';end if;
 select role into job from aurum.staff where id=u for share;
 staff:=job is not null;
 if staff then
  if job not in ('super','finance') or auth.jwt()->>'aal' is distinct from 'aal2'
    or exists(select from aurum.players where id=u) then raise exception 'Finance MFA required' using errcode='42501';end if;
  perform aurum.once_only(u,k,'payments_read',p);
 elsif not exists(select from aurum.players where id=u and not suspended) then
  raise exception 'Player access denied' using errcode='42501';
 end if;
 section:=coalesce(p->>'section','orders');filt:=coalesce(p->>'filter','all');cursor_id:=(p->>'before')::uuid;
 if section not in ('orders','usage','alerts') or (section='alerts' and not staff)
    or filt not in ('all','pending','approved','refunded','reversed','rejected','failed')
    or (section<>'orders' and filt<>'all') then raise exception 'Invalid section';end if;
 if staff then
  select jsonb_build_object('pending',count(*) filter(where state='pending'),
    'approved',count(*) filter(where state='approved'),'returns',count(*) filter(where state in ('refunded','reversed')),
    'unresolved',count(*) filter(where state='pending' and (checks>=12 or created_at<now()-interval '24 hours')),
    'duplicates',(select count(*) from aurum.payment_log where event='duplicate'),
    'ledger_net',coalesce(sum(case when state='approved' then coins else 0 end),0),
    'difference',coalesce(sum(case when state='approved' then coins else 0 end),0)-
      (select coalesce(sum(coins),0) from aurum.store_entries)) into stats from aurum.payment_orders;
 end if;
 if section='orders' then
  if cursor_id is not null then
   select created_at into strict stamp from aurum.payment_orders where id=cursor_id and (staff or owner_id=u);
  end if;
  select jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc) into rows_json from (
   select o.id,o.state,o.coins,o.paise,exists(select from aurum.order_references z where z.order_id=o.id) as reference_received,
     (o.state='approved' and coalesce(h.held,false)) as held,coalesce(h.revision,0) as review_revision,
     o.created_at as at,o.updated_at,o.checks,
     case when staff then a.code end as player,
     b.id as purchase_id,r.id as return_id,b.approved_at,r.approved_at as returned_at,
     case when o.state='pending' then o.checks>=12 or o.created_at<now()-interval '24 hours' else false end as delayed
   from aurum.payment_orders o join aurum.players a on a.id=o.owner_id
   left join lateral (select revision,held from aurum.order_reviews where order_id=o.id order by revision desc limit 1)h on true
   left join aurum.payment_receipts b on b.order_id=o.id and b.kind='purchase'
   left join aurum.payment_receipts r on r.order_id=o.id and r.kind<>'purchase'
   where (staff or o.owner_id=u) and (filt='all' or o.state=filt)
    and (stamp is null or (o.created_at,o.id)<(stamp,cursor_id))
   order by o.created_at desc,o.id desc limit 26)x;
 elsif section='usage' then
  if cursor_id is not null then
   select created_at into strict stamp from aurum.store_skill_sessions where id=cursor_id and (staff or owner_id=u);
  end if;
  select jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc) into rows_json from (
   select s.id,s.created_at as at,-s.cost as coins,case when staff then a.code end as player,
     case when s.completed_at is null then 'open' else 'complete' end as state
   from aurum.store_skill_sessions s join aurum.players a on a.id=s.owner_id
   where (staff or s.owner_id=u) and (stamp is null or (s.created_at,s.id)<(stamp,cursor_id))
   order by s.created_at desc,s.id desc limit 26)x;
 else
  if cursor_id is not null then select at into strict stamp from aurum.payment_log where id=cursor_id;end if;
  select jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc) into rows_json from (
   select l.id,l.order_id,l.at,l.event as state,a.code as player
   from aurum.payment_log l join aurum.payment_orders o on o.id=l.order_id join aurum.players a on a.id=o.owner_id
   where l.event in ('duplicate','review','unavailable') and (stamp is null or (l.at,l.id)<(stamp,cursor_id))
   order by l.at desc,l.id desc limit 26)x;
 end if;
 return jsonb_build_object('enabled',false,'staff',staff,'summary',stats,'section',section,'filter',filt,'rows',coalesce(rows_json,'[]'));
end $$;
