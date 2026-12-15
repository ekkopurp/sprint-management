# Sprint Management

Internal Project & Sprint Management app for Double the Donation.

**Stack:** Next.js App Router · TypeScript · Tailwind · Supabase · Vercel

## Current phase

**Phase 6 — Polish & hardening:** empty/loading/error states, basic a11y, index tuning, invite expiry cron, RLS audit, and env docs for the single Vercel + single Supabase setup. (Phase 5: epics. Phase 4: sprint board. Phase 3: backlog. Phase 2: workspaces & invites. Phase 1: email/password auth.)

| Doc | Purpose |
|-----|---------|
| [docs/phase-0-setup.md](docs/phase-0-setup.md) | Link Supabase, Email provider, migrations, secrets |
| [docs/phase-1-auth.md](docs/phase-1-auth.md) | Local auth test (`.env.local`, Site URL, confirm-email) |
| [docs/phase-2-workspaces.md](docs/phase-2-workspaces.md) | Workspaces, roles, invites, SQL to run, local test steps |
| [docs/phase-3-backlog.md](docs/phase-3-backlog.md) | Backlog, comments, SQL to run, local test steps |
| [docs/phase-4-board.md](docs/phase-4-board.md) | Sprint board, stages, SQL to run, local test steps |
| [docs/phase-5-epics.md](docs/phase-5-epics.md) | Epics, progress, board filter, SQL to run, local test steps |
| [docs/phase-6-polish.md](docs/phase-6-polish.md) | Polish, cron, RLS audit notes, dogfood checklist |
| [docs/env-and-hosting.md](docs/env-and-hosting.md) | One Vercel + one Supabase env map and cron |
| [docs/rls-audit-phase6.md](docs/rls-audit-phase6.md) | RLS audit findings and P0 fixes |
| [docs/super-admin.md](docs/super-admin.md) | Super Admin users, workspace access, and deletion |
| [docs/product-ticket-intake.md](docs/product-ticket-intake.md) | Public product ticket intake, review flags, and status email |

### Secrets (never commit)

Server / Cursor / Vercel:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `CRON_SECRET` (invite expiry cron; required on Vercel for the daily job)

Browser client (required for login/signup/sign-out in the browser):

- `NEXT_PUBLIC_SUPABASE_URL` (same value as `SUPABASE_URL`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same value as `SUPABASE_ANON_KEY`)

Optional: `NEXT_PUBLIC_SITE_URL` for invite links and auth redirects.

### Scripts

```bash
cp .env.example .env.local   # fill keys locally
npm install
npm run dev
npm run build
npm test         # unit tests
npm run lint
npm run typecheck
```

### Migrations

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

Or run each file in `supabase/migrations/` (oldest first: phase 0, then the phase 2, 3, 4, 5 and 6 files) in the Supabase SQL Editor.
