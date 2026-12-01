-- Phase 4: sprint board (sprints, kanban stages, moving tickets across stages).
--
-- Builds on Phases 0, 2 and 3. Phase 0 already gives us the `kanban_stages` table (admins edit,
-- members read), the `sprints` table (edit+ write) and the rule that a ticket's stage must
-- belong to the ticket's workspace (Phase 3). This migration adds the guard rails the board
-- screens rely on, so they hold even if someone calls the database directly:
--   1. Sprints: read-only in an archived workspace; only planned -> active -> completed;
--      a completed sprint is frozen; sane name / goal / date limits.
--   2. Stage moves: a ticket can only change stage (or be reordered) while it is in an ACTIVE
--      sprint and is not archived. Completed sprints are history.
--   3. Stages: read-only in an archived workspace; a board always keeps at least one stage and
--      at least one finished (`is_done`) stage; a stage that still holds tickets cannot be deleted.
--   4. `move_ticket`: moves a ticket to a stage and a position in one step (all or nothing).
--   5. `complete_sprint`: finishes a sprint; if tickets are unfinished the caller MUST choose what
--      happens to them (backlog / another sprint / leave). Nothing is ever moved automatically.
--   6. `reorder_kanban_stages`: admins reorder the board's stages in one step.
--
-- Safe to run once in the Supabase SQL Editor. Re-running is harmless
-- (create or replace / drop ... if exists).

-- ---------------------------------------------------------------------------
-- 1. Sprint integrity
-- ---------------------------------------------------------------------------
create or replace function public.enforce_sprint_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_archived timestamptz;
begin
  select w.archived_at into v_archived
  from public.workspaces w
  where w.id = new.workspace_id;
  if v_archived is not null then
    raise exception 'This workspace is archived, so sprints are read-only.';
  end if;

  if tg_op = 'INSERT' then
    if new.status = 'completed' then
      raise exception 'A new sprint cannot start out completed.';
    end if;
    return new;
  end if;

  if new.workspace_id <> old.workspace_id then
    raise exception 'A sprint cannot move to another workspace.';
  end if;

  if old.status = 'completed' then
    if new.status <> 'completed'
       or new.name <> old.name
       or new.goal is distinct from old.goal
       or new.starts_on is distinct from old.starts_on
       or new.ends_on is distinct from old.ends_on then
      raise exception 'A completed sprint is read-only.';
    end if;
  elsif new.status <> old.status then
    if not (
      (old.status = 'planned' and new.status = 'active')
      or (old.status = 'active' and new.status = 'completed')
    ) then
      raise exception 'A sprint can only go from planned to active to completed.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists sprints_enforce_integrity on public.sprints;
create trigger sprints_enforce_integrity
before insert or update on public.sprints
for each row execute function public.enforce_sprint_integrity();

alter table public.sprints drop constraint if exists sprints_name_length;
alter table public.sprints
  add constraint sprints_name_length check (char_length(btrim(name)) between 1 and 80);

alter table public.sprints drop constraint if exists sprints_goal_length;
alter table public.sprints
  add constraint sprints_goal_length check (goal is null or char_length(goal) <= 500);

alter table public.sprints drop constraint if exists sprints_dates_order;
alter table public.sprints
  add constraint sprints_dates_order check (
    starts_on is null or ends_on is null or ends_on >= starts_on
  );

-- ---------------------------------------------------------------------------
-- 2. Stage moves on tickets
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
  if new.stage_id is not distinct from old.stage_id
     and new.position is not distinct from old.position then
    return new;
  end if;

  if new.archived_at is not null then
    raise exception 'Archived tickets cannot be moved on the board. Restore the ticket first.';
  end if;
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

drop trigger if exists tickets_enforce_stage_move on public.tickets;
create trigger tickets_enforce_stage_move
before update on public.tickets
for each row execute function public.enforce_ticket_stage_move();

-- ---------------------------------------------------------------------------
-- 3. Stage integrity
-- ---------------------------------------------------------------------------
create or replace function public.enforce_kanban_stage_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_archived timestamptz;
  v_tickets int;
