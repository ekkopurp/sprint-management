# Phase 3 — Backlog (tickets, tags, comments, @mentions)

Plain-language guide for Erin. Auth is still **email + password**.

## What you get

| Feature | Where |
|---------|-------|
| Backlog list of all open tickets (in a sprint or not), with a points total | `/w/<workspace>/backlog` |
| Create a ticket: title, description, type, priority, size, assignees (optional, many), sprint, epic, tags | Backlog page, **New ticket** |
| Filter and sort (type, priority, size, assignee, tag, epic, sprint, text search, archived) | Backlog page, **Filter and sort** (lives in the URL, so you can bookmark it) |
| Move a ticket to a sprint, or back to the backlog | Dropdown in the list, or the ticket page |
| Ticket page: edit everything, archive / restore | `/w/<workspace>/backlog/<number>` |
| Comments with @mentions | Bottom of the ticket page |
| Tiny "Sprints and epics" panel to create a sprint or an epic (from Phase 5 it is **Quick sprint**; epics are created on the **Epics** page) | Backlog page |
| **Workspace** menu strip: Overview, Backlog, Settings | under the top bar |

The sprint **board** arrives in Phase 4 and the full epics screen in Phase 5. The small panel on the Backlog page exists only so you can try sprint moves and epics today.

### Choices already made

