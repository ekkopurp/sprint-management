-- Phase 5 smoke test (plain Postgres 14+). Run via supabase/tests/run_phase5_smoke.sh.
-- Each check raises an exception on failure; success prints "ALL PHASE 5 CHECKS PASSED".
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

create or replace function pg_temp.stage(p_ws uuid, p_pos int) returns uuid language sql as $$
  select id from public.kanban_stages where workspace_id = p_ws and position = p_pos $$;

-- Setup (as superuser): two workspaces, memberships, two active sprints, tickets of every kind.
insert into public.workspaces (id, name, slug, created_by) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Team A', 'team-a', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Team B', 'team-b', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'edit'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 'view');
insert into public.sprints (id, workspace_id, name, status) values
  ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'Active 1', 'active'),
  ('cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001', 'Active 2', 'active');
-- Ticket 1 (S, 8 pts) and 2 (M, 21) in Active 1; 3 (XS, 2) in Active 2; 4 (L, 34) in the backlog and
-- already in Done; 5 (no size) in the backlog; 6 archived (XL, 55); 7 lives in Team B.
insert into public.tickets (id, workspace_id, title, size, stage_id, sprint_id, archived_at, reporter_id)
select ('eeeeeeee-0000-0000-0000-00000000000' || n)::uuid,
       case when n = 7 then 'bbbbbbbb-0000-0000-0000-000000000002'::uuid
            else 'bbbbbbbb-0000-0000-0000-000000000001'::uuid end,
       'T' || n,
       (array['s','m','xs','l',null,'xl','s'])[n]::public.ticket_size,
       pg_temp.stage(case when n = 7 then 'bbbbbbbb-0000-0000-0000-000000000002'::uuid
                          else 'bbbbbbbb-0000-0000-0000-000000000001'::uuid end,
                     case when n = 4 then 7 else 1 end),
       case when n in (1, 2) then 'cccccccc-0000-0000-0000-000000000001'::uuid
            when n = 3 then 'cccccccc-0000-0000-0000-000000000002'::uuid end,
       case when n = 6 then now() end,
       'aaaaaaaa-0000-0000-0000-000000000001'
from generate_series(1, 7) n;

-- 1. Editor creates epics; an epic with no tickets reports zeros
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; r record;
begin
  insert into public.epics (id, workspace_id, title, description, color, target_date) values
    ('dddddddd-0000-0000-0000-000000000001', ws, 'Checkout redesign', 'New flow', '#0d9488', '2027-01-31'),
    ('dddddddd-0000-0000-0000-000000000002', ws, 'Second epic', null, null, null);
  select * into r from public.epic_progress(ws, 'dddddddd-0000-0000-0000-000000000001');
  if r.ticket_count <> 0 or r.done_count <> 0 or r.points_total <> 0 or r.points_done <> 0 then
    raise exception 'FAIL: empty epic progress is not zero';
  end if;
  if (select count(*) from public.epic_progress(ws)) <> 2 then
    raise exception 'FAIL: epic_progress did not list both epics';
  end if;
end $$;

-- 2. Attach tickets from different sprints and the backlog: progress rolls up across them
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; r record; n int;
begin
  n := public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000001', array[
    'eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002',
    'eeeeeeee-0000-0000-0000-000000000003', 'eeeeeeee-0000-0000-0000-000000000004',
    'eeeeeeee-0000-0000-0000-000000000004']::uuid[]);
  if n <> 4 then raise exception 'FAIL: expected 4 attached (duplicates ignored), got %', n; end if;

  -- T1 and T3 reach Done on their own sprint boards; T2 stays in To Do; T4 was created in Done.
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000001', pg_temp.stage(ws, 7));
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000003', pg_temp.stage(ws, 7));

  select * into r from public.epic_progress(ws, 'dddddddd-0000-0000-0000-000000000001');
  if r.ticket_count <> 4 or r.done_count <> 3 or r.points_total <> 65 or r.points_done <> 44 then
    raise exception 'FAIL: rollup wrong: % tickets, % done, % pts, % done pts',
      r.ticket_count, r.done_count, r.points_total, r.points_done;
  end if;

  -- Re-adding tickets already in the epic changes nothing.
  n := public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000001', array['eeeeeeee-0000-0000-0000-000000000001']::uuid[]);
  if n <> 0 then raise exception 'FAIL: re-attach counted %', n; end if;
