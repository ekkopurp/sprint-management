-- Colored workspace tags. Safe to re-run.
-- Phase 0 already created tags + ticket_tags; this migration ensures they exist,
-- hardens a preset color palette, backfills null colors, and keeps RLS aligned.

-- ---------------------------------------------------------------------------
-- 1. Ensure tags + ticket_tags exist (idempotent for older ZIPs)
-- ---------------------------------------------------------------------------
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  color text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists tags_workspace_lower_name_unique
  on public.tags (workspace_id, lower(name));

create index if not exists tags_workspace_open_name_idx
  on public.tags (workspace_id, name)
  where archived_at is null;

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'tags_set_updated_at'
  ) then
    create trigger tags_set_updated_at
    before update on public.tags
    for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.tags drop constraint if exists tags_name_length;
alter table public.tags
  add constraint tags_name_length check (char_length(btrim(name)) between 1 and 30);

create table if not exists public.ticket_tags (
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (ticket_id, tag_id)
);

-- ---------------------------------------------------------------------------
-- 2. Color palette + default + backfill
-- ---------------------------------------------------------------------------
-- Preset palette (same accents as epics): teal, blue, violet, pink, red, amber, green, slate.
alter table public.tags drop constraint if exists tags_color_format;
alter table public.tags
  add constraint tags_color_format check (
    color is null
    or color in (
      '#0d9488',
      '#2563eb',
      '#7c3aed',
      '#db2777',
      '#dc2626',
      '#d97706',
      '#16a34a',
      '#475569'
    )
  );

alter table public.tags alter column color set default '#0d9488';

-- Assign a stable palette color to any tag that still has none.
with numbered as (
  select
    id,
    ((row_number() over (partition by workspace_id order by created_at, name) - 1) % 8) as idx
  from public.tags
  where color is null
),
palette(idx, hex) as (
  values
    (0, '#0d9488'),
    (1, '#2563eb'),
    (2, '#7c3aed'),
    (3, '#db2777'),
    (4, '#dc2626'),
    (5, '#d97706'),
    (6, '#16a34a'),
    (7, '#475569')
)
update public.tags t
set color = p.hex
from numbered n
join palette p on p.idx = n.idx
where t.id = n.id;

-- ---------------------------------------------------------------------------
-- 3. RLS (members read; edit+ write; admin delete) — same shape as other tables
-- ---------------------------------------------------------------------------
alter table public.tags enable row level security;
alter table public.ticket_tags enable row level security;

drop policy if exists tags_select_members on public.tags;
create policy tags_select_members
  on public.tags for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists tags_insert_edit on public.tags;
create policy tags_insert_edit
  on public.tags for insert
  to authenticated
  with check (public.can_edit_workspace(workspace_id));

drop policy if exists tags_update_edit on public.tags;
create policy tags_update_edit
  on public.tags for update
  to authenticated
  using (public.can_edit_workspace(workspace_id))
  with check (public.can_edit_workspace(workspace_id));

drop policy if exists tags_delete_admin on public.tags;
create policy tags_delete_admin
  on public.tags for delete
  to authenticated
  using (public.is_workspace_admin(workspace_id));

drop policy if exists ticket_tags_select_members on public.ticket_tags;
create policy ticket_tags_select_members
  on public.ticket_tags for select
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_tags.ticket_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

drop policy if exists ticket_tags_insert_edit on public.ticket_tags;
create policy ticket_tags_insert_edit
  on public.ticket_tags for insert
  to authenticated
  with check (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_tags.ticket_id
        and public.can_edit_workspace(t.workspace_id)
    )
  );

drop policy if exists ticket_tags_delete_edit on public.ticket_tags;
create policy ticket_tags_delete_edit
  on public.ticket_tags for delete
  to authenticated
  using (
    exists (
      select 1 from public.tickets t
      where t.id = ticket_tags.ticket_id
        and public.can_edit_workspace(t.workspace_id)
    )
  );

grant select, insert, update, delete on public.tags to authenticated;
grant select, insert, delete on public.ticket_tags to authenticated;
