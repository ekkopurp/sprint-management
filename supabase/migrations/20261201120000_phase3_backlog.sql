-- Phase 3: backlog (tickets, tags, comments + @mentions).
--
-- Builds on Phase 0 (tables + RLS) and Phase 2. Phase 0 already lets `edit`+ write tickets/tags
-- and lets any member (`view`+) write comments. This migration adds the guard rails the
-- screens rely on, so they hold even if someone calls the database directly:
--   1. Tickets can only point at a stage / sprint / epic / assignee from the SAME workspace.
--   2. Tickets and comments are read-only while their workspace is archived.
--   3. A ticket's workspace, number and reporter never change after creation.
--   4. A ticket tag must belong to the same workspace as the ticket.
--   5. Comments: fixed workspace/ticket/author; only the author edits the text (admins can
--      only soft-delete); @mentioned people must be workspace members.
--   6. `post_comment` saves a comment and its mentions in one step (all or nothing).
--   7. Length limits on titles, descriptions and comments.
--
-- Safe to run once in the Supabase SQL Editor. Re-running is harmless
-- (create or replace / drop ... if exists).

-- ---------------------------------------------------------------------------
-- 1-3. Ticket integrity
-- ---------------------------------------------------------------------------
create or replace function public.enforce_ticket_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_archived timestamptz;
  v_status public.sprint_status;
  v_sprint_archived timestamptz;
  v_epic_archived timestamptz;
begin
  select w.archived_at into v_archived
  from public.workspaces w
  where w.id = new.workspace_id;
  if v_archived is not null then
    raise exception 'This workspace is archived, so tickets are read-only.';
  end if;

  if tg_op = 'UPDATE' then
    if new.workspace_id <> old.workspace_id then
      raise exception 'A ticket cannot move to another workspace.';
    end if;
    if new.number <> old.number then
      raise exception 'A ticket number cannot be changed.';
    end if;
    new.reporter_id := old.reporter_id;
  else
    -- Reporter is always the person creating the ticket (when a user is signed in).
    new.reporter_id := coalesce(auth.uid(), new.reporter_id);
  end if;

  if not exists (
    select 1 from public.kanban_stages s
    where s.id = new.stage_id and s.workspace_id = new.workspace_id
  ) then
    raise exception 'That stage does not belong to this workspace.';
  end if;

  if new.sprint_id is not null
     and (tg_op = 'INSERT' or new.sprint_id is distinct from old.sprint_id) then
    select s.status, s.archived_at into v_status, v_sprint_archived
    from public.sprints s
    where s.id = new.sprint_id and s.workspace_id = new.workspace_id;
    if not found then
      raise exception 'That sprint does not belong to this workspace.';
    end if;
    if v_sprint_archived is not null or v_status = 'completed' then
      raise exception 'Tickets can only be added to planned or active sprints.';
    end if;
  end if;

  if new.epic_id is not null
     and (tg_op = 'INSERT' or new.epic_id is distinct from old.epic_id) then
    select e.archived_at into v_epic_archived
    from public.epics e
    where e.id = new.epic_id and e.workspace_id = new.workspace_id;
    if not found then
      raise exception 'That epic does not belong to this workspace.';
    end if;
    if v_epic_archived is not null then
      raise exception 'That epic is archived.';
    end if;
  end if;

  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    if not exists (
      select 1 from public.workspace_members m
      where m.workspace_id = new.workspace_id and m.user_id = new.assignee_id
    ) then
      raise exception 'The assignee must be a member of this workspace.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tickets_enforce_integrity on public.tickets;
create trigger tickets_enforce_integrity
before insert or update on public.tickets
for each row execute function public.enforce_ticket_integrity();

-- ---------------------------------------------------------------------------
-- 4. Ticket tags must match the ticket's workspace
-- ---------------------------------------------------------------------------
create or replace function public.enforce_ticket_tag_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket_ws uuid;
  v_archived timestamptz;
begin
  select t.workspace_id into v_ticket_ws from public.tickets t where t.id = new.ticket_id;
  if v_ticket_ws is null
     or not exists (
       select 1 from public.tags g
       where g.id = new.tag_id and g.workspace_id = v_ticket_ws
     ) then
    raise exception 'That tag does not belong to this ticket''s workspace.';
  end if;

  select w.archived_at into v_archived from public.workspaces w where w.id = v_ticket_ws;
  if v_archived is not null then
    raise exception 'This workspace is archived, so tickets are read-only.';
  end if;
  return new;
