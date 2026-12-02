-- Many assignees per ticket (optional). Safe to re-run.
-- Tickets may enter planned/active sprints with zero assignees.

-- ---------------------------------------------------------------------------
-- 1. ticket_assignees junction
-- ---------------------------------------------------------------------------
create table if not exists public.ticket_assignees (
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (ticket_id, user_id)
);

create index if not exists ticket_assignees_user_id_idx
  on public.ticket_assignees (user_id);

alter table public.ticket_assignees enable row level security;

drop policy if exists ticket_assignees_select_members on public.ticket_assignees;
create policy ticket_assignees_select_members
  on public.ticket_assignees for select
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_assignees.ticket_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

drop policy if exists ticket_assignees_insert_edit on public.ticket_assignees;
create policy ticket_assignees_insert_edit
  on public.ticket_assignees for insert
  to authenticated
  with check (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_assignees.ticket_id
        and public.can_edit_workspace(t.workspace_id)
    )
  );

drop policy if exists ticket_assignees_delete_edit on public.ticket_assignees;
create policy ticket_assignees_delete_edit
  on public.ticket_assignees for delete
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_assignees.ticket_id
        and public.can_edit_workspace(t.workspace_id)
    )
  );

grant select, insert, delete on public.ticket_assignees to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Integrity: assignee must be a workspace member; workspace not archived
-- ---------------------------------------------------------------------------
create or replace function public.enforce_ticket_assignee_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace_id uuid;
  v_archived timestamptz;
begin
  select t.workspace_id into v_workspace_id from public.tickets t where t.id = new.ticket_id;
  if v_workspace_id is null then
    raise exception 'That ticket was not found.';
  end if;

  select w.archived_at into v_archived from public.workspaces w where w.id = v_workspace_id;
  if v_archived is not null then
    raise exception 'This workspace is archived, so tickets are read-only.';
  end if;

  if not exists (
    select 1 from public.workspace_members m
    where m.workspace_id = v_workspace_id and m.user_id = new.user_id
  ) then
    raise exception 'The assignee must be a member of this workspace.';
  end if;

  return new;
end;
$$;

drop trigger if exists ticket_assignees_enforce_integrity on public.ticket_assignees;
create trigger ticket_assignees_enforce_integrity
before insert on public.ticket_assignees
for each row execute function public.enforce_ticket_assignee_integrity();

revoke all on function public.enforce_ticket_assignee_integrity() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Backfill from legacy tickets.assignee_id (keep column; app stops writing it)
-- ---------------------------------------------------------------------------
insert into public.ticket_assignees (ticket_id, user_id)
select t.id, t.assignee_id
from public.tickets t
where t.assignee_id is not null
on conflict do nothing;
