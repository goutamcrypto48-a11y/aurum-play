-- Support for previously sent payments only. Nothing here writes to an order,
-- receipt, wallet, entitlement or store switch. A reference is never settlement.
create table aurum.utr_pepper (
 singleton boolean primary key default true check(singleton),
 secret bytea not null default (uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()))
);
insert into aurum.utr_pepper default values;
create table aurum.utr_cases (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references aurum.players(id),
 fingerprint bytea not null unique,
 ending text not null check(ending ~ '^[0-9]{4}$'),
 at timestamptz not null default clock_timestamp()
);
create index utr_owner_page on aurum.utr_cases(owner_id,at desc,id desc);
create index utr_staff_page on aurum.utr_cases(at desc,id desc);
create table aurum.utr_checks (
 case_id uuid primary key references aurum.utr_cases(id),
 reviewer uuid not null, op uuid not null,
 result text not null check(result in ('matched','not_found')),
 at timestamptz not null default clock_timestamp(),
 foreign key(reviewer,op) references aurum.operations(actor,op)
);
alter table aurum.utr_pepper enable row level security;
alter table aurum.utr_cases enable row level security;
alter table aurum.utr_checks enable row level security;
revoke all on aurum.utr_pepper,aurum.utr_cases,aurum.utr_checks from public,anon,authenticated,service_role;
create trigger preserve_utr_cases before update or delete or truncate on aurum.utr_cases
 for each statement execute function aurum.reject_history_edit();
create trigger preserve_utr_checks before update or delete or truncate on aurum.utr_checks
 for each statement execute function aurum.reject_history_edit();

create function aurum.utr_inquiry(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); job text; staff boolean; ref text; fp bytea;
 item aurum.utr_cases; cursor_id uuid; cutoff timestamptz; items jsonb;
begin
 if k is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>200
    or act is null or act not in ('read','submit','matched','not_found') then
   raise exception 'Invalid inquiry';end if;
 select role into job from aurum.staff where id=u for share;
 staff:=job is not null;
 if staff then
  if act='submit' or job not in ('super','finance') or auth.jwt()->>'aal' is distinct from 'aal2'
     or exists(select from aurum.players where id=u) then
   raise exception 'Finance MFA required' using errcode='42501';end if;
 else
  if act not in ('read','submit') then raise exception 'Review restricted' using errcode='42501';end if;
  perform 1 from aurum.players where id=u and not suspended and closed_at is null for share;
  if not found then raise exception 'Player access required' using errcode='42501';end if;
 end if;

 if act in ('submit','matched') then
  ref:=p->>'utr';
  if jsonb_typeof(p->'utr') is distinct from 'string' or ref!~'^[0-9]{12}$' or ref='000000000000'
    then raise exception 'Invalid reference';end if;
  -- Fixed-length inputs. Never persist or return the complete reference.
  select sha256(secret || convert_to(ref,'UTF8') || secret) into strict fp from aurum.utr_pepper;
 end if;
 if act='submit' then
  if p-'utr'<>'{}'::jsonb then raise exception 'Unexpected field';end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,923));
  select * into item from aurum.utr_cases where fingerprint=fp and owner_id=u;
  if not found then
   if (select count(*) from aurum.utr_cases where owner_id=u and at>now()-interval '24 hours')>=5 then
    raise exception 'Inquiry limit reached' using errcode='PT429';end if;
   insert into aurum.utr_cases(owner_id,fingerprint,ending) values(u,fp,right(ref,4))
      on conflict(fingerprint) do nothing returning * into item;
   if not found then raise exception 'Reference unavailable' using errcode='PT409';end if;
  end if;
  return jsonb_build_object('id',item.id,'ending',item.ending);
 end if;
 if act in ('matched','not_found') then
  if p-array['id','utr']<>'{}'::jsonb or (act='not_found' and p?'utr') or p->>'id' is null
    then raise exception 'Invalid review';end if;
  if aurum.once_only(u,k,'utr_'||act,jsonb_build_object('id',p->>'id')) then
   select * into strict item from aurum.utr_cases where id=(p->>'id')::uuid for update;
   if act='matched' and item.fingerprint is distinct from fp then
    raise exception 'Reference does not match' using errcode='PT422';end if;
   insert into aurum.utr_checks(case_id,reviewer,op,result) values(item.id,u,k,act)
     on conflict do nothing;
   if not found then raise exception 'Already checked' using errcode='PT409';end if;
  end if;
  return jsonb_build_object('id',p->>'id','result',act);
 end if;
 if p-'before'<>'{}'::jsonb then raise exception 'Invalid inquiry page';end if;
 cursor_id:=(p->>'before')::uuid;
 if staff then perform aurum.once_only(u,k,'utr_read',p);end if;
 if cursor_id is not null then
   select at into strict cutoff from aurum.utr_cases where id=cursor_id and (staff or owner_id=u);
 end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc),'[]'::jsonb) into items from (
   select c.id,c.at,c.ending,case when staff then a.code end as player,
     coalesce(h.result,'pending') as result,h.at as checked
   from aurum.utr_cases c join aurum.players a on a.id=c.owner_id
   left join aurum.utr_checks h on h.case_id=c.id
   where (staff or c.owner_id=u) and (cutoff is null or (c.at,c.id)<(cutoff,cursor_id))
   order by c.at desc,c.id desc limit 26)x;
 return jsonb_build_object('staff',staff,'rows',items);
end $$;
create function public.practice_utr_inquiry(act text,k uuid,p jsonb) returns jsonb language sql security invoker
 set search_path='' as $$select aurum.utr_inquiry(act,k,p)$$;
revoke all on function public.practice_utr_inquiry(text,uuid,jsonb),aurum.utr_inquiry(text,uuid,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.practice_utr_inquiry(text,uuid,jsonb),aurum.utr_inquiry(text,uuid,jsonb) to authenticated;
