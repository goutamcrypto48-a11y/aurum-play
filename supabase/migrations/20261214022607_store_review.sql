-- Read-only staff view of confirmed entries. No collection or gateway connection.
-- Corrections are new rows. Block accidental rewrites even from trusted functions.
create function aurum.reject_history_edit() returns trigger language plpgsql
 set search_path='' as $$
begin
 raise exception 'History is append-only' using errcode='42501';
end $$;
revoke all on function aurum.reject_history_edit() from public,anon,authenticated,service_role;
create trigger immutable_store_entries before update or delete or truncate on aurum.store_entries
 for each statement execute function aurum.reject_history_edit();
create trigger immutable_point_entries before update or delete or truncate on aurum.ledger
 for each statement execute function aurum.reject_history_edit();
create trigger immutable_operations before update or delete or truncate on aurum.operations
 for each statement execute function aurum.reject_history_edit();
create index store_entries_review on aurum.store_entries(at desc,id desc);
create index store_sessions_by_player on aurum.store_skill_sessions(owner_id,created_at desc,id);
create function aurum.review_store(act text,k uuid,p jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 u uuid:=aurum.identity(); job text; cut aurum.store_entries; cursor_id uuid;
begin
 select role into job from aurum.staff where id=u for share;
 if job is null or job not in ('super','finance') or auth.jwt()->>'aal' is distinct from 'aal2'
 or exists(select from aurum.players where id=u) then
   raise exception 'Finance MFA required' using errcode='42501';
 end if;
 if act is distinct from 'read' or k is null or jsonb_typeof(p) is distinct from 'object'
 or octet_length(p::text)>150 or p-'before'<>'{}'::jsonb then raise exception 'Invalid report request';end if;
 cursor_id:=(p->>'before')::uuid;
 if cursor_id is not null then
   select * into strict cut from aurum.store_entries where id=cursor_id;
 end if;
 perform aurum.once_only(u,k,'review_store',p);
 return jsonb_build_object('enabled',aurum.store_ready(),'rows',(
   select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc,x.id desc),'[]'::jsonb)
   from (select e.id,e.at,e.kind,e.coins,e.settlement_id,e.original_purchase_id,e.approved_at,a.code
      from aurum.store_entries e join aurum.players a on a.id=e.owner_id
      where cursor_id is null or (e.at,e.id)<(cut.at,cut.id)
      order by e.at desc,e.id desc limit 26)x));
end $$;
create function public.staff_store_report(act text,k uuid,p jsonb) returns jsonb
 language sql security invoker set search_path='' as $$select aurum.review_store(act,k,p)$$;
revoke all on function aurum.review_store(text,uuid,jsonb),public.staff_store_report(text,uuid,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function aurum.review_store(text,uuid,jsonb),public.staff_store_report(text,uuid,jsonb) to authenticated;
