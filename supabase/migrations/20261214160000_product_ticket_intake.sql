-- Product ticket intake: public submissions land in the unassigned backlog,
-- with attachments, addendums, upvotes, subscribers, and status notifications.
--
-- Public writes go through the server with the service role. anon has no
-- table access. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Ticket columns
-- ---------------------------------------------------------------------------
alter table public.tickets
  add column if not exists source text not null default 'app';

alter table public.tickets
  add column if not exists submitter_name text;

alter table public.tickets
  add column if not exists submitter_email text;

alter table public.tickets
  add column if not exists reviewed_at timestamptz;

alter table public.tickets
  add column if not exists request_count integer not null default 0;

alter table public.tickets drop constraint if exists tickets_source_check;
alter table public.tickets
  add constraint tickets_source_check check (source in ('app', 'intake'));

alter table public.tickets drop constraint if exists tickets_request_count_check;
alter table public.tickets
  add constraint tickets_request_count_check check (request_count >= 0);

alter table public.tickets drop constraint if exists tickets_submitter_name_length;
alter table public.tickets
  add constraint tickets_submitter_name_length
  check (submitter_name is null or char_length(btrim(submitter_name)) between 1 and 80);

alter table public.tickets drop constraint if exists tickets_submitter_email_length;
alter table public.tickets
  add constraint tickets_submitter_email_length
  check (submitter_email is null or char_length(submitter_email) between 3 and 254);

alter table public.tickets drop constraint if exists tickets_description_length;
alter table public.tickets
  add constraint tickets_description_length
  check (description is null or char_length(description) <= 40000);

create index if not exists tickets_intake_review_idx
  on public.tickets (workspace_id, source, reviewed_at)
  where source = 'intake';

-- ---------------------------------------------------------------------------
-- Attachments, addendums, upvotes, subscribers
-- ---------------------------------------------------------------------------
create table if not exists public.ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  byte_size integer not null,
  created_at timestamptz not null default now(),
  constraint ticket_attachments_size_check check (byte_size > 0 and byte_size <= 10485760),
  constraint ticket_attachments_name_length check (char_length(btrim(file_name)) between 1 and 200)
);

create index if not exists ticket_attachments_ticket_id_idx
  on public.ticket_attachments (ticket_id);

create table if not exists public.ticket_addendums (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  submitter_name text not null,
  submitter_email text not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint ticket_addendums_name_length check (char_length(btrim(submitter_name)) between 1 and 80),
  constraint ticket_addendums_email_length check (char_length(submitter_email) between 3 and 254),
  constraint ticket_addendums_body_length check (char_length(btrim(body)) between 1 and 5000)
);

create index if not exists ticket_addendums_ticket_id_idx
  on public.ticket_addendums (ticket_id);

create table if not exists public.ticket_upvotes (
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (ticket_id, email),
  constraint ticket_upvotes_email_length check (char_length(email) between 3 and 254)
);

create table if not exists public.ticket_subscribers (
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (ticket_id, email),
  constraint ticket_subscribers_email_length check (char_length(email) between 3 and 254)
);

create table if not exists public.ticket_notification_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  event_type text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint ticket_notification_events_type_check check (event_type in ('active_sprint', 'done'))
);

create index if not exists ticket_notification_events_pending_idx
  on public.ticket_notification_events (created_at)
  where sent_at is null;

create index if not exists ticket_notification_events_ticket_id_idx
  on public.ticket_notification_events (ticket_id);

create table if not exists public.ticket_notification_deliveries (
  event_id uuid not null references public.ticket_notification_events (id) on delete cascade,
  email text not null,
  status text not null default 'queued',
  detail text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, email),
  constraint ticket_notification_deliveries_status_check
    check (status in ('queued', 'sent', 'failed'))
);

-- ---------------------------------------------------------------------------
-- RLS: members of the ticket workspace may read intake records.
-- Writes stay on the service role (no insert/update/delete policies).
-- ---------------------------------------------------------------------------
alter table public.ticket_attachments enable row level security;
alter table public.ticket_addendums enable row level security;
alter table public.ticket_upvotes enable row level security;
alter table public.ticket_subscribers enable row level security;
alter table public.ticket_notification_events enable row level security;
alter table public.ticket_notification_deliveries enable row level security;

drop policy if exists ticket_attachments_select_members on public.ticket_attachments;
create policy ticket_attachments_select_members
  on public.ticket_attachments for select
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_attachments.ticket_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

drop policy if exists ticket_addendums_select_members on public.ticket_addendums;
create policy ticket_addendums_select_members
  on public.ticket_addendums for select
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_addendums.ticket_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

drop policy if exists ticket_upvotes_select_members on public.ticket_upvotes;
create policy ticket_upvotes_select_members
  on public.ticket_upvotes for select
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_upvotes.ticket_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

drop policy if exists ticket_subscribers_select_members on public.ticket_subscribers;
create policy ticket_subscribers_select_members
  on public.ticket_subscribers for select
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_subscribers.ticket_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

