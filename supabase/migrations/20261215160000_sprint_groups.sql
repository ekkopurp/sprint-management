-- Sprint Groups: workspace labels used to filter the backlog and sprint board.
-- A ticket may belong to several groups. Groups do not change who can see or edit a ticket.
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. Groups
-- ---------------------------------------------------------------------------
create table if not exists public.sprint_groups (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sprint_groups_name_length check (char_length(btrim(name)) between 1 and 40)
);

comment on table public.sprint_groups is
  'Named sub-team labels for a workspace. Used only to filter tickets.';

create unique index if not exists sprint_groups_workspace_lower_name_unique
  on public.sprint_groups (workspace_id, lower(name));

create index if not exists sprint_groups_workspace_open_name_idx
  on public.sprint_groups (workspace_id, name)
  where archived_at is null;

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'sprint_groups_set_updated_at'
  ) then
    create trigger sprint_groups_set_updated_at
    before update on public.sprint_groups
    for each row execute function public.set_updated_at();
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Ticket membership (many groups per ticket)
-- ---------------------------------------------------------------------------
create table if not exists public.ticket_sprint_groups (
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  sprint_group_id uuid not null references public.sprint_groups (id) on delete cascade,
  primary key (ticket_id, sprint_group_id)
);

comment on table public.ticket_sprint_groups is
  'Which sprint groups a ticket belongs to. Filtering only; not an access control.';

create index if not exists ticket_sprint_groups_group_id_idx
  on public.ticket_sprint_groups (sprint_group_id);

-- A group must live in the same workspace as the ticket.
create or replace function public.enforce_ticket_sprint_group_integrity()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_ticket_ws uuid;
  v_archived timestamptz;
begin
  select t.workspace_id into v_ticket_ws from public.tickets t where t.id = new.ticket_id;
  if v_ticket_ws is null
     or not exists (
       select 1 from public.sprint_groups g
       where g.id = new.sprint_group_id and g.workspace_id = v_ticket_ws
     ) then
    raise exception 'That sprint group does not belong to this ticket''s workspace.';
  end if;

  select w.archived_at into v_archived from public.workspaces w where w.id = v_ticket_ws;
  if v_archived is not null then
    raise exception 'This workspace is archived, so tickets are read-only.';
  end if;
  return new;
end;
$$;

drop trigger if exists ticket_sprint_groups_enforce_integrity on public.ticket_sprint_groups;
create trigger ticket_sprint_groups_enforce_integrity
before insert on public.ticket_sprint_groups
for each row execute function public.enforce_ticket_sprint_group_integrity();

revoke all on function public.enforce_ticket_sprint_group_integrity() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. RLS: members read; editors assign; admins (and super admins) manage names
-- ---------------------------------------------------------------------------
alter table public.sprint_groups enable row level security;
alter table public.ticket_sprint_groups enable row level security;

drop policy if exists sprint_groups_select_members on public.sprint_groups;
create policy sprint_groups_select_members
  on public.sprint_groups for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists sprint_groups_insert_admin on public.sprint_groups;
create policy sprint_groups_insert_admin
  on public.sprint_groups for insert
  to authenticated
  with check (public.is_workspace_admin(workspace_id));

drop policy if exists sprint_groups_update_admin on public.sprint_groups;
create policy sprint_groups_update_admin
  on public.sprint_groups for update
  to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

drop policy if exists sprint_groups_delete_admin on public.sprint_groups;
create policy sprint_groups_delete_admin
  on public.sprint_groups for delete
  to authenticated
  using (public.is_workspace_admin(workspace_id));

drop policy if exists ticket_sprint_groups_select_members on public.ticket_sprint_groups;
create policy ticket_sprint_groups_select_members
  on public.ticket_sprint_groups for select
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_sprint_groups.ticket_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

drop policy if exists ticket_sprint_groups_insert_edit on public.ticket_sprint_groups;
create policy ticket_sprint_groups_insert_edit
  on public.ticket_sprint_groups for insert
  to authenticated
  with check (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_sprint_groups.ticket_id
        and public.can_edit_workspace(t.workspace_id)
    )
  );

drop policy if exists ticket_sprint_groups_delete_edit on public.ticket_sprint_groups;
create policy ticket_sprint_groups_delete_edit
  on public.ticket_sprint_groups for delete
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_sprint_groups.ticket_id
        and public.can_edit_workspace(t.workspace_id)
    )
  );

grant select, insert, update, delete on public.sprint_groups to authenticated;
grant select, insert, delete on public.ticket_sprint_groups to authenticated;

notify pgrst, 'reload schema';
