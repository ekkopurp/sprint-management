# Sprint Management

Internal Project & Sprint Management app for Double the Donation.

**Stack:** Next.js App Router · TypeScript · Tailwind · Supabase · Vercel

## Current phase

**Phase 5 — Epics:** an Epics page with progress by stage, adding tickets to epics, archive and restore, epic chips and a board epic filter. (Phase 4: sprints, a Kanban board with drag and drop, complete-sprint prompt, and board stage settings. Phase 3: backlog with tickets, filters, comments and @mentions. Phase 2: workspaces, roles, invites. Phase 1: email/password auth.)

| Doc | Purpose |
|-----|---------|
| [docs/phase-0-setup.md](docs/phase-0-setup.md) | Link Supabase, Email provider, migrations, secrets |
| [docs/phase-1-auth.md](docs/phase-1-auth.md) | Local auth test (`.env.local`, Site URL, confirm-email) |
| [docs/phase-2-workspaces.md](docs/phase-2-workspaces.md) | Workspaces, roles, invites, SQL to run, local test steps |
| [docs/phase-3-backlog.md](docs/phase-3-backlog.md) | Backlog, comments, SQL to run, local test steps |
| [docs/phase-4-board.md](docs/phase-4-board.md) | Sprint board, stages, SQL to run, local test steps |
| [docs/phase-5-epics.md](docs/phase-5-epics.md) | Epics, progress, board filter, SQL to run, local test steps |

### Secrets (never commit)

Server / Cursor / Vercel:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Browser client (required for login/signup/sign-out in the browser):

- `NEXT_PUBLIC_SUPABASE_URL` (same value as `SUPABASE_URL`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same value as `SUPABASE_ANON_KEY`)

### Scripts

```bash
cp .env.example .env.local   # fill keys locally
npm install
npm run dev
npm run build
npm test         # unit tests
npm run lint
```

### Migrations

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

Or run each file in `supabase/migrations/` (oldest first: phase 0, then the phase 2, 3, 4 and 5 files) in the Supabase SQL Editor.