end $$;

-- 3. Archived tickets are not counted; "done" follows is_done, not the stage name
reset role;
insert into public.tickets (id, workspace_id, title, size, stage_id, epic_id, reporter_id)
values ('eeeeeeee-0000-0000-0000-000000000008', 'bbbbbbbb-0000-0000-0000-000000000001', 'T8 archived later', 'xl',
        (select id from public.kanban_stages where workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and position = 7),
        'dddddddd-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; r record;
begin
  select * into r from public.epic_progress(ws, 'dddddddd-0000-0000-0000-000000000001');
  if r.ticket_count <> 5 or r.points_total <> 120 then raise exception 'FAIL: T8 not counted before archive'; end if;
  update public.tickets set archived_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000008';
  select * into r from public.epic_progress(ws, 'dddddddd-0000-0000-0000-000000000001');
  if r.ticket_count <> 4 or r.points_total <> 65 then raise exception 'FAIL: archived ticket still counted'; end if;
end $$;
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; r record;
begin
  -- Admin also marks "Deployed (PO to Check)" as finished; T2 moves there and now counts as done.
  update public.kanban_stages set is_done = true where workspace_id = ws and position = 6;
  perform public.move_ticket('eeeeeeee-0000-0000-0000-000000000002', pg_temp.stage(ws, 6));
  select * into r from public.epic_progress(ws, 'dddddddd-0000-0000-0000-000000000001');
  if r.done_count <> 4 or r.points_done <> 65 then
    raise exception 'FAIL: is_done change not reflected: % done, % pts', r.done_count, r.points_done;
  end if;
  update public.kanban_stages set is_done = false where workspace_id = ws and position = 6;
  select * into r from public.epic_progress(ws, 'dddddddd-0000-0000-0000-000000000001');
  if r.done_count <> 3 or r.points_done <> 44 then raise exception 'FAIL: is_done revert not reflected'; end if;
end $$;

-- 4. One epic per ticket: attach never steals; direct re-pointing is a single column (replace)
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'editor@example.com');
set role authenticated;
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000002', array['eeeeeeee-0000-0000-0000-000000000001']::uuid[]);
    raise exception 'FAIL: ticket stolen from its epic';
  exception when others then if sqlerrm not like '%already belongs to another epic%' then raise; end if; end;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000002', array['eeeeeeee-0000-0000-0000-000000000006']::uuid[]);
    raise exception 'FAIL: archived ticket attached';
  exception when others then if sqlerrm not like '%is archived%' then raise; end if; end;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000002', array['eeeeeeee-0000-0000-0000-000000000007']::uuid[]);
    raise exception 'FAIL: ticket from another workspace attached';
  exception when others then if sqlerrm not like '%not found in this workspace%' then raise; end if; end;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000002', array[]::uuid[]);
    raise exception 'FAIL: empty attach accepted';
  exception when others then if sqlerrm not like '%at least one ticket%' then raise; end if; end;
  -- All or nothing: a bad ticket in the list stops the good one too.
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000002',
      array['eeeeeeee-0000-0000-0000-000000000005', 'eeeeeeee-0000-0000-0000-000000000001']::uuid[]);
    raise exception 'FAIL: mixed attach accepted';
  exception when others then if sqlerrm not like '%already belongs to another epic%' then raise; end if; end;
  if (select epic_id from public.tickets where number = 5 and workspace_id = ws) is not null then
    raise exception 'FAIL: partial attach happened';
  end if;
  -- The ticket's own edit path can move it to another open epic (still just one epic).
  update public.tickets set epic_id = 'dddddddd-0000-0000-0000-000000000002' where id = 'eeeeeeee-0000-0000-0000-000000000003';
  if (select count(*) from public.tickets where id = 'eeeeeeee-0000-0000-0000-000000000003' and epic_id = 'dddddddd-0000-0000-0000-000000000002') <> 1 then
    raise exception 'FAIL: epic change did not stick';
  end if;
  update public.tickets set epic_id = 'dddddddd-0000-0000-0000-000000000001' where id = 'eeeeeeee-0000-0000-0000-000000000003';
  -- Detach.
  update public.tickets set epic_id = null where id = 'eeeeeeee-0000-0000-0000-000000000004';
  update public.tickets set epic_id = 'dddddddd-0000-0000-0000-000000000001' where id = 'eeeeeeee-0000-0000-0000-000000000004';