revoke all on public.ticket_attachments from anon, authenticated;
revoke all on public.ticket_addendums from anon, authenticated;
revoke all on public.ticket_upvotes from anon, authenticated;
revoke all on public.ticket_subscribers from anon, authenticated;
revoke all on public.ticket_notification_events from anon, authenticated;
revoke all on public.ticket_notification_deliveries from anon, authenticated;

grant select on public.ticket_attachments to authenticated;
grant select on public.ticket_addendums to authenticated;
grant select on public.ticket_upvotes to authenticated;
grant select on public.ticket_subscribers to authenticated;

grant select, insert, update, delete on public.ticket_attachments to service_role;
grant select, insert, update, delete on public.ticket_addendums to service_role;
grant select, insert, update, delete on public.ticket_upvotes to service_role;
grant select, insert, update, delete on public.ticket_subscribers to service_role;
grant select, insert, update, delete on public.ticket_notification_events to service_role;
grant select, insert, update, delete on public.ticket_notification_deliveries to service_role;
grant select, insert, update, delete on public.tickets to service_role;
grant select on public.workspaces to service_role;
grant select on public.epics to service_role;
grant select on public.kanban_stages to service_role;
grant select on public.sprints to service_role;
grant select on public.ticket_assignees to service_role;

-- ---------------------------------------------------------------------------
-- Mark intake tickets reviewed when a signed-in team member changes them.
-- Service-role public updates have no auth.uid(), so addendums stay unreviewed.
-- ---------------------------------------------------------------------------
create or replace function public.mark_intake_ticket_reviewed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and old.source = 'intake'
     and old.reviewed_at is null
     and new.reviewed_at is null then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists tickets_mark_intake_reviewed on public.tickets;
create trigger tickets_mark_intake_reviewed
before update on public.tickets
for each row execute function public.mark_intake_ticket_reviewed();

create or replace function public.mark_intake_ticket_reviewed_from_child()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket_id uuid;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  v_ticket_id := coalesce(new.ticket_id, old.ticket_id);
  update public.tickets
    set reviewed_at = now()
    where id = v_ticket_id
      and source = 'intake'
      and reviewed_at is null;
  return coalesce(new, old);
end;
$$;

drop trigger if exists ticket_assignees_mark_intake_reviewed on public.ticket_assignees;
create trigger ticket_assignees_mark_intake_reviewed
after insert or delete on public.ticket_assignees
for each row execute function public.mark_intake_ticket_reviewed_from_child();

revoke all on function public.mark_intake_ticket_reviewed() from public, anon, authenticated;
revoke all on function public.mark_intake_ticket_reviewed_from_child() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Queue status notifications
-- ---------------------------------------------------------------------------
create or replace function public.queue_ticket_notification(
  p_ticket_id uuid,
  p_event_type text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.ticket_subscribers s where s.ticket_id = p_ticket_id
  ) then
    return;
  end if;
  insert into public.ticket_notification_events (ticket_id, event_type)
  values (p_ticket_id, p_event_type);
end;
$$;

create or replace function public.tickets_queue_status_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status public.sprint_status;
  v_was_done boolean;
  v_is_done boolean;
begin
  if new.sprint_id is not null
     and new.sprint_id is distinct from old.sprint_id then
    select s.status into v_status
    from public.sprints s
    where s.id = new.sprint_id;
    if v_status = 'active' then
      perform public.queue_ticket_notification(new.id, 'active_sprint');
    end if;
  end if;

  if new.stage_id is distinct from old.stage_id then
    select coalesce(s.is_done, false) into v_was_done
    from public.kanban_stages s
    where s.id = old.stage_id;
    select coalesce(s.is_done, false) into v_is_done
    from public.kanban_stages s
    where s.id = new.stage_id;
    if v_is_done and not coalesce(v_was_done, false) then
      perform public.queue_ticket_notification(new.id, 'done');
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tickets_queue_status_notifications on public.tickets;
create trigger tickets_queue_status_notifications
after update of sprint_id, stage_id on public.tickets
for each row execute function public.tickets_queue_status_notifications();

create or replace function public.sprints_queue_active_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket uuid;
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    for v_ticket in
      select t.id from public.tickets t
      where t.sprint_id = new.id and t.archived_at is null
    loop
      perform public.queue_ticket_notification(v_ticket, 'active_sprint');
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists sprints_queue_active_notifications on public.sprints;
create trigger sprints_queue_active_notifications
after update of status on public.sprints
for each row execute function public.sprints_queue_active_notifications();

revoke all on function public.queue_ticket_notification(uuid, text) from public, anon, authenticated;
revoke all on function public.tickets_queue_status_notifications() from public, anon, authenticated;
revoke all on function public.sprints_queue_active_notifications() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Private attachment bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ticket-attachments',
  'ticket-attachments',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
