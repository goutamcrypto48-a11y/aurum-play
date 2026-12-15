-- Manage only provisioned non-administrator staff. No account creation or MFA changes.
alter table aurum.staff add column revision integer not null default 0 check(revision>=0);
create function aurum.staff_access(act text,k uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=aurum.identity(); target uuid; role_before text; requested text; version_no int;
begin
 perform 1 from aurum.staff where id=u and role='super' for share;
 if not found or auth.jwt()->>'aal' is distinct from 'aal2' or exists(select from aurum.players where id=u) then
  raise exception 'Administrator MFA required' using errcode='42501';
 end if;
 if k is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>1300 then raise exception 'Invalid staff request';end if;
 if act='read' and p='{}'::jsonb then
  perform aurum.once_only(u,k,'staff_directory',p);
 elsif act='assign' and p-array['target','previous','revision','role','reason']='{}'::jsonb then
  target:=(p->>'target')::uuid;role_before:=p->>'previous';requested:=p->>'role';version_no:=(p->>'revision')::int;
  if target is null or target=u or version_no is null or version_no<0 or
     jsonb_typeof(p->'reason') is distinct from 'string' or char_length(btrim(p->>'reason')) not between 3 and 240 or
     (p->>'reason') ~ '[[:cntrl:]]' or requested is null or role_before is null or
     requested not in ('support','moderator','finance') or role_before not in ('support','moderator','finance') or role_before=requested then
    raise exception 'Invalid staff change';
  end if;
  if aurum.once_only(u,k,'staff_role_change',p) then
   update aurum.staff s set role=requested,revision=s.revision+1
   where s.id=target and s.role=role_before and s.revision=version_no and
    not exists(select from aurum.players where id=target) and
    exists(select from auth.users a where a.id=target and a.email_confirmed_at is not null and not a.is_anonymous and (a.banned_until is null or a.banned_until<=now()));
   if not found then raise exception 'Staff member changed or unavailable' using errcode='PT409';end if;
  end if;
 else raise exception 'Invalid staff action';end if;
 return jsonb_build_object('members',coalesce((
    select jsonb_agg(jsonb_build_object('id',s.id,'role',s.role,'revision',s.revision,
      'email',a.email,'mfa',exists(select from auth.mfa_factors f where f.user_id=s.id and f.status='verified'),
      'active',a.email_confirmed_at is not null and not a.is_anonymous and (a.banned_until is null or a.banned_until<=now()) and not exists(select from aurum.players where id=s.id))
      order by s.role,s.id)
    from aurum.staff s join auth.users a on a.id=s.id),'[]'::jsonb));
end $$;
create function public.staff_access(act text,k uuid,p jsonb) returns jsonb
language sql security invoker set search_path='' as $$select aurum.staff_access(act,k,p)$$;
revoke all on function public.staff_access(text,uuid,jsonb),aurum.staff_access(text,uuid,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.staff_access(text,uuid,jsonb),aurum.staff_access(text,uuid,jsonb) to authenticated;
