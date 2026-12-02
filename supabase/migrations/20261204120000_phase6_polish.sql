-- Phase 6: polish & hardening (indexes, invite expiry job, RLS audit fixes).
--
-- Builds on Phases 0–5. Safe to run once in the Supabase SQL Editor. Re-running is
-- harmless (create index if not exists / create or replace / drop policy if exists).
--
-- 1. Index tuning for backlog, board, epics, comments and invite expiry scans.
-- 2. expire_pending_invites(): marks stale pending invites as expired (cron / service role).
-- 3. RLS audit: tighten comment UPDATE so admins may only soft-delete (not rewrite body);
--    document that helpers stay security definer and counters stay read-only for members.

-- ---------------------------------------------------------------------------
-- 1. Index tuning
-- ---------------------------------------------------------------------------
-- Open tickets by workspace (backlog default list / updated sort).
create index if not exists tickets_workspace_open_updated_idx
  on public.tickets (workspace_id, updated_at desc)
  where archived_at is null;

create index if not exists tickets_workspace_open_number_idx
  on public.tickets (workspace_id, number)
  where archived_at is null;

-- Board: open tickets in a sprint, ordered by position.
create index if not exists tickets_workspace_open_sprint_position_idx
  on public.tickets (workspace_id, sprint_id, stage_id, position)
  where archived_at is null;

-- Epics: open tickets under an epic; backlog add-list (no epic).
create index if not exists tickets_workspace_open_epic_idx
  on public.tickets (workspace_id, epic_id)
  where archived_at is null;

create index if not exists tickets_workspace_backlog_idx
  on public.tickets (workspace_id, number desc)
  where archived_at is null and sprint_id is null;

-- Archived filter on the backlog.
create index if not exists tickets_workspace_archived_at_idx
  on public.tickets (workspace_id, archived_at);

-- Pending invite expiry sweep.
create index if not exists invites_pending_expires_at_idx
  on public.invites (expires_at)
  where status = 'pending';

-- Live comments on a ticket.
create index if not exists comments_ticket_open_created_idx
  on public.comments (ticket_id, created_at)
  where deleted_at is null;

-- Open sprints / tags lists.
create index if not exists sprints_workspace_open_created_idx
  on public.sprints (workspace_id, status, created_at desc)
  where archived_at is null;

create index if not exists tags_workspace_open_name_idx
  on public.tags (workspace_id, name)
  where archived_at is null;

create index if not exists comment_mentions_mentioned_user_idx
  on public.comment_mentions (mentioned_user_id);

-- ---------------------------------------------------------------------------
-- 2. Invite expiry job (called by /api/cron/expire-invites with the service role)
-- ---------------------------------------------------------------------------
create or replace function public.expire_pending_invites()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.invites
  set status = 'expired'::public.invite_status
  where status = 'pending'::public.invite_status
    and expires_at <= now();
  get diagnostics v_count = row_count;
  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.expire_pending_invites() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.expire_pending_invites() to service_role;
  end if;
end $$;

comment on function public.expire_pending_invites() is
  'Marks pending invites past expires_at as expired. Call via service role / cron only.';

-- ---------------------------------------------------------------------------
-- 3. RLS audit fix: admins soft-delete comments; only the author may change body
-- ---------------------------------------------------------------------------
-- Phase 0 allowed any update for author OR admin. Phase 3's trigger already blocked
-- admin body rewrites; this policy makes the same rule hold at RLS time (defence in depth).
drop policy if exists comments_update_author on public.comments;
drop policy if exists comments_update_author_or_admin_soft_delete on public.comments;

create policy comments_update_author_or_admin_soft_delete
  on public.comments for update
  to authenticated
  using (
    author_id = auth.uid()
    or public.is_workspace_admin(workspace_id)
  )
  with check (
    author_id = auth.uid()
    or (
      public.is_workspace_admin(workspace_id)
      and deleted_at is not null
    )
  );

-- ---------------------------------------------------------------------------
-- 4. RLS audit notes (no behaviour change — grants already match the plan)
-- ---------------------------------------------------------------------------
-- profiles: select self/peers; update self; insert via trigger only (no insert grant).
-- workspaces / members / invites / stages: as Phase 0–2 (admin manage, members read).
-- sprints / epics / tags / tickets: members read; edit+ write; admin hard-delete.
-- comments: members insert (view+); author update body; author/admin soft-delete.
-- ticket_tags / comment_mentions: scoped through parent ticket/comment workspace.
-- workspace_ticket_counters: select for members only (writes via security definer).
-- workspace_links: either-side member read; either-side admin manage (no UI in v1).
-- expire_pending_invites: not granted to authenticated/anon (service_role / superuser).
