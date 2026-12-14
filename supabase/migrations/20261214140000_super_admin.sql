-- Super Admin: app-wide control of users and workspaces.
--
-- A Super Admin has full Admin access to every workspace, including ones they
-- did not create and ones they are not a member of. They can list every user,
-- add or remove a user across several workspaces at once, and edit or delete
-- any workspace.
--
-- Workspace Admins can still create workspaces. The Admin who created a
-- workspace can delete that workspace. Other workspace Admins can archive it,
-- but cannot delete a workspace they did not create.
--
-- Safe to run more than once.

alter table public.profiles
  add column if not exists is_super_admin boolean not null default false;

comment on column public.profiles.is_super_admin is
  'App-wide Super Admin. Full access to every workspace and to user memberships.';

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_super_admin from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

-- Users must not grant themselves Super Admin by updating their own profile.
create or replace function public.protect_super_admin_flag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_super_admin is not distinct from old.is_super_admin then
    return new;
  end if;

  -- Bootstrap and maintenance run without a signed-in user (service role / SQL editor).
  if auth.uid() is null then
    return new;
  end if;

  if not public.is_super_admin() then
    raise exception 'Only a Super Admin can change Super Admin access.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_super_admin on public.profiles;
create trigger profiles_protect_super_admin
before update on public.profiles
for each row execute function public.protect_super_admin_flag();

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1
      from public.workspace_members m
      where m.workspace_id = p_workspace_id
        and m.user_id = auth.uid()
    );
$$;

create or replace function public.workspace_role(p_workspace_id uuid)
returns public.workspace_role
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.is_super_admin() then 'admin'::public.workspace_role
    else (
      select m.role
      from public.workspace_members m
      where m.workspace_id = p_workspace_id
        and m.user_id = auth.uid()
      limit 1
    )
  end;
$$;

create or replace function public.has_workspace_role(
  p_workspace_id uuid,
  p_roles public.workspace_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1
      from public.workspace_members m
      where m.workspace_id = p_workspace_id
        and m.user_id = auth.uid()
        and m.role = any (p_roles)
    );
$$;

create or replace function public.is_workspace_admin(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or public.has_workspace_role(p_workspace_id, array['admin']::public.workspace_role[]);
$$;

create or replace function public.can_edit_workspace(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or public.has_workspace_role(
      p_workspace_id,
      array['admin', 'edit']::public.workspace_role[]
    );
$$;

-- Admins can create more workspaces. A person with no membership yet can create
-- their first one. Super Admins can always create. Edit/View-only users cannot.
create or replace function public.can_create_workspace()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1
      from public.workspace_members m
      where m.user_id = auth.uid()
        and m.role = 'admin'
    )
    or not exists (
      select 1
      from public.workspace_members m
      where m.user_id = auth.uid()
    );
$$;

drop policy if exists workspaces_insert_authenticated on public.workspaces;
create policy workspaces_insert_authenticated
  on public.workspaces for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.can_create_workspace()
  );

drop policy if exists workspaces_delete_admin on public.workspaces;
drop policy if exists workspaces_delete_creator_or_super_admin on public.workspaces;
create policy workspaces_delete_creator_or_super_admin
  on public.workspaces for delete
  to authenticated
  using (
    public.is_super_admin()
    or (
      created_by = auth.uid()
      and exists (
        select 1
        from public.workspace_members m
        where m.workspace_id = workspaces.id
          and m.user_id = auth.uid()
          and m.role = 'admin'
      )
    )
  );

drop policy if exists profiles_select_self_or_peers on public.profiles;
create policy profiles_select_self_or_peers
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_super_admin()
    or exists (
      select 1
      from public.workspace_members me
      join public.workspace_members peer
        on peer.workspace_id = me.workspace_id
      where me.user_id = auth.uid()
        and peer.user_id = profiles.id
    )
  );

-- Super Admins can remove or demote the last workspace Admin. They still have
-- full access afterwards, which is how a locked workspace is recovered.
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

  if tg_op = 'UPDATE' and new.role = 'admin' then
    return new;
  end if;

  if tg_op = 'DELETE'
     and not exists (select 1 from public.workspaces w where w.id = old.workspace_id) then
    return old;
  end if;

  if public.is_super_admin() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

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

create or replace function public.set_super_admin(p_user_id uuid, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_super_admin() then
    raise exception 'Only a Super Admin can change Super Admin access.';
  end if;

  if p_user_id is null or p_enabled is null then
    raise exception 'Choose a user and whether Super Admin access is on.';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'That user was not found.';
  end if;

  if p_enabled = false
     and exists (
       select 1 from public.profiles where id = p_user_id and is_super_admin
     )
     and (select count(*) from public.profiles where is_super_admin) <= 1 then
    raise exception 'The app must keep at least one Super Admin.';
  end if;

  update public.profiles
  set is_super_admin = p_enabled
  where id = p_user_id;
end;
$$;

revoke all on function public.is_super_admin() from public, anon;
revoke all on function public.can_create_workspace() from public, anon;
revoke all on function public.set_super_admin(uuid, boolean) from public, anon;
revoke all on function public.protect_super_admin_flag() from public, anon, authenticated;

grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.can_create_workspace() to authenticated;
grant execute on function public.set_super_admin(uuid, boolean) to authenticated;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.workspace_role(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, public.workspace_role[]) to authenticated;
grant execute on function public.is_workspace_admin(uuid) to authenticated;
grant execute on function public.can_edit_workspace(uuid) to authenticated;
