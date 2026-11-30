-- Phase 4 smoke test (plain Postgres 14+). Run via supabase/tests/run_phase4_smoke.sh.
-- Each check raises an exception on failure; success prints "ALL PHASE 4 CHECKS PASSED".
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');

create or replace function pg_temp.act_as(p_id uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_id::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
end $$;

create or replace function pg_temp.stage(p_ws uuid, p_pos int) returns uuid language sql as $$
  select id from public.kanban_stages where workspace_id = p_ws and position = p_pos $$;

-- Setup (as superuser): one workspace, memberships, sprints, tickets in To Do.
insert into public.workspaces (id, name, slug, created_by) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Team A', 'team-a', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Team B', 'team-b', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'edit'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 'view');
insert into public.sprints (id, workspace_id, name, status) values
  ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'Active 1', 'active'),
  ('cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001', 'Active 2', 'active'),
  ('cccccccc-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000001', 'Planned', 'planned'),
  ('cccccccc-0000-0000-0000-000000000004', 'bbbbbbbb-0000-0000-0000-000000000002', 'B sprint', 'active');
-- Tickets 1..4 in Active 1 (all position 0, like cards created in the backlog), 5 in Planned, 6 in no sprint.
insert into public.tickets (id, workspace_id, title, stage_id, sprint_id, reporter_id)
select ('eeeeeeee-0000-0000-0000-00000000000' || n)::uuid,
       'bbbbbbbb-0000-0000-0000-000000000001', 'T' || n,
       pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000001', 1),
       case when n <= 4 then 'cccccccc-0000-0000-0000-000000000001'::uuid
            when n = 5 then 'cccccccc-0000-0000-0000-000000000003'::uuid end,
       'aaaaaaaa-0000-0000-0000-000000000001'
from generate_series(1, 6) n;

-- 1. Stage moves: editor moves across stages and reorders (positions come out distinct and ordered).
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$
declare
  ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
  ids text;
begin
  -- T1 -> In Progress (empty column): appended.
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000001', pg_temp.stage(ws, 2));
  if (select stage_id from public.tickets where number = 1 and workspace_id = ws) <> pg_temp.stage(ws, 2) then
    raise exception 'FAIL: T1 did not change stage';
  end if;
  -- T2, T3 -> In Progress, each appended after the previous one.
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000002', pg_temp.stage(ws, 2));
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000003', pg_temp.stage(ws, 2));
  select string_agg(title, ',' order by position, number) into ids
  from public.tickets where stage_id = pg_temp.stage(ws, 2) and sprint_id = 'cccccccc-0000-0000-0000-000000000001';
  if ids <> 'T1,T2,T3' then raise exception 'FAIL: append order, got %', ids; end if;
  -- T3 dropped in front of T1 (top), then T1 in front of T3 would be a no-op order change; check top + middle.
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000003', pg_temp.stage(ws, 2), 'eeeeeeee-0000-0000-0000-000000000001');
  select string_agg(title, ',' order by position, number) into ids
  from public.tickets where stage_id = pg_temp.stage(ws, 2) and sprint_id = 'cccccccc-0000-0000-0000-000000000001';
  if ids <> 'T3,T1,T2' then raise exception 'FAIL: move to top, got %', ids; end if;
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000002', pg_temp.stage(ws, 2), 'eeeeeeee-0000-0000-0000-000000000001');
  select string_agg(title, ',' order by position, number) into ids
  from public.tickets where stage_id = pg_temp.stage(ws, 2) and sprint_id = 'cccccccc-0000-0000-0000-000000000001';
  if ids <> 'T3,T2,T1' then raise exception 'FAIL: move to middle, got %', ids; end if;
  -- Tied positions (all backlog-created cards at 0) are untied before a drop in the middle:
  -- To Do holds only T4 now; add T5 + T6 style ties by moving back and forth.
  update public.tickets set position = 0 where sprint_id = 'cccccccc-0000-0000-0000-000000000001';
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000004', pg_temp.stage(ws, 2), 'eeeeeeee-0000-0000-0000-000000000002');
  select string_agg(title, ',' order by position, number) into ids
  from public.tickets where stage_id = pg_temp.stage(ws, 2) and sprint_id = 'cccccccc-0000-0000-0000-000000000001';
  if ids <> 'T1,T4,T2,T3' then raise exception 'FAIL: tied positions drop, got %', ids; end if;
  -- A stale "before" ticket (not in that column) falls back to the bottom instead of failing.
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000004', pg_temp.stage(ws, 3), 'eeeeeeee-0000-0000-0000-000000000001');
  if (select stage_id from public.tickets where number = 4 and workspace_id = ws) <> pg_temp.stage(ws, 3) then
    raise exception 'FAIL: stale before-ticket broke the move';
  end if;
  -- Only one ticket may be dropped on itself without error (no-op).
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000004', pg_temp.stage(ws, 3), 'eeeeeeee-0000-0000-0000-000000000004');
end $$;