begin
  if tg_op = 'DELETE' then
    select w.archived_at into v_archived
    from public.workspaces w
    where w.id = old.workspace_id;
    -- The whole workspace is being deleted: its stages go with it.
    if not found then
      return old;
    end if;
    if v_archived is not null then
      raise exception 'This workspace is archived, so board stages are read-only.';
    end if;

    select count(*) into v_tickets from public.tickets t where t.stage_id = old.id;
    if v_tickets > 0 then
      raise exception 'Move the % ticket(s) out of "%" before deleting this stage.', v_tickets, old.name;
    end if;
    if not exists (
      select 1 from public.kanban_stages s
      where s.workspace_id = old.workspace_id and s.id <> old.id
    ) then
      raise exception 'A board needs at least one stage.';
    end if;
    if old.is_done and not exists (
      select 1 from public.kanban_stages s
      where s.workspace_id = old.workspace_id and s.id <> old.id and s.is_done
    ) then
      raise exception 'A board needs at least one finished stage.';
    end if;
    return old;
  end if;

  select w.archived_at into v_archived
  from public.workspaces w
  where w.id = new.workspace_id;
  if v_archived is not null then
    raise exception 'This workspace is archived, so board stages are read-only.';
  end if;

  if tg_op = 'UPDATE' then
    if new.workspace_id <> old.workspace_id then
      raise exception 'A stage cannot move to another workspace.';
    end if;
    if old.is_done and not new.is_done and not exists (
      select 1 from public.kanban_stages s
      where s.workspace_id = old.workspace_id and s.id <> old.id and s.is_done
    ) then
      raise exception 'A board needs at least one finished stage.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists kanban_stages_enforce_integrity on public.kanban_stages;
create trigger kanban_stages_enforce_integrity
before insert or update or delete on public.kanban_stages
for each row execute function public.enforce_kanban_stage_integrity();

alter table public.kanban_stages drop constraint if exists kanban_stages_name_length;
alter table public.kanban_stages
  add constraint kanban_stages_name_length check (char_length(btrim(name)) between 1 and 40);

