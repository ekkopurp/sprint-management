-- Signup stores the person's name in raw_user_meta_data.display_name.
-- The profile trigger was ignoring that and saving the mailbox instead,
-- so the assignee list showed addresses like erin.lavender+cursortest.
--
-- Safe to run more than once.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), '')
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(excluded.display_name, public.profiles.display_name),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
        updated_at = now();
  return new;
end;
$$;

-- Copy a real signup name onto profiles that only stored the mailbox.
update public.profiles as profile
set
  display_name = btrim(account.raw_user_meta_data ->> 'display_name'),
  updated_at = now()
from auth.users as account
where account.id = profile.id
  and nullif(btrim(account.raw_user_meta_data ->> 'display_name'), '') is not null
  and (
    profile.display_name is null
    or profile.display_name = profile.email
    or lower(profile.display_name) = lower(split_part(profile.email, '@', 1))
  )
  and profile.display_name is distinct from btrim(account.raw_user_meta_data ->> 'display_name');

-- Automated check accounts were signed up and added as workspace members,
-- so they showed up in the assignee list even though they are not teammates.
delete from public.ticket_assignees
where user_id in (
  select id from public.profiles
  where email in (
    'erin.lavender+walkthrough@doublethedonation.com',
    'overview.dashboard.check@example.com'
  )
);

delete from public.workspace_members as member
where member.user_id in (
  select id from public.profiles
  where email in (
    'erin.lavender+walkthrough@doublethedonation.com',
    'overview.dashboard.check@example.com'
  )
)
and exists (
  select 1
  from public.workspace_members as other
  where other.workspace_id = member.workspace_id
    and other.user_id <> member.user_id
    and other.role = 'admin'
);
