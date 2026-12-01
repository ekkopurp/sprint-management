-- Phase 5: epics (group tickets, show progress).
--
-- Builds on Phases 0, 2, 3 and 4. Phase 0 already gives us the `epics` table (members read,
-- `edit`+ write, admins hard-delete), `tickets.epic_id` (ONE nullable epic per ticket) and
-- `kanban_stages.is_done`. Phase 3 already refuses a ticket pointing at an epic from another
-- workspace or at an archived epic. This migration adds the guard rails the epic screens rely
-- on, so they hold even if someone calls the database directly:
--   1. Epics: read-only in an archived workspace; workspace fixed after creation; an archived
--      epic is frozen until it is restored; the owner must be a workspace member; sane
--      title / description / colour limits.
--   2. An archived ticket cannot be moved to another epic (restore it first).
--   3. `epic_progress`: one query for ticket / point totals and how many are in a finished
--      stage (`is_done`), per epic, across ALL sprints and the backlog. Archived tickets are
--      not counted.
--   4. `attach_tickets_to_epic`: puts several tickets in an epic in one step (all or nothing).
--      A ticket that already has a different epic is refused, never silently moved.
--
-- Safe to run once in the Supabase SQL Editor. Re-running is harmless
-- (create or replace / drop ... if exists).

-- ---------------------------------------------------------------------------
-- 1. Epic integrity
-- ---------------------------------------------------------------------------
create or replace function public.enforce_epic_integrity()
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
    raise exception 'This workspace is archived, so epics are read-only.';
  end if;

  if tg_op = 'UPDATE' then
    if new.workspace_id <> old.workspace_id then
      raise exception 'An epic cannot move to another workspace.';
    end if;
    if old.archived_at is not null and new.archived_at is not null then
      raise exception 'An archived epic is read-only. Restore it first.';
    end if;
  elsif new.archived_at is not null then
    raise exception 'A new epic cannot start out archived.';
  end if;

  if new.owner_id is not null
     and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) then
    if not exists (
      select 1 from public.workspace_members m
      where m.workspace_id = new.workspace_id and m.user_id = new.owner_id
    ) then
      raise exception 'The epic owner must be a member of this workspace.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists epics_enforce_integrity on public.epics;
create trigger epics_enforce_integrity
before insert or update on public.epics
for each row execute function public.enforce_epic_integrity();

alter table public.epics drop constraint if exists epics_title_length;
alter table public.epics
  add constraint epics_title_length check (char_length(btrim(title)) between 1 and 80);

alter table public.epics drop constraint if exists epics_description_length;
alter table public.epics
  add constraint epics_description_length check (description is null or char_length(description) <= 5000);

alter table public.epics drop constraint if exists epics_color_format;
alter table public.epics
  add constraint epics_color_format check (color is null or color ~ '^#[0-9a-f]{6}$');

-- ---------------------------------------------------------------------------
-- 2. Archived tickets keep their epic until they are restored
-- ---------------------------------------------------------------------------
create or replace function public.enforce_ticket_epic_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.epic_id is distinct from old.epic_id
     and old.archived_at is not null
     and new.archived_at is not null then
    raise exception 'Archived tickets cannot change epic. Restore the ticket first.';
  end if;
  return new;
end;
$$;

drop trigger if exists tickets_enforce_epic_change on public.tickets;
create trigger tickets_enforce_epic_change
before update on public.tickets
for each row execute function public.enforce_ticket_epic_change();

-- ---------------------------------------------------------------------------
-- 3. epic_progress (runs with the caller's RLS: members only see their own workspace)
-- ---------------------------------------------------------------------------
-- "Done" = the ticket sits in a stage marked is_done (Done by default). Every epic of the
-- workspace is returned, with zeros when it has no tickets. p_epic_id narrows it to one epic.
create or replace function public.epic_progress(
  p_workspace_id uuid,
  p_epic_id uuid default null
)
returns table (
  epic_id uuid,
  ticket_count int,
  done_count int,
  points_total int,
  points_done int
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    e.id,
    count(t.id)::int,
    (count(t.id) filter (where s.is_done))::int,
    coalesce(sum(t.points), 0)::int,
    coalesce(sum(t.points) filter (where s.is_done), 0)::int
  from public.epics e
  left join public.tickets t on t.epic_id = e.id and t.archived_at is null
  left join public.kanban_stages s on s.id = t.stage_id
  where e.workspace_id = p_workspace_id
    and (p_epic_id is null or e.id = p_epic_id)
  group by e.id;
$$;

-- ---------------------------------------------------------------------------
-- 4. attach_tickets_to_epic (runs with the caller's RLS)
-- ---------------------------------------------------------------------------
-- Returns how many tickets were newly attached. Tickets already in this epic are left alone.
create or replace function public.attach_tickets_to_epic(
  p_epic_id uuid,
  p_ticket_ids uuid[]
)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_epic public.epics;
  v_ids uuid[];
  v_found int;
  v_bad record;
  v_count int;
begin
  select * into v_epic from public.epics where id = p_epic_id;
  if not found then
    raise exception 'That epic was not found, or you cannot change it.';
  end if;
  if not public.can_edit_workspace(v_epic.workspace_id) then
    raise exception 'You have view-only access, so you cannot change epics.';
  end if;
  if v_epic.archived_at is not null then
    raise exception 'That epic is archived. Restore it before adding tickets.';
  end if;

  select coalesce(array_agg(distinct x), array[]::uuid[]) into v_ids
  from unnest(coalesce(p_ticket_ids, array[]::uuid[])) x;
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    raise exception 'Choose at least one ticket to add.';
  end if;
  if array_length(v_ids, 1) > 200 then
    raise exception 'Add at most 200 tickets at a time.';
  end if;

  select count(*) into v_found
  from public.tickets t
  where t.id = any (v_ids) and t.workspace_id = v_epic.workspace_id;
  if v_found <> array_length(v_ids, 1) then
    raise exception 'Some of those tickets were not found in this workspace.';
  end if;

  select t.number, t.archived_at into v_bad
  from public.tickets t
  where t.id = any (v_ids) and t.archived_at is not null
  order by t.number
  limit 1;
  if found then
    raise exception 'Ticket #% is archived. Restore it before adding it to an epic.', v_bad.number;
  end if;

  select t.number into v_bad
  from public.tickets t
  where t.id = any (v_ids) and t.epic_id is not null and t.epic_id <> p_epic_id
  order by t.number
  limit 1;
  if found then
    raise exception 'Ticket #% already belongs to another epic. A ticket can have only one epic, so remove it from there first.', v_bad.number;
  end if;

  update public.tickets t
  set epic_id = p_epic_id
  where t.id = any (v_ids) and t.epic_id is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function public.enforce_epic_integrity() from public, anon, authenticated;
revoke all on function public.enforce_ticket_epic_change() from public, anon, authenticated;

revoke all on function public.epic_progress(uuid, uuid) from public, anon;
grant execute on function public.epic_progress(uuid, uuid) to authenticated;
revoke all on function public.attach_tickets_to_epic(uuid, uuid[]) from public, anon;
grant execute on function public.attach_tickets_to_epic(uuid, uuid[]) to authenticated;