end $$;

-- 5. Archived epics: frozen, cannot receive tickets, restore brings them back
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  update public.epics set archived_at = now() where id = 'dddddddd-0000-0000-0000-000000000002';
  begin
    update public.epics set title = 'Renamed while archived' where id = 'dddddddd-0000-0000-0000-000000000002';
    raise exception 'FAIL: archived epic edited';
  exception when others then if sqlerrm not like '%archived epic is read-only%' then raise; end if; end;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000002', array['eeeeeeee-0000-0000-0000-000000000005']::uuid[]);
    raise exception 'FAIL: ticket attached to archived epic';
  exception when others then if sqlerrm not like '%epic is archived%' then raise; end if; end;
  begin
    update public.tickets set epic_id = 'dddddddd-0000-0000-0000-000000000002' where id = 'eeeeeeee-0000-0000-0000-000000000005';
    raise exception 'FAIL: direct update into archived epic';
  exception when others then if sqlerrm not like '%That epic is archived%' then raise; end if; end;
  -- Archived epics still report progress (screens just hide them by default).
  if (select count(*) from public.epic_progress(ws)) <> 2 then raise exception 'FAIL: archived epic missing from progress'; end if;
  update public.epics set archived_at = null where id = 'dddddddd-0000-0000-0000-000000000002';
  update public.epics set title = 'Renamed after restore' where id = 'dddddddd-0000-0000-0000-000000000002';
end $$;

-- 6. Archived tickets cannot change epic until restored
do $$
begin
  update public.tickets set archived_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000003';
  begin
    update public.tickets set epic_id = null where id = 'eeeeeeee-0000-0000-0000-000000000003';
    raise exception 'FAIL: archived ticket changed epic';
  exception when others then if sqlerrm not like '%Archived tickets cannot change epic%' then raise; end if; end;
  -- Restore and re-point in one update is fine.
  update public.tickets set archived_at = null, epic_id = null where id = 'eeeeeeee-0000-0000-0000-000000000003';
  update public.tickets set epic_id = 'dddddddd-0000-0000-0000-000000000001' where id = 'eeeeeeee-0000-0000-0000-000000000003';
end $$;

-- 7. Field rules: owner must be a member, title / description / colour limits
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  begin
    update public.epics set owner_id = 'aaaaaaaa-0000-0000-0000-000000000004' where id = 'dddddddd-0000-0000-0000-000000000001';
    raise exception 'FAIL: non-member set as owner';
  exception when others then if sqlerrm not like '%owner must be a member%' then raise; end if; end;
  update public.epics set owner_id = 'aaaaaaaa-0000-0000-0000-000000000003' where id = 'dddddddd-0000-0000-0000-000000000001';
  begin
    insert into public.epics (workspace_id, title) values (ws, '   ');
    raise exception 'FAIL: blank title';
  exception when check_violation then null; end;
  begin
    insert into public.epics (workspace_id, title) values (ws, repeat('x', 81));
    raise exception 'FAIL: long title';
  exception when check_violation then null; end;
  begin
    insert into public.epics (workspace_id, title, description) values (ws, 'ok', repeat('x', 5001));
    raise exception 'FAIL: long description';
  exception when check_violation then null; end;
  begin
    insert into public.epics (workspace_id, title, color) values (ws, 'ok', 'red');
    raise exception 'FAIL: bad colour';
  exception when check_violation then null; end;
  begin
    insert into public.epics (workspace_id, title, archived_at) values (ws, 'ok', now());
    raise exception 'FAIL: epic created archived';
  exception when others then if sqlerrm not like '%start out archived%' then raise; end if; end;
  begin
    update public.epics set workspace_id = 'bbbbbbbb-0000-0000-0000-000000000002' where id = 'dddddddd-0000-0000-0000-000000000001';
    raise exception 'FAIL: epic moved workspace';
  exception when others then
    if sqlerrm not like '%another workspace%' and sqlerrm not like '%row-level security%' then raise; end if;
  end;