-- 2. Rules that block a move
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000006', pg_temp.stage(ws, 2));
    raise exception 'FAIL: backlog ticket moved to a stage';
  exception when others then if sqlerrm not like '%in a sprint%' then raise; end if; end;
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000005', pg_temp.stage(ws, 2));
    raise exception 'FAIL: ticket in a planned sprint changed stage';
  exception when others then if sqlerrm not like '%sprint is active%' then raise; end if; end;
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000001', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000002', 1));
    raise exception 'FAIL: stage from another workspace accepted';
  exception when others then if sqlerrm not like '%stage does not belong%' then raise; end if; end;
  -- Direct updates are guarded too (not only the function).
  begin
    update public.tickets set stage_id = pg_temp.stage(ws, 4) where id = 'eeeeeeee-0000-0000-0000-000000000005';
    raise exception 'FAIL: direct stage update in a planned sprint';
  exception when others then if sqlerrm not like '%sprint is active%' then raise; end if; end;
  -- Archived tickets are frozen on the board.
  update public.tickets set archived_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000003';
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000003', pg_temp.stage(ws, 4));
    raise exception 'FAIL: archived ticket moved';
  exception when others then if sqlerrm not like '%Archived tickets%' then raise; end if; end;
  update public.tickets set archived_at = null where id = 'eeeeeeee-0000-0000-0000-000000000003';
end $$;

-- 3. Viewer cannot move tickets, start/complete sprints or edit stages; can still read
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');
set role authenticated;
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000001', pg_temp.stage(ws, 4));
    raise exception 'FAIL: viewer moved a ticket';
  exception when others then if sqlerrm not like '%view-only%' then raise; end if; end;
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001', 'backlog');
    raise exception 'FAIL: viewer completed a sprint';
  exception when others then if sqlerrm not like '%view-only%' then raise; end if; end;
  update public.sprints set status = 'active' where id = 'cccccccc-0000-0000-0000-000000000003';
  if (select status from public.sprints where id = 'cccccccc-0000-0000-0000-000000000003') <> 'planned' then
    raise exception 'FAIL: viewer started a sprint';
  end if;
  update public.kanban_stages set name = 'Hacked' where workspace_id = ws and position = 1;
  if exists (select 1 from public.kanban_stages where name = 'Hacked') then
    raise exception 'FAIL: viewer renamed a stage';
  end if;
  begin
    perform public.reorder_kanban_stages(ws, (select array_agg(id order by position desc) from public.kanban_stages where workspace_id = ws));
    raise exception 'FAIL: viewer reordered stages';
  exception when others then if sqlerrm not like '%admins%' then raise; end if; end;
  if (select count(*) from public.tickets where workspace_id = ws) <> 6 then
    raise exception 'FAIL: viewer cannot read the board';
  end if;
end $$;