- **Types:** story, bug, task, spike, integration. **Priority:** high, medium, low.
- **Sizes (points):** XS = 2, S = 8, M = 21, L = 34, XL = 55. Size is optional ("Not estimated").
- No due dates. A ticket has at most **one epic**. Several sprints can be **active at the same time**.
- Tickets are numbered per workspace (#1, #2, ...) and never renumbered.
- **Archive** is a soft delete: the ticket is hidden from the default list and can be restored. Nothing is erased.
- Descriptions and comments are plain text (no formatting yet). Tags are free text separated by commas; `#` is optional and upper/lower case is treated as the same tag.
- **@mentions** use the part of the email before the `@` (for example `erin@acme.com` is `@erin`). If two members share that part, the full email is used. Click a name chip under the comment box to insert it. Mentioned people are saved with the comment (notifications come later).

### Who can do what

| | Admin | Edit | View |
|---|:---:|:---:|:---:|
| See the backlog and ticket pages | yes | yes | yes |
| Create, edit, move, archive tickets; create sprints and epics | yes | yes | no |
| Post comments | yes | yes | yes |
| Delete a comment | any | own | own |
| Anything in an **archived** workspace | read-only | read-only | read-only |

Rules enforced **in the database** (not just the screens):

- A ticket's stage, sprint, epic, assignees and tags must belong to the **same workspace**; each assignee must be a member. Assignees are stored in `ticket_assignees` (many per ticket; empty is allowed in sprints).
- You cannot put a ticket into a completed or archived sprint, or an archived epic.
- The reporter is always the person who created the ticket; ticket number and workspace cannot be changed.
- Length limits: title 200, description 20,000, comment 5,000, tag 30 characters.
- An admin can delete someone's comment but cannot rewrite it.
- A comment and its mentions are saved together, and only members can be mentioned.

## What Erin must run in the Supabase SQL Editor (one time)

Phases 0 and 2 must already be applied.

1. Open your Supabase project, then **SQL Editor**, then **New query**.
2. Open `supabase/migrations/20261201120000_phase3_backlog.sql`, copy **all** of it, paste it in.
3. Click **Run**. You should see **Success. No rows returned.**
4. (Optional check) run: `select proname from pg_proc where proname in ('post_comment','enforce_ticket_integrity');` — you should see 2 rows.

It is safe to run more than once. With the Supabase CLI instead: `npx supabase db push`.

## Step-by-step local test

No new `.env.local` values are needed. All commands below go in the Terminal app (or the terminal inside Cursor).

**Get the code**

```bash
cd ~/Documents/sprint-management-main
git fetch origin
git checkout cursor/phase-3-backlog-cc6c
npm install
```

Run the SQL migration above, then:

```bash
npm run dev
```

Open <http://localhost:3000> and sign in. Use a workspace where you are **Admin** (and, for step F, a second account with the **View** role from Phase 2).

**A. Create tickets**

1. Click **Backlog** in the strip under the top bar.
2. In **New ticket**: Title "Login button broken", Type **Bug**, Priority **High**, Size **M**, Tags `frontend, urgent` → **Create ticket**. The form clears and the ticket shows up as **#1**.
3. Create two more: "Write docs" (Task, Low, Size S, tag `frontend`) and "Spike: caching" (Spike, Medium, no size).
4. Check the heading says **3 tickets** and the points total is **29 points** (21 + 8; unestimated tickets add nothing).

**B. Filters and sorting**

1. Open **Filter and sort**. Pick Priority **High** → **Apply**: only #1 remains. **Clear** brings everything back.
2. Try Type **Spike**, Size **Not estimated**, Tag **#frontend** (2 tickets), and search `docs` or `#2`.
3. Change **Sort by** to Priority, Size (largest first), Title (A-Z). Reload the page: the filters are still there (they are in the address bar).
4. Search for odd characters like `a,(b)%`: you should just get "No tickets match these filters", not an error.

**C. Sprints**

1. In **Sprints and epics** create **Sprint 1** and **Sprint 2**, and an epic called "Checkout". (They start active.) From Phase 5 on: create the sprints in **Quick sprint** and the epic on the **Epics** page.
2. In the list, use the sprint dropdown on #1 to move it into Sprint 1, then Sprint 2, then **Backlog (no sprint)**. Both sprints can hold tickets at once.
3. Filter by Sprint **Backlog only**, **In a sprint**, or a specific sprint to confirm.

**D. Edit a ticket**

1. Click a ticket title to open its page. Change the title, size to **XL**, remove the `urgent` tag, set the epic → **Save changes**. You see "Ticket saved."
2. Go back to the Backlog: the list shows the new values.

**E. Comments and @mentions**

1. On a ticket page type `Please check this @viewer` (use your teammate's real handle; click a name chip to insert it) → **Post comment**.
2. The comment appears with the mentioned name highlighted. A name that is not a member (like `@nobody`) is not highlighted.
3. As admin, **Delete** a comment: it disappears.

**F. Archive and the View role**

1. On the Backlog, click **Archive** on a ticket. It leaves the list. Tick **Show archived tickets only** → **Apply** to find it, then **Restore**.
2. Sign in as the **View** user (private window): they can open the Backlog and tickets, but there is no New ticket form, no dropdowns, no Archive buttons, and the ticket page says it is read-only. They **can** post comments.
3. As admin, archive the workspace (Settings, Archive). Backlog and tickets become read-only for everyone. Restore it afterwards.

## Verification status

Checked automatically:

- `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test` (56 unit tests: tags, validation, filters, mentions, role rules) — pass.
- **Database rules on a throwaway local Postgres 16** with the Phase 0, 2 and 3 migrations (`supabase/tests/run_phase3_smoke.sh`, migration applied twice to prove it is safe to re-run): cross-workspace links rejected, completed/archived sprint rejected, reporter and number protected, length limits, comment/mention rules, `post_comment` atomicity, view-role limits, archived workspace read-only.
- **Whole app flow in a real browser on a local stand-in for Supabase** (real PostgREST with row-level security on the real migrations, a mock sign-in service, headless Chromium): create tickets, tag de-duplication, every filter and sort, special characters in search, sprint moves between two active sprints, edit, archive/restore, comments with mentions, view-role read-only, admin comment delete, archived workspace, outsider gets "not found". This run caught and fixed a real bug (comment list query was ambiguous for PostgREST).

**Not live-tested** (needs the real Supabase project): sign-in with your real accounts, the SQL migration on your actual database, and anything that depends on Supabase's hosted services. Please run the checklist above and report anything that looks off.

## Notes / known limits

- The list shows up to **300** tickets (a note appears if more match; use filters). Pagination can come later.
- Comments cannot be edited yet (only deleted). Mentions do not send notifications yet.
- Ticket stage is set to the first stage ("To Do") on creation; moving tickets between stages is the Phase 4 board.
- The backlog sprint filter shows what is in a sprint; the board itself arrives in Phase 4.
