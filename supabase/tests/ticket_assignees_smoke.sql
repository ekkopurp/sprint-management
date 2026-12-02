-- Multi-assignee junction smoke (plain Postgres). Safe after phase3 + ticket_assignees migrations.
-- Expects the phase3 fixture workspace/users when run in that harness; otherwise skips.

\set ON_ERROR_STOP on

do $$
declare
  ws uuid := 'bbbbbbbb-0000-0000-0000-000000000001';
  editor uuid := 'aaaaaaaa-0000-0000-0000-000000000002';
  viewer uuid := 'aaaaaaaa-0000-0000-0000-000000000003';
  outsider uuid := 'aaaaaaaa-0000-0000-0000-000000000004';
  ticket uuid := 'eeeeeeee-0000-0000-0000-000000000001';
  planned uuid;
begin
  if not exists (select 1 from public.workspaces where id = ws) then
    raise notice 'SKIP: fixture workspace missing';
    return;
  end if;
  if to_regclass('public.ticket_assignees') is null then
    raise exception 'FAIL: ticket_assignees table missing';
  end if;
  if not exists (select 1 from public.tickets where id = ticket) then
    raise notice 'SKIP: fixture ticket missing';
    return;
  end if;

  perform set_config('request.jwt.claim.sub', editor::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- Empty assignees are allowed (including while the ticket is in a sprint).
  delete from public.ticket_assignees where ticket_id = ticket;
  select id into planned
  from public.sprints
  where workspace_id = ws and status in ('planned', 'active') and archived_at is null
  limit 1;
  if planned is not null then
    update public.tickets set sprint_id = planned where id = ticket;
  end if;
  if exists (select 1 from public.ticket_assignees where ticket_id = ticket) then
    raise exception 'FAIL: expected no assignees after clear';
  end if;

  -- Multiple members may be assigned.
  insert into public.ticket_assignees (ticket_id, user_id) values
    (ticket, editor),
    (ticket, viewer);
  if (select count(*) from public.ticket_assignees where ticket_id = ticket) <> 2 then
    raise exception 'FAIL: expected two assignees';
  end if;

  -- Non-member rejected.
  begin
    insert into public.ticket_assignees (ticket_id, user_id) values (ticket, outsider);
    raise exception 'FAIL: non-member assignee accepted';
  exception when others then
    if sqlerrm not like '%assignee must be a member%' then raise; end if;
  end;

  raise notice 'ticket_assignees smoke OK';
end $$;