-- 4. Sprint lifecycle rules (editor)
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$
begin
  begin
    insert into public.sprints (workspace_id, name, status) values ('bbbbbbbb-0000-0000-0000-000000000001', 'x', 'completed');
    raise exception 'FAIL: sprint created as completed';
  exception when others then if sqlerrm not like '%cannot start out completed%' then raise; end if; end;
  begin
    update public.sprints set status = 'completed' where id = 'cccccccc-0000-0000-0000-000000000003';
    raise exception 'FAIL: planned sprint jumped to completed';
  exception when others then if sqlerrm not like '%planned to active to completed%' then raise; end if; end;
  begin
    update public.sprints set status = 'planned' where id = 'cccccccc-0000-0000-0000-000000000001';
    raise exception 'FAIL: active sprint went back to planned';
  exception when others then if sqlerrm not like '%planned to active to completed%' then raise; end if; end;
  begin
    insert into public.sprints (workspace_id, name, starts_on, ends_on)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'bad dates', '2026-12-10', '2026-12-01');
    raise exception 'FAIL: end before start accepted';
  exception when check_violation then null; end;
  begin
    insert into public.sprints (workspace_id, name) values ('bbbbbbbb-0000-0000-0000-000000000001', repeat('x', 81));
    raise exception 'FAIL: 81 character sprint name accepted';
  exception when check_violation then null; end;
  -- planned -> active works, and several sprints stay active at once
  update public.sprints set status = 'active' where id = 'cccccccc-0000-0000-0000-000000000003';
  if (select count(*) from public.sprints
      where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and status = 'active') <> 3 then
    raise exception 'FAIL: concurrent active sprints';
  end if;
end $$;

-- 5. complete_sprint: never moves tickets on its own
-- Active 1 now holds T1,T2,T3 (In Progress) and T4 (Staging/QA). Put T2 in Done: 3 unfinished.
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; n int;
begin
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000002', pg_temp.stage(ws, 7));
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001');
    raise exception 'FAIL: sprint completed without a choice';
  exception when others then if sqlerrm not like '%Choose what to do with the 3 unfinished%' then raise; end if; end;
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001', 'bogus');
    raise exception 'FAIL: bogus choice accepted';
  exception when others then if sqlerrm not like '%Choose what to do%' then raise; end if; end;
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001', 'sprint');
    raise exception 'FAIL: sprint choice without target accepted';
  exception when others then if sqlerrm not like '%Choose another sprint%' then raise; end if; end;
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001', 'sprint', 'cccccccc-0000-0000-0000-000000000001');
    raise exception 'FAIL: same sprint accepted as target';
  exception when others then if sqlerrm not like '%Choose another sprint%' then raise; end if; end;
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001', 'sprint', 'cccccccc-0000-0000-0000-000000000004');
    raise exception 'FAIL: other workspace sprint accepted as target';
  exception when others then if sqlerrm not like '%does not belong%' then raise; end if; end;
  -- every failed attempt left everything exactly as it was
  if (select status from public.sprints where id = 'cccccccc-0000-0000-0000-000000000001') <> 'active' then
    raise exception 'FAIL: failed completion changed the sprint';
  end if;
  if (select count(*) from public.tickets where sprint_id = 'cccccccc-0000-0000-0000-000000000001') <> 4 then
    raise exception 'FAIL: failed completion moved tickets';
  end if;

  -- leave: sprint completes, all tickets stay put
  n := public.complete_sprint('cccccccc-0000-0000-0000-000000000001', 'leave');
  if n <> 0 then raise exception 'FAIL: leave moved % tickets', n; end if;
  if (select status from public.sprints where id = 'cccccccc-0000-0000-0000-000000000001') <> 'completed' then
    raise exception 'FAIL: sprint not completed';
  end if;
  if (select count(*) from public.tickets where sprint_id = 'cccccccc-0000-0000-0000-000000000001') <> 4 then
    raise exception 'FAIL: leave moved tickets';
  end if;
  -- a completed sprint is frozen: no renames, no stage moves, no new tickets
  begin
    update public.sprints set name = 'renamed' where id = 'cccccccc-0000-0000-0000-000000000001';
    raise exception 'FAIL: completed sprint renamed';
  exception when others then if sqlerrm not like '%read-only%' then raise; end if; end;
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000001', pg_temp.stage(ws, 4));
    raise exception 'FAIL: ticket moved inside a completed sprint';
  exception when others then if sqlerrm not like '%sprint is active%' then raise; end if; end;
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001', 'backlog');
    raise exception 'FAIL: completed twice';
  exception when others then if sqlerrm not like '%Only an active sprint%' then raise; end if; end;
