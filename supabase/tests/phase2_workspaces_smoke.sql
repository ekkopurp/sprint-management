-- Phase 2 smoke test (plain Postgres 14+). Run via supabase/tests/run_phase2_smoke.sh.
-- Each check raises an exception on failure; success prints "ALL PHASE 2 CHECKS PASSED".
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'outsider@example.com');

-- helper: act as a user
create or replace function pg_temp.act_as(p_id uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_id::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
end $$;

-- 1. Admin creates a workspace with a client-side uuid and NO returning clause
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
insert into public.workspaces (id, name, slug, created_by)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'Team A', 'team-a', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.workspaces (id, name, slug, created_by)
values ('bbbbbbbb-0000-0000-0000-000000000002', 'Team B', 'team-b', 'aaaaaaaa-0000-0000-0000-000000000001');

do $$ begin
  if (select role from public.workspace_members where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001'
        and user_id = 'aaaaaaaa-0000-0000-0000-000000000001') is distinct from 'admin' then
    raise exception 'FAIL: creator is not admin';
  end if;
  if (select count(*) from public.kanban_stages where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001') <> 7 then
    raise exception 'FAIL: expected 7 stages';
  end if;
  if (select string_agg(name, '|' order by position) from public.kanban_stages
        where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001')
     <> 'To Do|In Progress|Staging/QA|PR for Review|Waiting for Deploy|Deployed (PO to Check)|Done' then
    raise exception 'FAIL: stage order/names';
  end if;
  if (select array_agg(name) from public.kanban_stages
        where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and is_done) is distinct from array['Done'] then
    raise exception 'FAIL: only Done should be is_done';
  end if;
  -- duplicate slug rejected
  begin
    insert into public.workspaces (name, slug, created_by) values ('Dup', 'team-a', 'aaaaaaaa-0000-0000-0000-000000000001');
    raise exception 'FAIL: duplicate slug accepted';
  exception when unique_violation then null; end;
end $$;

-- 2. Admin creates invites (two workspaces, one email) -> allowed; duplicate pending same ws rejected
insert into public.invites (workspace_id, email, role, token_hash, invited_by, expires_at) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'editor@example.com', 'edit', encode(sha256(convert_to('tok-edit-a', 'UTF8')), 'hex'),
   'aaaaaaaa-0000-0000-0000-000000000001', now() + interval '14 days'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'editor@example.com', 'view', encode(sha256(convert_to('tok-edit-b', 'UTF8')), 'hex'),
   'aaaaaaaa-0000-0000-0000-000000000001', now() + interval '14 days'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'viewer@example.com', 'view', encode(sha256(convert_to('tok-view-a', 'UTF8')), 'hex'),
   'aaaaaaaa-0000-0000-0000-000000000001', now() + interval '14 days'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'old@example.com', 'view', encode(sha256(convert_to('tok-old', 'UTF8')), 'hex'),
   'aaaaaaaa-0000-0000-0000-000000000001', now() - interval '1 day');
do $$ begin
  begin
    insert into public.invites (workspace_id, email, role, token_hash, expires_at)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'EDITOR@example.com', 'view', 'x', now() + interval '1 day');
    raise exception 'FAIL: duplicate pending invite accepted';
  exception when unique_violation then null; end;
end $$;

-- 3. Outsider cannot read invites / workspaces; cannot accept someone else's invite
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000004', 'outsider@example.com');
set role authenticated;
do $$ begin
  if (select count(*) from public.invites) <> 0 then raise exception 'FAIL: outsider can read invites'; end if;
  if (select count(*) from public.workspaces) <> 0 then raise exception 'FAIL: outsider can read workspaces'; end if;
  begin
    perform public.accept_invite('tok-edit-a');
    raise exception 'FAIL: outsider accepted invite';
  exception when others then
    if sqlerrm <> 'invite_email_mismatch' then raise; end if;
  end;
  begin
    perform public.accept_invite('nope');
    raise exception 'FAIL: bogus token accepted';
  exception when others then
    if sqlerrm <> 'invite_not_found' then raise; end if;
  end;
  if (select count(*) from public.list_my_pending_invites()) <> 0 then raise exception 'FAIL: outsider sees invites'; end if;
end $$;

-- 4. Editor: sees both pending invites, previews, accepts both
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$ declare v_slug text; begin
  if (select count(*) from public.list_my_pending_invites()) <> 2 then raise exception 'FAIL: expected 2 pending invites'; end if;
  if (select workspace_name from public.preview_invite('tok-edit-a')) <> 'Team A' then raise exception 'FAIL: preview'; end if;
  if not (select email_matches from public.preview_invite('tok-edit-a')) then raise exception 'FAIL: email_matches'; end if;
  v_slug := public.accept_invite('tok-edit-a');
  if v_slug <> 'team-a' then raise exception 'FAIL: slug %', v_slug; end if;
  perform public.accept_invite_by_id((select invite_id from public.list_my_pending_invites() limit 1));
  if (select count(*) from public.workspace_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000002') <> 2 then
    raise exception 'FAIL: editor not in 2 workspaces';
  end if;
  if (select role from public.workspace_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000002'
        and workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001') <> 'edit' then
    raise exception 'FAIL: editor role';
  end if;
  begin
    perform public.accept_invite('tok-edit-a');
    raise exception 'FAIL: invite reused';
  exception when others then if sqlerrm <> 'invite_already_used' then raise; end if; end;
  -- non-admin cannot change roles or add members
  update public.workspace_members set role = 'admin' where user_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  if (select role from public.workspace_members where user_id = 'aaaaaaaa-0000-0000-0000-000000000002'
        and workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001') <> 'edit' then
    raise exception 'FAIL: editor escalated role';
  end if;
end $$;

-- 5. Expired invite rejected; revoked rejected
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000004', 'old@example.com');
set role authenticated;
do $$ begin
  if (select status from public.preview_invite('tok-old')) <> 'expired' then raise exception 'FAIL: expected expired status'; end if;
  begin
    perform public.accept_invite('tok-old');
    raise exception 'FAIL: expired invite accepted';
  exception when others then if sqlerrm <> 'invite_expired' then raise; end if; end;
end $$;

-- 6. Viewer accepts, can comment (needs a ticket: made by admin/editor)
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');
set role authenticated;
select public.accept_invite('tok-view-a');
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
insert into public.tickets (workspace_id, title, stage_id)
select 'bbbbbbbb-0000-0000-0000-000000000001', 'T1', id from public.kanban_stages
where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and name = 'To Do';
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');
set role authenticated;
do $$ declare v_t uuid; begin
  select id into v_t from public.tickets limit 1;
  insert into public.comments (workspace_id, ticket_id, author_id, body)
  values ('bbbbbbbb-0000-0000-0000-000000000001', v_t, 'aaaaaaaa-0000-0000-0000-000000000003', 'viewer can comment');
  begin
    insert into public.tickets (workspace_id, title, stage_id)
    select 'bbbbbbbb-0000-0000-0000-000000000001', 'nope', id from public.kanban_stages
    where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' limit 1;
    raise exception 'FAIL: viewer created ticket';
  exception when insufficient_privilege then null; end;
  begin
    update public.workspaces set archived_at = now() where id = 'bbbbbbbb-0000-0000-0000-000000000001';
    if (select archived_at from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000001') is not null then
      raise exception 'FAIL: viewer archived workspace';
    end if;
  end;
end $$;

-- 7. Last-admin protection
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
do $$ begin
  begin
    update public.workspace_members set role = 'edit'
    where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
    raise exception 'FAIL: demoted last admin';
  exception when others then if sqlerrm not like '%at least one admin%' then raise; end if; end;
  begin
    delete from public.workspace_members
    where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
    raise exception 'FAIL: removed last admin';
  exception when others then if sqlerrm not like '%at least one admin%' then raise; end if; end;
  -- promote editor, then original admin may step down
  update public.workspace_members set role = 'admin'
  where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and user_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  update public.workspace_members set role = 'edit'
  where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  if (select role from public.workspace_members where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001'
        and user_id = 'aaaaaaaa-0000-0000-0000-000000000001') <> 'edit' then
    raise exception 'FAIL: admin step-down with another admin present';
  end if;
end $$;

-- 8. Archive (admin) + workspace delete cascades despite last-admin trigger
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$ begin
  update public.workspaces set archived_at = now() where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  if (select archived_at from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000001') is null then
    raise exception 'FAIL: admin could not archive';
  end if;
  delete from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  if exists (select 1 from public.workspace_members where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001') then
    raise exception 'FAIL: cascade delete left members';
  end if;
end $$;

-- 9. anon cannot call the invite functions
reset role;
set role anon;
do $$ begin
  begin
    perform public.accept_invite('x');
    raise exception 'FAIL: anon can call accept_invite';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo ALL PHASE 2 CHECKS PASSED
