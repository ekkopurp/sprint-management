-- Phase 2: workspace invites (accept flow) + last-admin protection.
--
-- Builds on 20261119200000_phase0_foundation.sql. Adds only what Phase 0 lacked:
--   1. Block removing / demoting the last admin of a workspace.
--   2. SECURITY DEFINER functions so an invited user (who is not yet a member and
--      cannot read the invites table under RLS) can preview and accept an invite.
--
-- Safe to run once in the Supabase SQL Editor. Re-running is harmless
-- (create or replace / drop trigger if exists).

-- ---------------------------------------------------------------------------
-- 1. Last-admin protection
-- ---------------------------------------------------------------------------
create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role <> 'admin' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  -- Role stays admin: nothing to protect.
  if tg_op = 'UPDATE' and new.role = 'admin' then
    return new;
  end if;

  -- Deleting a whole workspace cascades to its members; allow that.
  if tg_op = 'DELETE'
     and not exists (select 1 from public.workspaces w where w.id = old.workspace_id) then
    return old;
  end if;

  -- Lock the other admin rows so two admins cannot demote each other at once.
  perform 1
  from public.workspace_members m
  where m.workspace_id = old.workspace_id
    and m.role = 'admin'
    and m.id <> old.id
  for update;

  if not found then
    raise exception 'A workspace must keep at least one admin.'
      using errcode = 'P0001';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists workspace_members_prevent_last_admin on public.workspace_members;
create trigger workspace_members_prevent_last_admin
before update of role or delete on public.workspace_members
for each row execute function public.prevent_last_admin_removal();

-- ---------------------------------------------------------------------------
-- 2. Invite helpers
--    The app stores sha256(token) as hex in invites.token_hash and emails/shows
--    the raw token once. These functions hash the raw token the same way.
-- ---------------------------------------------------------------------------
create or replace function public.hash_invite_token(p_token text)
returns text
language sql
immutable
set search_path = public
as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

-- Email of the signed-in user (from the JWT, falling back to profiles).
create or replace function public.current_user_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(coalesce(
    nullif(auth.jwt() ->> 'email', ''),
    (select p.email from public.profiles p where p.id = auth.uid())
  ));
$$;

-- Effective status: a pending invite past expires_at is reported as 'expired'.
create or replace function public.invite_effective_status(p_invite public.invites)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when p_invite.status = 'pending' and p_invite.expires_at <= now() then 'expired'
    else p_invite.status::text
  end;
$$;

-- ---------------------------------------------------------------------------
-- 3. preview_invite(token): what the /invite/[token] page shows after sign-in
-- ---------------------------------------------------------------------------
create or replace function public.preview_invite(p_token text)
returns table (
  invite_id uuid,
  workspace_name text,
  workspace_slug text,
  workspace_archived boolean,
  role public.workspace_role,
  invited_email text,
  status text,
  expires_at timestamptz,
  email_matches boolean,
  already_member boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    i.id,
    w.name,
    w.slug,
    (w.archived_at is not null),
    i.role,
    i.email,
    public.invite_effective_status(i),
    i.expires_at,
    (lower(i.email) = public.current_user_email()),
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = i.workspace_id and m.user_id = auth.uid()
    )
  from public.invites i
  join public.workspaces w on w.id = i.workspace_id
  where i.token_hash = public.hash_invite_token(p_token)
    and auth.uid() is not null
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- 4. Shared accept logic (not callable directly by clients)
-- ---------------------------------------------------------------------------
create or replace function public.accept_invite_row(p_invite_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.invites%rowtype;
  v_ws public.workspaces%rowtype;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  select * into v_invite from public.invites where id = p_invite_id for update;
  if not found then
    raise exception 'invite_not_found' using errcode = 'P0001';
  end if;

  if v_invite.status = 'accepted' then
    raise exception 'invite_already_used' using errcode = 'P0001';
  elsif v_invite.status = 'revoked' then
    raise exception 'invite_revoked' using errcode = 'P0001';
  elsif v_invite.status = 'expired' or v_invite.expires_at <= now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;

  if lower(v_invite.email) <> public.current_user_email() then
    raise exception 'invite_email_mismatch' using errcode = 'P0001';
  end if;

  select * into v_ws from public.workspaces where id = v_invite.workspace_id;
  if v_ws.archived_at is not null then
    raise exception 'workspace_archived' using errcode = 'P0001';
  end if;

  -- Already a member: keep the existing role (never downgrade by accepting).
  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, v_user, v_invite.role)
  on conflict (workspace_id, user_id) do nothing;

  update public.invites
  set status = 'accepted', accepted_at = now()
  where id = v_invite.id;

  return v_ws.slug;
end;
$$;

create or replace function public.accept_invite(p_token text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select i.id into v_id
  from public.invites i
  where i.token_hash = public.hash_invite_token(p_token)
  limit 1;

  if v_id is null then
    raise exception 'invite_not_found' using errcode = 'P0001';
  end if;

  return public.accept_invite_row(v_id);
end;
$$;

create or replace function public.accept_invite_by_id(p_invite_id uuid)
returns text
language sql
security definer
set search_path = public
as $$
  select public.accept_invite_row(p_invite_id);
$$;

-- ---------------------------------------------------------------------------
-- 5. list_my_pending_invites(): pending invites addressed to my email
--    (several workspaces at once is allowed). Shown on onboarding.
-- ---------------------------------------------------------------------------
create or replace function public.list_my_pending_invites()
returns table (
  invite_id uuid,
  workspace_name text,
  workspace_slug text,
  role public.workspace_role,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, w.name, w.slug, i.role, i.expires_at
  from public.invites i
  join public.workspaces w on w.id = i.workspace_id
  where auth.uid() is not null
    and i.status = 'pending'
    and i.expires_at > now()
    and w.archived_at is null
    and lower(i.email) = public.current_user_email()
    and not exists (
      select 1 from public.workspace_members m
      where m.workspace_id = i.workspace_id and m.user_id = auth.uid()
    )
  order by i.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- 6. Grants: signed-in users only (never anon / public)
-- ---------------------------------------------------------------------------
revoke all on function public.prevent_last_admin_removal() from public, anon, authenticated;
revoke all on function public.hash_invite_token(text) from public, anon, authenticated;
revoke all on function public.current_user_email() from public, anon;
revoke all on function public.invite_effective_status(public.invites) from public, anon, authenticated;
revoke all on function public.accept_invite_row(uuid) from public, anon, authenticated;
revoke all on function public.preview_invite(text) from public, anon;
revoke all on function public.accept_invite(text) from public, anon;
revoke all on function public.accept_invite_by_id(uuid) from public, anon;
revoke all on function public.list_my_pending_invites() from public, anon;

grant execute on function public.current_user_email() to authenticated;
grant execute on function public.preview_invite(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.accept_invite_by_id(uuid) to authenticated;
grant execute on function public.list_my_pending_invites() to authenticated;