end $$;

-- 8. Viewer reads progress but cannot create, edit or attach; outsider sees nothing
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');
set role authenticated;
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001'; r record;
begin
  select * into r from public.epic_progress(ws, 'dddddddd-0000-0000-0000-000000000001');
  if r.ticket_count <> 4 then raise exception 'FAIL: viewer cannot read progress'; end if;
  begin
    insert into public.epics (workspace_id, title) values (ws, 'viewer epic');
    raise exception 'FAIL: viewer created an epic';
  exception when others then if sqlerrm not like '%row-level security%' then raise; end if; end;
  update public.epics set title = 'viewer rename' where id = 'dddddddd-0000-0000-0000-000000000001';
  if (select title from public.epics where id = 'dddddddd-0000-0000-0000-000000000001') = 'viewer rename' then
    raise exception 'FAIL: viewer renamed an epic';
  end if;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000001', array['eeeeeeee-0000-0000-0000-000000000005']::uuid[]);
    raise exception 'FAIL: viewer attached a ticket';
  exception when others then if sqlerrm not like '%view-only%' then raise; end if; end;
end $$;
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000004', 'outsider@example.com');
set role authenticated;
do $$
begin
  if (select count(*) from public.epic_progress('bbbbbbbb-0000-0000-0000-000000000001')) <> 0 then
    raise exception 'FAIL: outsider can read epic progress';
  end if;
  if (select count(*) from public.epics) <> 0 then raise exception 'FAIL: outsider can read epics'; end if;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000001', array['eeeeeeee-0000-0000-0000-000000000005']::uuid[]);
    raise exception 'FAIL: outsider attached a ticket';
  exception when others then if sqlerrm not like '%not found%' then raise; end if; end;
end $$;

-- 9. Archived workspace: epics are read-only
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
update public.workspaces set archived_at = now() where id = 'bbbbbbbb-0000-0000-0000-000000000001';
do $$
declare ws constant uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
begin
  begin
    insert into public.epics (workspace_id, title) values (ws, 'late');
    raise exception 'FAIL: epic created in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
  begin
    update public.epics set title = 'late rename' where id = 'dddddddd-0000-0000-0000-000000000001';
    raise exception 'FAIL: epic edited in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000001', array['eeeeeeee-0000-0000-0000-000000000005']::uuid[]);
    raise exception 'FAIL: attach in archived workspace';
  exception when others then if sqlerrm not like '%archived%' then raise; end if; end;
end $$;
reset role;
update public.workspaces set archived_at = null where id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- 10. Deleting a whole workspace still works (epics cascade with it once tickets are gone)
delete from public.workspaces where id = 'bbbbbbbb-0000-0000-0000-000000000002';

-- 11. anon cannot call the epic functions
set role anon;
do $$ begin
  begin
    perform public.epic_progress('bbbbbbbb-0000-0000-0000-000000000001');
    raise exception 'FAIL: anon can call epic_progress';
  exception when insufficient_privilege then null; end;
  begin
    perform public.attach_tickets_to_epic('dddddddd-0000-0000-0000-000000000001', array['eeeeeeee-0000-0000-0000-000000000005']::uuid[]);
    raise exception 'FAIL: anon can call attach_tickets_to_epic';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

\echo ALL PHASE 5 CHECKS PASSED
