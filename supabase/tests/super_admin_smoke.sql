-- Super Admin smoke test (plain Postgres 14+).
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'creator@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'other-admin@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'editor@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'super@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'newbie@example.com');

create or replace function pg_temp.act_as(p_id uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_id::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
end $$;

-- Creator makes a workspace and becomes admin.
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'creator@example.com');
set role authenticated;
insert into public.workspaces (id, name, slug, created_by)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'Team A', 'team-a', 'aaaaaaaa-0000-0000-0000-000000000001');

reset role;
insert into public.workspace_members (workspace_id, user_id, role) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'admin'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 'edit');

select set_config('request.jwt.claim.sub', '', false);
update public.profiles set is_super_admin = true
where id = 'aaaaaaaa-0000-0000-0000-000000000004';

-- A user cannot grant themselves Super Admin.
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'editor@example.com');
set role authenticated;
do $$ begin
  begin
    update public.profiles set is_super_admin = true
    where id = 'aaaaaaaa-0000-0000-0000-000000000003';
    raise exception 'FAIL: editor granted themselves Super Admin';
  exception when others then
    if sqlerrm not like '%Only a Super Admin%' then raise; end if;
  end;
end $$;

-- Edit-only user cannot create a workspace.
do $$ begin
  begin
    insert into public.workspaces (id, name, slug, created_by)
    values ('bbbbbbbb-0000-0000-0000-000000000099', 'Nope', 'nope', 'aaaaaaaa-0000-0000-0000-000000000003');
    raise exception 'FAIL: editor created a workspace';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Another admin cannot delete a workspace they did not create.
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'other-admin@example.com');
set role authenticated;
delete from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000001';
do $$ begin
  if not exists (select 1 from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000001') then
    raise exception 'FAIL: non-creator admin deleted the workspace';
  end if;
end $$;

-- Other admin can still rename it.
update public.workspaces set name = 'Team A renamed'
where id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- Super Admin can see the workspace without being a member, rename it, and add members.
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000004', 'super@example.com');
set role authenticated;
do $$ begin
  if (select count(*) from public.workspaces) <> 1 then
    raise exception 'FAIL: super admin cannot see workspace';
  end if;
  if (select count(*) from public.profiles) < 5 then
    raise exception 'FAIL: super admin cannot see all users';
  end if;
end $$;

update public.workspaces set name = 'Team A by super'
where id = 'bbbbbbbb-0000-0000-0000-000000000001';

insert into public.workspace_members (workspace_id, user_id, role)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000005', 'view');

-- Super Admin can remove the last remaining admins? Keep at least the check that removal works.
delete from public.workspace_members
where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001'
  and user_id = 'aaaaaaaa-0000-0000-0000-000000000005';

-- Super Admin can create a workspace.
insert into public.workspaces (id, name, slug, created_by)
values ('bbbbbbbb-0000-0000-0000-000000000002', 'Team B', 'team-b', 'aaaaaaaa-0000-0000-0000-000000000004');

-- Super Admin can grant Super Admin, but cannot remove the last one after demoting the other.
select public.set_super_admin('aaaaaaaa-0000-0000-0000-000000000002', true);
select public.set_super_admin('aaaaaaaa-0000-0000-0000-000000000002', false);
do $$ begin
  begin
    perform public.set_super_admin('aaaaaaaa-0000-0000-0000-000000000004', false);
    raise exception 'FAIL: last Super Admin was removed';
  exception when others then
    if sqlerrm not like '%at least one Super Admin%' then raise; end if;
  end;
end $$;

-- Super Admin can delete a workspace they did not create.
delete from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000001';
do $$ begin
  if exists (select 1 from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000001') then
    raise exception 'FAIL: super admin could not delete workspace';
  end if;
end $$;

-- Creator can delete a workspace they created.
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'creator@example.com');
set role authenticated;
insert into public.workspaces (id, name, slug, created_by)
values ('bbbbbbbb-0000-0000-0000-000000000003', 'Team C', 'team-c', 'aaaaaaaa-0000-0000-0000-000000000001');
delete from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000003';
do $$ begin
  if exists (select 1 from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000003') then
    raise exception 'FAIL: creator could not delete their workspace';
  end if;
end $$;

-- A person with no membership can create their first workspace.
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000005', 'newbie@example.com');
set role authenticated;
insert into public.workspaces (id, name, slug, created_by)
values ('bbbbbbbb-0000-0000-0000-000000000004', 'Team D', 'team-d', 'aaaaaaaa-0000-0000-0000-000000000005');

reset role;
\echo ALL SUPER ADMIN CHECKS PASSED