-- ---------------------------------------------------------------------------
-- 4. move_ticket: stage + position in one step (runs with the caller's RLS)
-- ---------------------------------------------------------------------------
-- p_before_ticket_id = the ticket the card was dropped in front of (null = bottom of the column).
-- Positions are numbers, so a card can always be slotted between two neighbours.
create or replace function public.move_ticket(
  p_ticket_id uuid,
  p_stage_id uuid,
  p_before_ticket_id uuid default null
)
returns numeric
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ticket public.tickets;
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
  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if v_ticket.sprint_id is null then
    raise exception 'Only tickets in a sprint can be moved on the board.';
  end if;
  if not exists (
    select 1 from public.kanban_stages s
    where s.id = p_stage_id and s.workspace_id = v_ticket.workspace_id
  ) then
    raise exception 'That stage does not belong to this workspace.';
  end if;

  -- Cards created in the backlog all start with position 0. Give the target column distinct
  -- positions first so "drop between these two" always means what it says.
  if exists (
    select 1
    from public.tickets t
    where t.sprint_id = v_ticket.sprint_id and t.stage_id = p_stage_id
      and t.archived_at is null and t.id <> p_ticket_id
    group by t.position
    having count(*) > 1
  ) then
    update public.tickets t
    set position = r.rn * 1024
    from (
      select x.id, row_number() over (order by x.position, x.number) as rn
      from public.tickets x
      where x.sprint_id = v_ticket.sprint_id and x.stage_id = p_stage_id
        and x.archived_at is null and x.id <> p_ticket_id
    ) r
    where t.id = r.id;
  end if;

  if p_before_ticket_id is not null and p_before_ticket_id <> p_ticket_id then
    select t.id, t.position into v_before_id, v_before_pos
    from public.tickets t
    where t.id = p_before_ticket_id
      and t.sprint_id = v_ticket.sprint_id and t.stage_id = p_stage_id
      and t.archived_at is null;
  end if;

  if v_before_id is not null then
    select max(t.position) into v_prev
    from public.tickets t
    where t.sprint_id = v_ticket.sprint_id and t.stage_id = p_stage_id
      and t.archived_at is null and t.id <> p_ticket_id and t.id <> v_before_id
      and t.position < v_before_pos;
    v_new := case
      when v_prev is null then v_before_pos - 1024
      else (v_prev + v_before_pos) / 2
    end;
  else
    select coalesce(max(t.position), 0) + 1024 into v_new
    from public.tickets t
    where t.sprint_id = v_ticket.sprint_id and t.stage_id = p_stage_id
      and t.archived_at is null and t.id <> p_ticket_id;
  end if;

  update public.tickets
  set stage_id = p_stage_id, position = v_new
  where id = p_ticket_id;

  return v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. complete_sprint: never moves unfinished tickets unless the caller says how
-- ---------------------------------------------------------------------------
-- p_unfinished: 'backlog' | 'sprint' (needs p_target_sprint_id) | 'leave'.
-- "Unfinished" = not archived and not in a stage marked is_done. Finished tickets stay in the
-- completed sprint as its record. Returns how many tickets were moved out of the sprint.
create or replace function public.complete_sprint(
  p_sprint_id uuid,
  p_unfinished text default null,
  p_target_sprint_id uuid default null
)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sprint public.sprints;
  v_unfinished int;
  v_moved int := 0;
begin
  select * into v_sprint from public.sprints where id = p_sprint_id;
  if not found then
    raise exception 'That sprint was not found, or you cannot change it.';
  end if;
  if not public.can_edit_workspace(v_sprint.workspace_id) then
    raise exception 'You have view-only access, so you cannot complete a sprint.';
  end if;
  select * into v_sprint from public.sprints where id = p_sprint_id for update;
  if v_sprint.status <> 'active' then
    raise exception 'Only an active sprint can be completed.';
  end if;

  select count(*) into v_unfinished
  from public.tickets t
  join public.kanban_stages s on s.id = t.stage_id
  where t.sprint_id = p_sprint_id and t.archived_at is null and not s.is_done;

  if v_unfinished > 0 then
    if p_unfinished is null or p_unfinished not in ('backlog', 'sprint', 'leave') then
      raise exception 'Choose what to do with the % unfinished ticket(s): move them to the backlog, move them to another sprint, or leave them in this sprint.', v_unfinished;
    end if;

    if p_unfinished = 'backlog' then
      update public.tickets t
      set sprint_id = null
      from public.kanban_stages s
      where s.id = t.stage_id and t.sprint_id = p_sprint_id
        and t.archived_at is null and not s.is_done;
      get diagnostics v_moved = row_count;
    elsif p_unfinished = 'sprint' then
      if p_target_sprint_id is null or p_target_sprint_id = p_sprint_id then
        raise exception 'Choose another sprint for the unfinished tickets.';
      end if;
      update public.tickets t
      set sprint_id = p_target_sprint_id
      from public.kanban_stages s
      where s.id = t.stage_id and t.sprint_id = p_sprint_id
        and t.archived_at is null and not s.is_done;
      get diagnostics v_moved = row_count;
    end if;
  end if;

  update public.sprints set status = 'completed' where id = p_sprint_id;
  return v_moved;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. reorder_kanban_stages: admins only (RLS), all stages listed exactly once
-- ---------------------------------------------------------------------------
create or replace function public.reorder_kanban_stages(
  p_workspace_id uuid,
  p_stage_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_count int;
begin
  if not public.is_workspace_admin(p_workspace_id) then
    raise exception 'Only workspace admins can change board stages.';
  end if;

  select count(*) into v_count from public.kanban_stages where workspace_id = p_workspace_id;
  if coalesce(array_length(p_stage_ids, 1), 0) <> v_count
     or (select count(distinct s) from unnest(p_stage_ids) s) <> v_count
     or exists (
       select 1 from unnest(p_stage_ids) s
       where not exists (
         select 1 from public.kanban_stages k
         where k.id = s and k.workspace_id = p_workspace_id
       )
     ) then
    raise exception 'The list of stages is out of date. Reload the page and try again.';
  end if;

  -- (workspace_id, position) is unique: park every row on a negative number first.
  update public.kanban_stages
  set position = -position - 1
  where workspace_id = p_workspace_id;

  update public.kanban_stages k
  set position = o.ord::int
  from unnest(p_stage_ids) with ordinality as o(id, ord)
  where k.id = o.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function public.enforce_sprint_integrity() from public, anon, authenticated;
revoke all on function public.enforce_ticket_stage_move() from public, anon, authenticated;
revoke all on function public.enforce_kanban_stage_integrity() from public, anon, authenticated;

revoke all on function public.move_ticket(uuid, uuid, uuid) from public, anon;
grant execute on function public.move_ticket(uuid, uuid, uuid) to authenticated;
revoke all on function public.complete_sprint(uuid, text, uuid) from public, anon;
grant execute on function public.complete_sprint(uuid, text, uuid) to authenticated;
revoke all on function public.reorder_kanban_stages(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_kanban_stages(uuid, uuid[]) to authenticated;
