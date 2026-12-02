# RLS audit — Phase 6

Goal: no open **P0** holes for the internal dogfood release (one Supabase project).

## Method

- Re-read Phase 0 policies + Phase 2–5 triggers/RPCs against the locked plan table in `docs/implementation-plan.md`.
- Confirm grants: members cannot write counters; profiles have no insert grant; expire job is not executable by `authenticated` / `anon`.
- Smoke: `supabase/tests/phase6_polish_smoke.sql` (plus prior phase smokes).

## Findings

| Severity | Item | Status |
|----------|------|--------|
| P0 | Admin could satisfy Phase 0 comment UPDATE policy while changing `body` (trigger blocked it; policy did not) | **Fixed** in `20261204120000_phase6_polish.sql` — admin `WITH CHECK` requires `deleted_at is not null` (soft-delete only) |
| P0 | `expire_pending_invites` callable by normal members | **Fixed** — revoke from `public` / `anon` / `authenticated`; grant to `service_role` when that role exists |
| OK | Ticket / sprint / epic / stage / tag writes require `edit`+; viewers insert comments only | Unchanged; covered by earlier smokes |
| OK | Last-admin protection; invite email match + expiry on accept | Phase 2 |
| OK | Archived workspace read-only for tickets/comments/epics | Phases 3–5 |
| OK | `workspace_ticket_counters` select-only for members | Phase 0 grants |
| OK | `workspace_links` either-side admin manage; no v1 UI | Phase 0 groundwork |
| Note | Accept / preview invite RPCs are security definer by design (non-members cannot read `invites`) | Expected |
| Note | Soft-deleted comments remain in the table; lists filter `deleted_at is null` | Expected |

## Residual non-P0

- Invite rows stay `pending` until the cron/SQL job runs; accept path already treats past `expires_at` as expired.
- Service role key must stay server-only (`CRON_SECRET` + `SUPABASE_SERVICE_ROLE_KEY` never in `NEXT_PUBLIC_*`).