end $$;

-- backlog choice: unfinished leave, finished stay (Active 2 gets T1(done) T3(in progress) T4(todo))
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; n int;
begin
  update public.tickets set sprint_id = 'cccccccc-0000-0000-0000-000000000002'
  where id in ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 'eeeeeeee-0000-0000-0000-000000000004');
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000001', pg_temp.stage(ws, 7));
  -- archived unfinished tickets are not part of the prompt
  update public.tickets set archived_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000004';
  n := public.complete_sprint('cccccccc-0000-0000-0000-000000000002', 'backlog');
  if n <> 1 then raise exception 'FAIL: expected 1 ticket back in the backlog, got %', n; end if;
  if (select sprint_id from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000003') is not null then
    raise exception 'FAIL: unfinished ticket not moved to backlog';
  end if;
  if (select sprint_id from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000001') is distinct from 'cccccccc-0000-0000-0000-000000000002' then
    raise exception 'FAIL: finished ticket left the completed sprint';
  end if;
  if (select sprint_id from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000004') is distinct from 'cccccccc-0000-0000-0000-000000000002' then
    raise exception 'FAIL: archived ticket was moved';
  end if;
end $$;

-- another-sprint choice: Planned->active sprint 3 receives the unfinished ticket; no tickets -> no prompt needed
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; n int;
begin
  insert into public.sprints (id, workspace_id, name, status)
  values ('cccccccc-0000-0000-0000-000000000005', ws, 'Active 3', 'active');
  update public.tickets set sprint_id = 'cccccccc-0000-0000-0000-000000000005'
  where id in ('eeeeeeee-0000-0000-0000-000000000003', 'eeeeeeee-0000-0000-0000-000000000006');
  n := public.complete_sprint('cccccccc-0000-0000-0000-000000000005', 'sprint', 'cccccccc-0000-0000-0000-000000000003');
  if n <> 2 then raise exception 'FAIL: expected 2 tickets moved to another sprint, got %', n; end if;
  if (select count(*) from public.tickets where sprint_id = 'cccccccc-0000-0000-0000-000000000003') <> 3 then
    raise exception 'FAIL: tickets did not arrive in the other sprint';
  end if;
  -- tickets cannot be moved into the completed sprint afterwards
  begin
    update public.tickets set sprint_id = 'cccccccc-0000-0000-0000-000000000005' where id = 'eeeeeeee-0000-0000-0000-000000000003';
    raise exception 'FAIL: ticket added to a completed sprint';
  exception when others then if sqlerrm not like '%planned or active%' then raise; end if; end;
  -- an empty active sprint completes without any choice
  insert into public.sprints (id, workspace_id, name, status)
  values ('cccccccc-0000-0000-0000-000000000006', ws, 'Empty', 'active');
  n := public.complete_sprint('cccccccc-0000-0000-0000-000000000006');
  if n <> 0 then raise exception 'FAIL: empty sprint'; end if;
end $$;

-- 6. Stages: editor cannot change them; admin can, within the rules
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$
begin
  update public.kanban_stages set name = 'Hacked' where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and position = 1;
  if exists (select 1 from public.kanban_stages where name = 'Hacked') then
    raise exception 'FAIL: editor renamed a stage';
  end if;
end $$;

reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
do $$
declare
  ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
  new_stage uuid;
  order_after text;
begin
  update public.kanban_stages set name = 'Backlog Grooming' where workspace_id = ws and position = 1;
  if not exists (select 1 from public.kanban_stages where workspace_id = ws and name = 'Backlog Grooming') then
    raise exception 'FAIL: admin could not rename a stage';
  end if;
  begin
    update public.kanban_stages set name = 'Done' where workspace_id = ws and position = 2;
    raise exception 'FAIL: duplicate stage name accepted';
  exception when unique_violation then null; end;
  begin
    update public.kanban_stages set name = repeat('x', 41) where workspace_id = ws and position = 2;
    raise exception 'FAIL: 41 character stage name accepted';
  exception when check_violation then null; end;

  -- add a stage at the end, then reorder everything (reverse)
  insert into public.kanban_stages (workspace_id, name, position, is_done)
  values (ws, 'Archived QA', 8, false) returning id into new_stage;
  perform public.reorder_kanban_stages(ws, (select array_agg(id order by position desc) from public.kanban_stages where workspace_id = ws));
  select string_agg(name, ',' order by position) into order_after from public.kanban_stages where workspace_id = ws;
  if order_after not like 'Archived QA,Done,%,Backlog Grooming' then raise exception 'FAIL: reorder gave %', order_after; end if;
  if (select min(position) from public.kanban_stages where workspace_id = ws) <> 1
     or (select max(position) from public.kanban_stages where workspace_id = ws) <> 8 then
    raise exception 'FAIL: positions are not 1..8 after reorder';
  end if;
  -- reorder with a missing / foreign / duplicate stage is refused
  begin
    perform public.reorder_kanban_stages(ws, (select array_agg(id) from public.kanban_stages where workspace_id = ws and position > 1));
    raise exception 'FAIL: partial reorder accepted';
  exception when others then if sqlerrm not like '%out of date%' then raise; end if; end;

  -- a stage that holds tickets cannot be deleted; an empty one can
  begin
    delete from public.kanban_stages where id = (select stage_id from public.tickets where number = 3 and workspace_id = ws);
    raise exception 'FAIL: deleted a stage that holds tickets';
  exception when others then if sqlerrm not like '%before deleting this stage%' then raise; end if; end;
  delete from public.kanban_stages where id = new_stage;
  if exists (select 1 from public.kanban_stages where id = new_stage) then raise exception 'FAIL: empty stage not deleted'; end if;

  -- keep at least one finished stage
  begin
    update public.kanban_stages set is_done = false where workspace_id = ws and name = 'Done';
    raise exception 'FAIL: removed the only finished stage';
  exception when others then if sqlerrm not like '%at least one finished stage%' then raise; end if; end;
  update public.kanban_stages set is_done = true where workspace_id = ws and name = 'Deployed (PO to Check)';
  update public.kanban_stages set is_done = false where workspace_id = ws and name = 'Done';
  update public.kanban_stages set is_done = true where workspace_id = ws and name = 'Done';
  update public.kanban_stages set is_done = false where workspace_id = ws and name = 'Deployed (PO to Check)';

  -- Team B has no tickets: delete stages down to the last one
  begin
    delete from public.kanban_stages where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000002' and name = 'Done';
    raise exception 'FAIL: deleted the only finished stage';
  exception when others then if sqlerrm not like '%at least one finished stage%' then raise; end if; end;
end $$;

-- 7. Archived workspace: sprints, stages and board moves are read-only
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
update public.workspaces set archived_at = now() where id = 'bbbbbbbb-0000-0000-0000-000000000001';
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  begin
    update public.kanban_stages set name = 'Late rename' where workspace_id = ws and position = 2;
    raise exception 'FAIL: stage renamed in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
  begin
    insert into public.sprints (workspace_id, name) values (ws, 'late');
    raise exception 'FAIL: sprint created in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000003', pg_temp.stage(ws, 2));
    raise exception 'FAIL: ticket moved in archived workspace';
  exception when others then if sqlerrm not like '%archived%' and sqlerrm not like '%sprint is active%' then raise; end if; end;
end $$;
reset role;
update public.workspaces set archived_at = null where id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- 8. Deleting a whole workspace still works (stages cascade with it)
delete from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000002';
do $$ begin
  if exists (select 1 from public.kanban_stages where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000002') then
    raise exception 'FAIL: stages survived workspace delete';
  end if;
end $$;

-- 9. anon cannot call the board functions
set role anon;
do $$ begin
  begin
    perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000001', pg_temp.stage('bbbbbbbb-0000-0000-0000-000000000001', 1));
    raise exception 'FAIL: anon can call move_ticket';
  exception when insufficient_privilege then null; end;
  begin
    perform public.complete_sprint('cccccccc-0000-0000-0000-000000000001');
    raise exception 'FAIL: anon can call complete_sprint';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo ALL PHASE 4 CHECKS PASSED
