-- Phase 6 smoke test (plain Postgres 14+). Run via supabase/tests/run_phase6_smoke.sh.
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'author@example.com'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');

create or replace function pg_temp.act_as(p_id uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_id::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
end $$;

-- Indexes from Phase 6 exist
do $$ begin
  if not exists (select 1 from pg_class where relname = 'tickets_workspace_open_updated_idx') then
    raise exception 'FAIL: missing tickets_workspace_open_updated_idx';
  end if;
  if not exists (select 1 from pg_class where relname = 'invites_pending_expires_at_idx') then
    raise exception 'FAIL: missing invites_pending_expires_at_idx';
  end if;
  if not exists (select 1 from pg_class where relname = 'comments_ticket_open_created_idx') then
    raise exception 'FAIL: missing comments_ticket_open_created_idx';
  end if;
end $$;

-- Workspace + membership
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
insert into public.workspaces (id, name, slug, created_by)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'Team A', 'team-a', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.workspace_members (workspace_id, user_id, role) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'edit'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000003', 'view');

-- Pending invites: one fresh, one already past expires_at
insert into public.invites (id, workspace_id, email, role, token_hash, invited_by, expires_at, status) values
  ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'fresh@example.com', 'view',
   encode(sha256(convert_to('tok-fresh', 'UTF8')), 'hex'), 'aaaaaaaa-0000-0000-0000-000000000001',
   now() + interval '7 days', 'pending'),
  ('cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001', 'stale@example.com', 'view',
   encode(sha256(convert_to('tok-stale', 'UTF8')), 'hex'), 'aaaaaaaa-0000-0000-0000-000000000001',
   now() - interval '1 day', 'pending');

reset role;
do $$
declare
  v_n integer;
begin
  v_n := public.expire_pending_invites();
  if v_n <> 1 then
    raise exception 'FAIL: expire_pending_invites expected 1, got %', v_n;
  end if;
  if (select status from public.invites where id = 'cccccccc-0000-0000-0000-000000000002')
     is distinct from 'expired' then
    raise exception 'FAIL: stale invite not marked expired';
  end if;
  if (select status from public.invites where id = 'cccccccc-0000-0000-0000-000000000001')
     is distinct from 'pending' then
    raise exception 'FAIL: fresh invite should stay pending';
  end if;
  v_n := public.expire_pending_invites();
  if v_n <> 0 then
    raise exception 'FAIL: second expire pass should expire 0, got %', v_n;
  end if;
end $$;

-- authenticated must not execute expire_pending_invites
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
do $$ begin
  begin
    perform public.expire_pending_invites();
    raise exception 'FAIL: authenticated executed expire_pending_invites';
  exception when insufficient_privilege then null;
  when others then
    if sqlstate = '42501' then null;
    else raise;
    end if;
  end;
end $$;

-- Ticket + comment for RLS rewrite check
insert into public.tickets (
  id, workspace_id, number, title, ticket_type, priority, stage_id, reporter_id, position
)
select
  'dddddddd-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000001',
  1,
  'Smoke ticket',
  'task',
  'medium',
  s.id,
  'aaaaaaaa-0000-0000-0000-000000000002',
  1
from public.kanban_stages s
where s.workspace_id = 'bbbbbbbb-0000-0000-0000-000000000001' and s.position = 1
limit 1;

reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000002', 'author@example.com');
set role authenticated;
insert into public.comments (id, workspace_id, ticket_id, author_id, body)
values (
  'eeeeeeee-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000001',
  'dddddddd-0000-0000-0000-000000000001',
  'aaaaaaaa-0000-0000-0000-000000000002',
  'Hello from author'
);

-- Author can edit body
update public.comments
set body = 'Hello edited'
where id = 'eeeeeeee-0000-0000-0000-000000000001';

-- Admin cannot rewrite body (RLS with check + trigger)
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000001', 'admin@example.com');
set role authenticated;
do $$ begin
  begin
    update public.comments
    set body = 'admin rewrite'
    where id = 'eeeeeeee-0000-0000-0000-000000000001';
    if found then
      raise exception 'FAIL: admin rewrote comment body';
    end if;
  exception when others then
    -- RLS or trigger both acceptable
    null;
  end;
  if (select body from public.comments where id = 'eeeeeeee-0000-0000-0000-000000000001')
     is distinct from 'Hello edited' then
    raise exception 'FAIL: comment body changed by admin attempt';
  end if;
end $$;

-- Admin may soft-delete
update public.comments
set deleted_at = now()
where id = 'eeeeeeee-0000-0000-0000-000000000001';
do $$ begin
  if (select deleted_at from public.comments where id = 'eeeeeeee-0000-0000-0000-000000000001') is null then
    raise exception 'FAIL: admin soft-delete failed';
  end if;
end $$;

-- Viewer still cannot update tickets
reset role;
select pg_temp.act_as('aaaaaaaa-0000-0000-0000-000000000003', 'viewer@example.com');
set role authenticated;
do $$ begin
  begin
    update public.tickets set title = 'hacked' where id = 'dddddddd-0000-0000-0000-000000000001';
    if found then raise exception 'FAIL: viewer updated ticket'; end if;
  exception when others then null;
  end;
  if (select title from public.tickets where id = 'dddddddd-0000-0000-0000-000000000001')
     is distinct from 'Smoke ticket' then
    raise exception 'FAIL: ticket title changed by viewer';
  end if;
end $$;

reset role;
do $$ begin
  raise notice 'ALL PHASE 6 CHECKS PASSED';
end $$;
