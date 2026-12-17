-- Comments: replies, edits, emoji reactions, and room for formatted text plus images.
-- Safe to run more than once.

alter table public.comments
  add column if not exists parent_id uuid references public.comments (id) on delete cascade;

alter table public.comments
  add column if not exists edited_at timestamptz;

create index if not exists comments_parent_id_idx
  on public.comments (parent_id)
  where parent_id is not null;

-- Formatting and images need the same stored size as ticket descriptions.
-- Visible writing is not capped at the old 5,000-character comment limit.
alter table public.comments drop constraint if exists comments_body_length;
alter table public.comments
  add constraint comments_body_length check (
    char_length(btrim(body)) >= 1
    and char_length(body) <= 200000
  );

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
    if new.parent_id is not null and not exists (
      select 1 from public.comments parent
      where parent.id = new.parent_id
        and parent.ticket_id = new.ticket_id
        and parent.workspace_id = new.workspace_id
        and parent.deleted_at is null
    ) then
      raise exception 'Replies must stay on the same ticket.';
    end if;
    select w.archived_at into v_archived from public.workspaces w where w.id = new.workspace_id;
    if v_archived is not null then
      raise exception 'This workspace is archived, so comments are read-only.';
    end if;
    return new;
  end if;

  if new.workspace_id <> old.workspace_id
     or new.ticket_id <> old.ticket_id
     or new.author_id <> old.author_id
     or new.created_at <> old.created_at
     or new.parent_id is distinct from old.parent_id then
    raise exception 'A comment''s ticket and author cannot be changed.';
  end if;

  if auth.uid() is not null and auth.uid() <> old.author_id and new.body <> old.body then
    raise exception 'Only the author can edit a comment.';
  end if;

  if new.body is distinct from old.body and new.deleted_at is null then
    new.edited_at = now();
  end if;

  select w.archived_at into v_archived from public.workspaces w where w.id = new.workspace_id;
  if v_archived is not null then
    raise exception 'This workspace is archived, so comments are read-only.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_comment_integrity() from public, anon, authenticated;

drop function if exists public.post_comment(uuid, uuid, text, uuid[]);

create or replace function public.post_comment(
  p_workspace_id uuid,
  p_ticket_id uuid,
  p_body text,
  p_mentioned uuid[] default '{}',
  p_parent_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.comments (workspace_id, ticket_id, author_id, body, parent_id)
  values (p_workspace_id, p_ticket_id, auth.uid(), p_body, p_parent_id)
  returning id into v_id;

  insert into public.comment_mentions (comment_id, mentioned_user_id)
  select v_id, u
  from (select distinct unnest(coalesce(p_mentioned, '{}'::uuid[])) as u) mentioned
  where u <> auth.uid();

  return v_id;
end;
$$;

revoke all on function public.post_comment(uuid, uuid, text, uuid[], uuid) from public, anon;
grant execute on function public.post_comment(uuid, uuid, text, uuid[], uuid) to authenticated;

create or replace function public.update_comment(
  p_comment_id uuid,
  p_body text,
  p_mentioned uuid[] default '{}'
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.comments
  set body = p_body
  where id = p_comment_id
    and author_id = auth.uid()
    and deleted_at is null;

  if not found then
    raise exception 'Only the author can edit a comment.';
  end if;

  delete from public.comment_mentions where comment_id = p_comment_id;

  insert into public.comment_mentions (comment_id, mentioned_user_id)
  select p_comment_id, u
  from (select distinct unnest(coalesce(p_mentioned, '{}'::uuid[])) as u) mentioned
  where u <> auth.uid();
end;
$$;

revoke all on function public.update_comment(uuid, text, uuid[]) from public, anon;
grant execute on function public.update_comment(uuid, text, uuid[]) to authenticated;

create table if not exists public.comment_reactions (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id, emoji),
  constraint comment_reactions_emoji_allowed check (
    emoji in ('👍', '❤️', '🎉', '😄', '👀', '✅', '🚀', '🙌')
  )
);

create index if not exists comment_reactions_user_id_idx
  on public.comment_reactions (user_id, comment_id);

alter table public.comment_reactions enable row level security;

drop policy if exists comment_reactions_select_members on public.comment_reactions;
create policy comment_reactions_select_members
  on public.comment_reactions for select
  to authenticated
  using (
    exists (
      select 1 from public.comments c
      where c.id = comment_reactions.comment_id
        and public.is_workspace_member(c.workspace_id)
    )
  );

drop policy if exists comment_reactions_insert_own on public.comment_reactions;
create policy comment_reactions_insert_own
  on public.comment_reactions for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.comments c
      where c.id = comment_reactions.comment_id
        and c.deleted_at is null
        and public.is_workspace_member(c.workspace_id)
    )
  );

drop policy if exists comment_reactions_delete_own on public.comment_reactions;
create policy comment_reactions_delete_own
  on public.comment_reactions for delete
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.comment_reactions from anon;
grant select, insert, delete on public.comment_reactions to authenticated;
revoke update, truncate, references, trigger on table public.comment_reactions from authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, delete on public.comment_reactions to service_role;
  end if;
end $$;

-- Images pasted into a comment stay in the comment. They are not added to the ticket image column.
alter table public.ticket_attachments
  add column if not exists in_gallery boolean not null default true;
