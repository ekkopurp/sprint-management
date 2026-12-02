# Phase 6 — Polish & hardening

Plain-language guide for Erin. Auth is still **email + password**. Hosting stays **one Vercel project + one Supabase project**.

## What you get

| Feature | Where |
|---------|-------|
| Shared empty states on backlog / board / epics (and clearer “nothing here” copy) | those pages |
| Loading skeletons while a page fetches | every main app route |
| Friendly error screens with **Try again** / **Go home** | if a page crashes |
| Clear “page / workspace not found” screens | bad links or workspaces you are not in |
| Skip link + stronger keyboard focus rings | Tab once on any page → “Skip to main content” |
| Faster common queries (indexes for open tickets, board, epics, comments, invites) | database (no UI change) |
| Invite expiry job | marks old pending invites as **expired** once a day (or on demand) |
| RLS audit hardening | admins can still soft-delete comments but cannot rewrite someone else’s text at the database policy layer |
| Env & hosting guide for the single-project setup | `docs/env-and-hosting.md` |

Phases 0–5 stay as they were: workspaces and roles, backlog, board, epics.

### Who can do what (unchanged)

| | Admin | Edit | View |
|---|:---:|:---:|:---:|
| See boards, backlog, epics | yes | yes | yes |
| Change tickets / sprints / epics | yes | yes | no |
| Comment | yes | yes | yes |
| Soft-delete any comment | yes | own | own |
| Manage members / invites / stages / archive workspace | yes | no | no |

## What Erin must run in the Supabase SQL Editor (one time)

Phases 0, 2, 3, 4 and 5 must already be applied.

1. Open your Supabase project, then **SQL Editor**, then **New query**.
2. Get the SQL onto your clipboard. In Terminal, from the project folder, run:

   ```bash
   pbcopy < supabase/migrations/20261204120000_phase6_polish.sql
   ```

   (To read it first instead: `open -e supabase/migrations/20261204120000_phase6_polish.sql` opens it in TextEdit.)
3. Paste into the SQL Editor (Cmd+V) and click **Run**. You should see **Success. No rows returned.**
4. (Optional check) run: `select proname from pg_proc where proname = 'expire_pending_invites';` — you should see **1 row**.

It is safe to run more than once. With the Supabase CLI instead: `npx supabase db push`.

## New env value (production / cron)

Add to `.env.local` only if you want to call the expire route locally; **required on Vercel** for the daily job:

```bash
CRON_SECRET=generate-a-long-random-string
```

Use the same name and value in the Vercel project env. Full secret list: `docs/env-and-hosting.md`.

## Step-by-step local test

All commands go in the Terminal app. (In Cursor, Cmd+N opens a new agent chat, not a new file, so use Terminal or Finder as described.)

**Get the code (no git needed)**

1. In your browser open the Phase 6 branch page on GitHub (link is in the PR), click the green **Code** button, then **Download ZIP**.
2. Double-click the ZIP in Downloads to unzip it.
3. Copy your existing `.env.local` from the folder you used for Phase 5 into the new folder. (It is a hidden file: in Finder press **Cmd+Shift+.** to show hidden files.) Optional: add a `CRON_SECRET=` line if you will try the expire URL locally.
4. In Terminal (adjust the path if you unzipped somewhere else):

   ```bash
   cd ~/Downloads/sprint-management-cursor-phase-6-polish-hardening-b051
   npm install
   ```

5. Run the SQL migration above, then:

   ```bash
   npm run dev
   ```

6. Open <http://localhost:3000> and sign in as an Admin in a workspace that already has tickets, a sprint and an epic from earlier phases. For the View-role check, use the second account from Phase 2.

Stop the server any time with Ctrl+C in Terminal.

**A. Empty, loading and error polish**

1. Open **Backlog**, **Board**, **Epics**. Empty lists (or “no match” after a filter) use the same dashed empty panel.
2. Click around quickly: you may briefly see a loading skeleton instead of a blank page.
3. Open a made-up workspace URL like `/w/does-not-exist-xyz` — you get a clear “Workspace not found” page with a way home (not a raw crash).

**B. Keyboard / a11y**

1. Press **Tab** once on the home or backlog page. The first focusable control should be **Skip to main content**; Enter jumps past the top bar.
2. Keep Tabbing: focused buttons and links show a clear teal outline.
3. Sign out and try a wrong password on `/login` — the error is announced as an alert (screen readers pick it up).

**C. Invite expiry**

1. As admin, open **Settings → Members**. Pending invites still show; ones past their date already say **Expired** even before the job runs.
2. In the SQL Editor run: `select public.expire_pending_invites();` — it returns how many rows were marked expired (often `0` if nothing was overdue). Overdue pending rows now have `status = expired` and drop off the pending list.
3. (Optional, after deploy) with `CRON_SECRET` set, call the cron URL once (see `docs/env-and-hosting.md`). Wrong or missing secret must return Unauthorized / not configured — never expire invites for anonymous callers.

**D. Roles still hold (dogfood)**

1. As **View**, confirm you can read backlog / board / epics and comment, but cannot create tickets, move cards, or create epics.
2. As **Admin**, soft-delete someone else’s comment on a ticket page. You still cannot edit their wording in the UI (and the database refuses a body rewrite).
3. Spot-check one happy path from each earlier phase: create a ticket, move it on the board, open its epic progress.

## Verification status

Checked automatically:

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` (103 unit tests, 3 new: cron Authorization bearer checks) — pass.
- Database smoke on throwaway Postgres 16 for Phase 6 (`supabase/tests/run_phase6_smoke.sh`, Phase 6 applied twice): indexes present, expire job marks only overdue pending invites, `authenticated` cannot call expire, admin soft-delete works and body rewrite fails, viewer cannot update tickets.

**Not live-tested** against your real Supabase project / Vercel Cron until you run the checklist above and deploy with `CRON_SECRET`.

## Notes / known limits

- The expire job runs once a day on Vercel after deploy; accept-invite already refused overdue links before Phase 6.
- Real invite **email** sending is still out of scope (copy-link from Phase 2).
- HubSpot, AI agents, notifications and velocity charts stay deferred.
