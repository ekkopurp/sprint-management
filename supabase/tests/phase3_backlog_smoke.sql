-- Phase 3 smoke test (plain Postgres 14+). Run via supabase/tests/run_phase3_smoke.sh.
-- Each check raises an exception on failure; success prints "ALL PHASE 3 CHECKS PASSED".
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'outsider@example.com');

create or replace function pg_temp.act_as(p_id uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_id::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
end $$;

-- Setup (as superuser): two workspaces, memberships.
insert into public.workspaces (id, name, slug, created_by) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Team A', 'team-a', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Team B', 'team-b', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'edit'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 'view');
insert into public.sprints (id, workspace_id, name, status) values
  ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'A active 1', 'active'),
  ('cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001', 'A active 2', 'active'),
  ('cccccccc-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000001', 'A done', 'completed'),
  ('cccccccc-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000002', 'B sprint', 'active');
insert into public.epics (id, workspace_id, title) values
  ('dddddddd-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'A epic'),
  ('dddddddd-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'B epic');

create or replace function pg_temp.stage(p_ws uuid) returns uuid language sql as $$
  select id from public.kanban_stages where workspace_id = p_ws and position = 1 $$;

-- 1. Editor creates tickets: numbers, points, reporter forced to the creator,
--    two concurrent active sprints both accept tickets.
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
insert into public.tickets (id, workspace_id, title, stage_id, size, ticket_type, priority, sprint_id, reporter_id)
values ('eeeeeeee-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'First', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000001'),
        'm', 'bug', 'high', 'cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003');
insert into public.tickets (id, workspace_id, title, stage_id, sprint_id, epic_id, assignee_id)
values ('eeeeeeee-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001', 'Second', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000001'),
        'cccccccc-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003');
do $$ declare t public.tickets; begin
  select * into t from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000001';
  if t.number <> 1 then raise exception 'FAIL: first ticket number %', t.number; end if;
  if t.points <> 21 then raise exception 'FAIL: M should be 21 points, got %', t.points; end if;
  if t.reporter_id <> 'aaaaaaaa-0000-0000-0000-000000000002' then raise exception 'FAIL: reporter not forced to creator'; end if;
  if (select number from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000002') <> 2 then
    raise exception 'FAIL: second ticket number';
  end if;
  update public.tickets set size = 'xl' where id = t.id;
  if (select points from public.tickets where id = t.id) <> 55 then raise exception 'FAIL: XL should be 55'; end if;
  update public.tickets set size = null where id = t.id;
  if (select points from public.tickets where id = t.id) is not null then raise exception 'FAIL: cleared size keeps points'; end if;
  -- number and reporter are fixed after creation
  begin
    update public.tickets set number = 99 where id = t.id;
    raise exception 'FAIL: number changed';
  exception when others then if sqlerrm not like '%number cannot be changed%' then raise; end if; end;
  update public.tickets set reporter_id = 'aaaaaaaa-0000-0000-0000-000000000003' where id = t.id;
  if (select reporter_id from public.tickets where id = t.id) <> 'aaaaaaaa-0000-0000-0000-000000000002' then
    raise exception 'FAIL: reporter changed';
  end if;
end $$;

-- 2. Cross-workspace / invalid references are rejected
do $$ begin
  begin
    insert into public.tickets (workspace_id, title, stage_id)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'x', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000002'));
    raise exception 'FAIL: stage from other workspace accepted';
  exception when others then if sqlerrm not like '%stage does not belong%' then raise; end if; end;
  begin
    update public.tickets set sprint_id = 'cccccccc-0000-0000-0000-000000000004' where id = 'eeeeeeee-0000-0000-0000-000000000001';
    raise exception 'FAIL: sprint from other workspace accepted';
  exception when others then if sqlerrm not like '%sprint does not belong%' then raise; end if; end;
  begin
    update public.tickets set sprint_id = 'cccccccc-0000-0000-0000-000000000003' where id = 'eeeeeeee-0000-0000-0000-000000000001';
    raise exception 'FAIL: completed sprint accepted';
  exception when others then if sqlerrm not like '%planned or active%' then raise; end if; end;
  begin
    update public.tickets set epic_id = 'dddddddd-0000-0000-0000-000000000002' where id = 'eeeeeeee-0000-0000-0000-000000000001';
    raise exception 'FAIL: epic from other workspace accepted';
  exception when others then if sqlerrm not like '%epic does not belong%' then raise; end if; end;
  begin
    update public.tickets set assignee_id = 'aaaaaaaa-0000-0000-0000-000000000004' where id = 'eeeeeeee-0000-0000-0000-000000000001';
    raise exception 'FAIL: non-member assignee accepted';
  exception when others then if sqlerrm not like '%assignee must be a member%' then raise; end if; end;
  -- moving between the two active sprints and back to the backlog works
  update public.tickets set sprint_id = 'cccccccc-0000-0000-0000-000000000002' where id = 'eeeeeeee-0000-0000-0000-000000000001';
  update public.tickets set sprint_id = null where id = 'eeeeeeee-0000-0000-0000-000000000001';
  if (select sprint_id from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000001') is not null then
    raise exception 'FAIL: ticket not back in backlog';
  end if;
  -- title limits
  begin
    insert into public.tickets (workspace_id, title, stage_id)
    values ('bbbbbbbb-0000-0000-0000-000000000001', '   ', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000001'));
    raise exception 'FAIL: blank title accepted';
  exception when check_violation then null; end;
end $$;

-- 3. Tags: same-workspace only; edit can add/remove; view cannot
insert into public.tags (id, workspace_id, name) values
  ('ffffffff-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'frontend');
reset role;
insert into public.tags (id, workspace_id, name) values
  ('ffffffff-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'other-ws');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$ begin
  insert into public.ticket_tags (ticket_id, tag_id)
  values ('eeeeeeee-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-000000000001');
  begin
    insert into public.ticket_tags (ticket_id, tag_id)
    values ('eeeeeeee-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-000000000002');
    raise exception 'FAIL: tag from other workspace accepted';
  exception when others then if sqlerrm not like '%tag does not belong%' then raise; end if; end;
  begin
    insert into public.tags (workspace_id, name) values ('bbbbbbbb-0000-0000-0000-000000000001', 'FrontEnd');
    raise exception 'FAIL: case-insensitive duplicate tag accepted';
  exception when unique_violation then null; end;
end $$;

-- 4. Viewer: can read, cannot create/update tickets or tags; CAN comment with mentions
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');
set role authenticated;
do $$ declare v_c uuid; begin
  if (select count(*) from public.tickets) <> 2 then raise exception 'FAIL: viewer cannot read tickets'; end if;
  begin
    insert into public.tickets (workspace_id, title, stage_id)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'nope', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000001'));
    raise exception 'FAIL: viewer created ticket';
  exception when insufficient_privilege then null; end;
  update public.tickets set title = 'hacked' where id = 'eeeeeeee-0000-0000-0000-000000000001';
  if (select title from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000001') = 'hacked' then
    raise exception 'FAIL: viewer edited ticket';
  end if;
  begin
    insert into public.ticket_tags (ticket_id, tag_id)
    values ('eeeeeeee-0000-0000-0000-000000000002', 'ffffffff-0000-0000-0000-000000000001');
    raise exception 'FAIL: viewer tagged ticket';
  exception when insufficient_privilege then null; end;

  -- comment with a mention of the editor and a (filtered) self mention
  v_c := public.post_comment(
    'bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'hi @editor',
    array['aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000003']::uuid[]);
  if (select count(*) from public.comment_mentions where comment_id = v_c) <> 1 then
    raise exception 'FAIL: expected exactly 1 mention row (deduped, no self)';
  end if;
  if (select author_id from public.comments where id = v_c) <> 'aaaaaaaa-0000-0000-0000-000000000003' then
    raise exception 'FAIL: author not the caller';
  end if;

  -- mentioning a non-member rolls back the whole comment
  begin
    perform public.post_comment(
      'bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'sneaky',
      array['aaaaaaaa-0000-0000-0000-000000000004']::uuid[]);
    raise exception 'FAIL: non-member mention accepted';
  exception when others then if sqlerrm not like '%Only members%' then raise; end if; end;
  if exists (select 1 from public.comments where body = 'sneaky') then
    raise exception 'FAIL: comment saved despite failed mention';
  end if;

  -- cannot post as someone else, blank, or against a ticket of another workspace
  begin
    insert into public.comments (workspace_id, ticket_id, author_id, body)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'spoof');
    raise exception 'FAIL: spoofed author accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.post_comment('bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', '   ');
    raise exception 'FAIL: blank comment accepted';
  exception when check_violation then null; end;
  begin
    perform public.post_comment('bbbbbbbb-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', 'wrong ws');
    raise exception 'FAIL: comment with mismatched workspace accepted';
  exception when others then if sqlerrm not like '%does not belong%' then raise; end if; end;
end $$;

-- 5. Outsider sees nothing and cannot comment
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000004', 'outsider@example.com');
set role authenticated;
do $$ begin
  if (select count(*) from public.tickets) <> 0 then raise exception 'FAIL: outsider reads tickets'; end if;
  if (select count(*) from public.comments) <> 0 then raise exception 'FAIL: outsider reads comments'; end if;
  begin
    perform public.post_comment('bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'hello');
    raise exception 'FAIL: outsider commented';
  exception when insufficient_privilege then null; end;
end $$;

-- 6. Comment editing rules: admin may only soft-delete; author may edit; fields are fixed
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
do $$ declare v_c uuid; begin
  select id into v_c from public.comments where body = 'hi @editor';
  begin
    update public.comments set body = 'rewritten by admin' where id = v_c;
    raise exception 'FAIL: admin rewrote comment';
  exception when others then if sqlerrm not like '%Only the author%' then raise; end if; end;
  update public.comments set deleted_at = now() where id = v_c;
  if (select deleted_at from public.comments where id = v_c) is null then
    raise exception 'FAIL: admin could not soft-delete';
  end if;
  update public.comments set deleted_at = null where id = v_c;
end $$;
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');
set role authenticated;
do $$ declare v_c uuid; begin
  select id into v_c from public.comments where body = 'hi @editor';
  update public.comments set body = 'hi @editor (edited)' where id = v_c;
  if (select body from public.comments where id = v_c) <> 'hi @editor (edited)' then
    raise exception 'FAIL: author could not edit own comment';
  end if;
  begin
    update public.comments set ticket_id = 'eeeeeeee-0000-0000-0000-000000000002' where id = v_c;
    raise exception 'FAIL: comment moved to another ticket';
  exception when others then if sqlerrm not like '%cannot be changed%' then raise; end if; end;
end $$;

-- 7. Edit soft-archives a ticket (stays readable); hard delete is admin-only
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$ begin
  update public.tickets set archived_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000002';
  if (select archived_at from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000002') is null then
    raise exception 'FAIL: edit could not archive ticket';
  end if;
  update public.tickets set archived_at = null where id = 'eeeeeeee-0000-0000-0000-000000000002';
  delete from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000002';
  if not exists (select 1 from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000002') then
    raise exception 'FAIL: editor hard-deleted a ticket';
  end if;
end $$;

-- 8. Archived workspace: tickets, tags on tickets and comments become read-only
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
update public.workspaces set archived_at = now() where id = 'bbbbbbbb-0000-0000-0000-000000000001';
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$ begin
  begin
    insert into public.tickets (workspace_id, title, stage_id)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'late', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000001'));
    raise exception 'FAIL: ticket created in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
  begin
    update public.tickets set title = 'late edit' where id = 'eeeeeeee-0000-0000-0000-000000000001';
    raise exception 'FAIL: ticket edited in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
  begin
    perform public.post_comment('bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'late comment');
    raise exception 'FAIL: comment posted in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
end $$;

-- 9. anon cannot post comments
reset role;
set role anon;
do $$ begin
  begin
    perform public.post_comment('bbbbbbbb-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'x');
    raise exception 'FAIL: anon can call post_comment';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo ALL PHASE 3 CHECKS PASSED
