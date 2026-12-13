-- Run in the isolated practice staging database with the database owner.
-- This test intentionally rolls back every synthetic auth/profile fixture.
do $test$
declare
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  s1 uuid := gen_random_uuid();
  s2 uuid := gen_random_uuid();
  n integer;
begin
  begin
    insert into auth.users (id,email) values
      (u1, 'rls-'||u1::text||'@example.invalid'),
      (u2, 'rls-'||u2::text||'@example.invalid');
    update auth.users set is_anonymous=false,email_confirmed_at=now() where id in (u1,u2);
    insert into auth.sessions(id,user_id) values(s1,u1),(s2,u2);
    perform set_config('request.jwt.claim.sub',u1::text,true);
    perform set_config('request.jwt.claims',json_build_object('sub',u1,'session_id',s1,'role','authenticated','is_anonymous',false)::text,true);
    execute 'set local role authenticated';
    insert into public.practice_profiles(user_id,display_name) values(u1,'RLS Test One');
    select count(*) into n from public.practice_profiles where user_id=u1;
    if n <> 1 then raise exception 'Own profile not visible'; end if;
    update public.practice_profiles set display_name='RLS Test Updated' where user_id=u1;
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'Own profile update failed'; end if;
    begin
      insert into public.practice_profiles(user_id,display_name) values(u2,'Unauthorized');
      raise exception 'Cross-user insert unexpectedly allowed';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claim.sub',u2::text,true);
    perform set_config('request.jwt.claims',json_build_object('sub',u2,'session_id',s2,'role','authenticated','is_anonymous',false)::text,true);
    insert into public.practice_profiles(user_id,display_name) values(u2,'RLS Test Two');
    select count(*) into n from public.practice_profiles;
    if n <> 1 then raise exception 'Cross-user read isolation failed'; end if;
    update public.practice_profiles set display_name='Unauthorized' where user_id=u1;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'Cross-user update unexpectedly allowed'; end if;
    begin
      update public.practice_profiles set user_id=u1 where user_id=u2;
      raise exception 'User ID update unexpectedly allowed';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claims',json_build_object('sub',u2,'session_id',s2,'role','authenticated','is_anonymous',true)::text,true);
    select count(*) into n from public.practice_profiles;
    if n <> 0 then raise exception 'Anonymous authenticated access unexpectedly allowed'; end if;
    execute 'reset role';
    raise sqlstate 'AP001' using message='Intentional fixture rollback after all assertions passed';
  exception when sqlstate 'AP001' then
    raise notice 'PASS: own read/write; cross-user insert/read/update denied; owner rewrite denied; anonymous authenticated read denied; fixtures rolled back';
  end;
end $test$;
select count(*) as persisted_profiles from public.practice_profiles;
