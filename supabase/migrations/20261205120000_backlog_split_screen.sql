-- Backlog split-screen: reorder / move tickets between the general backlog and
-- planned sprint lists without changing stage. Safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. Stage-move trigger: position-only changes are allowed in backlog / planned
--    / active sprints. Stage changes still require an active sprint (board).
-- ---------------------------------------------------------------------------
create or replace function public.enforce_ticket_stage_move()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status public.sprint_status;
  v_sprint_archived timestamptz;
begin
  -- Neither stage nor position changed: nothing to enforce here.
  if new.stage_id is not distinct from old.stage_id
     and new.position is not distinct from old.position then
    return new;
  end if;

  if new.archived_at is not null then
    raise exception 'Archived tickets cannot be moved on the board. Restore the ticket first.';
  end if;

  -- Position-only (stage unchanged): backlog planning reorder / cross-list move.
  if new.stage_id is not distinct from old.stage_id then
    if new.sprint_id is not null then
      select s.status, s.archived_at into v_status, v_sprint_archived
      from public.sprints s
      where s.id = new.sprint_id;
      if not found or v_sprint_archived is not null or v_status = 'completed' then
        raise exception 'Tickets can only be reordered in the backlog or in a planned/active sprint.';
      end if;
    end if;
    return new;
  end if;

  -- Stage changed: board rules (must be in an active sprint).
  if new.sprint_id is null then
    raise exception 'Only tickets in a sprint can be moved between stages.';
  end if;

  select s.status, s.archived_at into v_status, v_sprint_archived
  from public.sprints s
  where s.id = new.sprint_id;
  if v_status is distinct from 'active' or v_sprint_archived is not null then
    raise exception 'Tickets can only be moved on the board while their sprint is active.';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. move_backlog_ticket: sprint + position in one step (no stage change).
--    p_sprint_id null = general backlog. Target sprint must be planned.
--    p_before_ticket_id = ticket dropped in front of (null = bottom of list).
-- ---------------------------------------------------------------------------
create or replace function public.move_backlog_ticket(
  p_ticket_id uuid,
  p_sprint_id uuid default null,
  p_before_ticket_id uuid default null
)
returns numeric
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ticket public.tickets;
  v_target_status public.sprint_status;
  v_target_archived timestamptz;
  v_before_id uuid;
  v_before_pos numeric;
  v_prev numeric;
  v_new numeric;
begin
  select * into v_ticket from public.tickets where id = p_ticket_id;
  if not found then
    raise exception 'That ticket was not found, or you cannot change it.';
  end if;
  if not public.can_edit_workspace(v_ticket.workspace_id) then
    raise exception 'You have view-only access, so you cannot move tickets.';
  end if;
  if v_ticket.archived_at is not null then
    raise exception 'Archived tickets cannot be moved. Restore the ticket first.';
  end if;

  select * into v_ticket from public.tickets where id = p_ticket_id for update;

  if p_sprint_id is not null then
    select s.status, s.archived_at into v_target_status, v_target_archived
    from public.sprints s
    where s.id = p_sprint_id and s.workspace_id = v_ticket.workspace_id;
    if not found then
      raise exception 'That sprint does not belong to this workspace.';
    end if;
    if v_target_archived is not null or v_target_status is distinct from 'planned' then
      raise exception 'Tickets can only be planned into an upcoming (planned) sprint from the backlog.';
    end if;
  end if;

  -- Untie duplicate positions in the target list so "drop between" is stable.
  if exists (
    select 1
    from public.tickets t
    where t.workspace_id = v_ticket.workspace_id
      and t.sprint_id is not distinct from p_sprint_id
      and t.archived_at is null
      and t.id <> p_ticket_id
    group by t.position
    having count(*) > 1
  ) then
    update public.tickets t
    set position = r.rn * 1024
    from (
      select x.id, row_number() over (order by x.position, x.number) as rn
      from public.tickets x
      where x.workspace_id = v_ticket.workspace_id
        and x.sprint_id is not distinct from p_sprint_id
        and x.archived_at is null
        and x.id <> p_ticket_id
    ) r
    where t.id = r.id;
  end if;

  if p_before_ticket_id is not null and p_before_ticket_id <> p_ticket_id then
    select t.id, t.position into v_before_id, v_before_pos
    from public.tickets t
    where t.id = p_before_ticket_id
      and t.workspace_id = v_ticket.workspace_id
      and t.sprint_id is not distinct from p_sprint_id
      and t.archived_at is null;
  end if;

  if v_before_id is not null then
    select max(t.position) into v_prev
    from public.tickets t
    where t.workspace_id = v_ticket.workspace_id
      and t.sprint_id is not distinct from p_sprint_id
      and t.archived_at is null
      and t.id <> p_ticket_id
      and t.id <> v_before_id
      and t.position < v_before_pos;
    v_new := case
      when v_prev is null then v_before_pos - 1024
      else (v_prev + v_before_pos) / 2
    end;
  else
    select coalesce(max(t.position), 0) + 1024 into v_new
    from public.tickets t
    where t.workspace_id = v_ticket.workspace_id
      and t.sprint_id is not distinct from p_sprint_id
      and t.archived_at is null
      and t.id <> p_ticket_id;
  end if;

  update public.tickets
  set sprint_id = p_sprint_id, position = v_new
  where id = p_ticket_id;

  return v_new;
end;
$$;

revoke all on function public.move_backlog_ticket(uuid, uuid, uuid) from public, anon;
grant execute on function public.move_backlog_ticket(uuid, uuid, uuid) to authenticated;

-- Planning lists: open tickets by sprint (null = general backlog), ordered.
create index if not exists tickets_workspace_planning_position_idx
  on public.tickets (workspace_id, sprint_id, position, number)
  where archived_at is null;
