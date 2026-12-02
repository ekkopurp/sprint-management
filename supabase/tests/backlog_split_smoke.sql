-- Smoke checks for backlog split-screen move_backlog_ticket.
-- Expects the same seed helpers / fixture workspace as phase4 board smoke when run
-- via a local Postgres with migrations applied. Standalone asserts for the function
-- contract when fixture rows exist.

do $$
declare
  ws uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
  editor uuid := 'aaaaaaaa-0000-0000-0000-000000000002';
  planned uuid := 'cccccccc-0000-0000-0000-000000000002';
  t_backlog uuid;
  t_planned uuid;
  ids text;
begin
  -- Skip quietly if the phase4 fixture workspace is not present.
  if not exists (select 1 from public.workspaces where id = ws) then
    raise notice 'SKIP: fixture workspace missing';
    return;
  end if;

  perform set_config('request.jwt.claim.sub', editor::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select id into t_backlog
  from public.tickets
  where workspace_id = ws and sprint_id is null and archived_at is null
  order by number
  limit 1;

  select id into t_planned
  from public.tickets
  where workspace_id = ws and sprint_id = planned and archived_at is null
  order by number
  limit 1;

  if t_backlog is null then
    raise notice 'SKIP: no backlog ticket in fixture';
    return;
  end if;

  -- Move backlog ticket into planned sprint (bottom).
  perform public.move_backlog_ticket(t_backlog, planned, null);
  if (select sprint_id from public.tickets where id = t_backlog) is distinct from planned then
    raise exception 'FAIL: ticket not in planned sprint';
  end if;

  -- Reorder in front of another planned ticket when one exists.
  if t_planned is not null and t_planned <> t_backlog then
    perform public.move_backlog_ticket(t_backlog, planned, t_planned);
    select string_agg(id::text, ',' order by position, number) into ids
    from public.tickets
    where sprint_id = planned and archived_at is null;
    if position(t_backlog::text in ids) > position(t_planned::text in ids) then
      raise exception 'FAIL: reorder before neighbour, got %', ids;
    end if;
  end if;

  -- Return to general backlog.
  perform public.move_backlog_ticket(t_backlog, null, null);
  if (select sprint_id from public.tickets where id = t_backlog) is not null then
    raise exception 'FAIL: ticket not returned to backlog';
  end if;

  raise notice 'OK: move_backlog_ticket';
end $$;