end;
$$;

drop trigger if exists ticket_tags_enforce_integrity on public.ticket_tags;
create trigger ticket_tags_enforce_integrity
before insert on public.ticket_tags
for each row execute function public.enforce_ticket_tag_integrity();

-- ---------------------------------------------------------------------------
-- 5. Comments
-- ---------------------------------------------------------------------------
create or replace function public.enforce_comment_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_archived timestamptz;
begin
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.tickets t
      where t.id = new.ticket_id and t.workspace_id = new.workspace_id
    ) then
      raise exception 'That ticket does not belong to this workspace.';
    end if;
    select w.archived_at into v_archived from public.workspaces w where w.id = new.workspace_id;
    if v_archived is not null then
      raise exception 'This workspace is archived, so comments are read-only.';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.workspace_id <> old.workspace_id
     or new.ticket_id <> old.ticket_id
     or new.author_id <> old.author_id
     or new.created_at <> old.created_at then
    raise exception 'A comment''s ticket and author cannot be changed.';
  end if;

  -- Admins (who are not the author) may only soft-delete; they cannot rewrite someone's words.
  if auth.uid() is not null and auth.uid() <> old.author_id and new.body <> old.body then
    raise exception 'Only the author can edit a comment.';
  end if;

  select w.archived_at into v_archived from public.workspaces w where w.id = new.workspace_id;
  if v_archived is not null then
    raise exception 'This workspace is archived, so comments are read-only.';
  end if;
  return new;
end;
$$;

drop trigger if exists comments_enforce_integrity on public.comments;
create trigger comments_enforce_integrity
before insert or update on public.comments
for each row execute function public.enforce_comment_integrity();

create or replace function public.enforce_comment_mention_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.comments c
    join public.workspace_members m
      on m.workspace_id = c.workspace_id and m.user_id = new.mentioned_user_id
    where c.id = new.comment_id
  ) then
    raise exception 'Only members of this workspace can be mentioned.';
  end if;
  return new;
end;
$$;

drop trigger if exists comment_mentions_enforce_integrity on public.comment_mentions;
create trigger comment_mentions_enforce_integrity
before insert on public.comment_mentions
for each row execute function public.enforce_comment_mention_integrity();

-- ---------------------------------------------------------------------------
-- 6. post_comment: comment + mentions in one transaction (runs with the caller's RLS)
-- ---------------------------------------------------------------------------
create or replace function public.post_comment(
  p_workspace_id uuid,
  p_ticket_id uuid,
  p_body text,
  p_mentioned uuid[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.comments (workspace_id, ticket_id, author_id, body)
  values (p_workspace_id, p_ticket_id, auth.uid(), p_body)
  returning id into v_id;

  insert into public.comment_mentions (comment_id, mentioned_user_id)
  select v_id, u
  from (select distinct unnest(coalesce(p_mentioned, '{}'::uuid[])) as u) mentioned
  where u <> auth.uid();

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Length limits (defence in depth; the screens enforce the same limits)
-- ---------------------------------------------------------------------------
alter table public.tickets drop constraint if exists tickets_title_length;
alter table public.tickets
  add constraint tickets_title_length check (char_length(btrim(title)) between 1 and 200);

alter table public.tickets drop constraint if exists tickets_description_length;
alter table public.tickets
  add constraint tickets_description_length check (description is null or char_length(description) <= 20000);

alter table public.comments drop constraint if exists comments_body_length;
alter table public.comments
  add constraint comments_body_length check (char_length(btrim(body)) between 1 and 5000);

alter table public.tags drop constraint if exists tags_name_length;
alter table public.tags
  add constraint tags_name_length check (char_length(btrim(name)) between 1 and 30);

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function public.enforce_ticket_integrity() from public, anon, authenticated;
revoke all on function public.enforce_ticket_tag_integrity() from public, anon, authenticated;
revoke all on function public.enforce_comment_integrity() from public, anon, authenticated;
revoke all on function public.enforce_comment_mention_integrity() from public, anon, authenticated;
revoke all on function public.post_comment(uuid, uuid, text, uuid[]) from public, anon;
grant execute on function public.post_comment(uuid, uuid, text, uuid[]) to authenticated;
