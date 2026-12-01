# Phase 5 — Epics

Plain-language guide for Erin. Auth is still **email + password**. Nothing here needs new `.env.local` values.

## What you get

| Feature | Where |
|---------|-------|
| Epics list with Open / Archived tabs, a colour-coded card per epic (owner, target date, progress bar, "Past target date" badge) | `/w/<workspace>/epics` |
| Create an epic: title, description, owner, target date, colour | Epics page, **New epic** |
| Epic page: progress by stage, ticket list (stage, sprint, size, assignee) or a **By stage** view, edit details, archive / restore | `/w/<workspace>/epics/<epic>` |
| Add backlog tickets that have no epic to an epic in one go, or remove a ticket from an epic | Epic page |
| Epic chip on every ticket row and ticket page (links to the epic) and on every board card | Backlog, ticket page, board |
| Board filter: **All epics**, **No epic**, or one epic | Sprint board, above the columns |
| **Epics** item in the workspace menu strip (Overview, Board, Backlog, Epics, Settings) | under the top bar |

The old "Create epic" form on the Backlog page is gone: epics now have their own page. That backlog panel is called **Quick sprint** and only creates sprints.

### Choices already made

- **One epic per ticket.** To move a ticket to another epic, change **Epic** on the ticket page. The "Add tickets" list only offers tickets that have no epic, so it never steals one.
- **Epics are archived, never deleted.** An archived epic is hidden from the default list and from the pickers, is read-only, and keeps its tickets. **Restore epic** brings it back.
- **Progress** counts every non-archived ticket in the epic, in any sprint or in the backlog. A ticket is **done** when it sits in a stage marked "counts as finished". Progress is shown by points (sizes XS=2, S=8, M=21, L=34, XL=55); if nothing has points, by ticket count. This is the same rule the sprint board uses.
- An epic is **past its target date** when the date has passed and not every ticket is done (archived epics never show this).
- On the sprint board the epic filter only changes which cards you see. The summary at the top still counts the whole sprint.

### Who can do what

| | Admin | Edit | View |
|---|:---:|:---:|:---:|
| See epics, progress and the board filter | yes | yes | yes |
| Create / edit / archive / restore epics, add or remove tickets | yes | yes | no |
| Comment on tickets | yes | yes | yes |
| Anything in an **archived** workspace | read-only | read-only | read-only |

Rules enforced **in the database** (not just the screens), in `supabase/migrations/20261203120000_phase5_epics.sql`:

- **Archived epic is frozen:** it cannot be edited and cannot receive tickets until it is restored. A new epic cannot start archived.
- **Archived ticket** cannot be moved into or out of an epic.
- **Limits:** title 1 to 80 characters, description at most 5000, colour must be a `#rrggbb` hex value. The owner must be a member of the workspace.
- **Adding tickets** (`attach_tickets_to_epic`) is all-or-nothing: up to 200 tickets from the same workspace, none archived, none already in a different epic. Viewers are refused.
- **Progress** (`epic_progress`) is counted in the database, so it stays correct for big epics.
- Archived workspaces are read-only and deleting a workspace removes its epics.

## What Erin must run in the Supabase SQL Editor (one time)

Phases 0, 2, 3 and 4 must already be applied.

1. Open your Supabase project, then **SQL Editor**, then **New query**.
2. Get the SQL onto your clipboard. In Terminal, from the project folder, run:

   ```bash
   pbcopy < supabase/migrations/20261203120000_phase5_epics.sql
   ```

   (To read it first instead: `open -e supabase/migrations/20261203120000_phase5_epics.sql` opens it in TextEdit.)
3. Paste into the SQL Editor (Cmd+V) and click **Run**. You should see **Success. No rows returned.**
4. (Optional check) run: `select proname from pg_proc where proname in ('epic_progress','attach_tickets_to_epic');` — you should see **2 rows**.

It is safe to run more than once. With the Supabase CLI instead: `npx supabase db push`.

## Step-by-step local test

All commands go in the Terminal app. (In Cursor, Cmd+N opens a new agent chat, not a new file, so use Terminal or Finder as described.)

**Get the code (no git needed)**

1. In your browser open <https://github.com/ekkopurp/sprint-management/tree/cursor/phase-5-epics-5b8a>, click the green **Code** button, then **Download ZIP**.
2. Double-click the ZIP in Downloads to unzip it. You get a folder like `sprint-management-cursor-phase-5-epics-5b8a`.
3. Copy your existing `.env.local` from the folder you used for Phase 4 into the new folder. (It is a hidden file: in Finder press **Cmd+Shift+.** to show hidden files.)
4. In Terminal (adjust the path if you unzipped somewhere else):

   ```bash
   cd ~/Downloads/sprint-management-cursor-phase-5-epics-5b8a
   npm install
   ```

5. Run the SQL migration above, then:

   ```bash
   npm run dev
   ```

6. Open <http://localhost:3000> and sign in. Use a workspace where you are **Admin** and that has 6 or more tickets (create some in the Backlog first, give a few a size), plus one sprint with a couple of tickets from Phase 4. For step F you need a second account with the **View** role.

Stop the server any time with Ctrl+C in Terminal.

**A. Create epics**

1. Click **Epics** in the strip under the top bar. The page says there are no epics yet.
2. Open **New epic**: title "Checkout redesign", a description, yourself as owner, a target date a month away, colour Blue → **Create epic**. A blue-edged card appears with an empty progress bar.
3. Create a second epic, "Search", with a target date in the past and colour Pink. Its card shows **Past target date** once it has an unfinished ticket (step B).
4. Try a blank title: you get a friendly error and nothing is created.

**B. Add tickets**

1. Open "Checkout redesign". Open **Add tickets that have no epic**, tick 3 tickets and press **Add selected tickets**. They appear in the list with their stage and sprint (or Backlog), and the progress bar updates.
2. Open "Search" and add 2 other tickets. The ticket list no longer offers the 3 tickets that already belong to Checkout redesign.
3. Click **By stage** to see the tickets grouped in stage columns, then **List** to go back.
4. Click **Remove** on one ticket: it leaves the epic and shows up again in the add list.

**C. Progress**

1. Open the Board for a sprint that holds some of the epic's tickets and move one of them to **Done** (drag it or use **Move…**).
2. Back on the epic page the "done" numbers and the percentage went up, and the stage chip for **Done** shows the new count. The Epics list card shows the same percentage.
3. Open the ticket page for a ticket in an epic: the epic is a link back to the epic page. Change its **Epic** to the other one and save: the ticket moves over (one epic per ticket).

**D. Board filter and chips**

1. On the sprint board each card with an epic shows a coloured epic chip. Click one: it opens that epic.
2. Above the columns pick **Checkout redesign** in **Epic** and press **Filter**: only its cards remain, a note says "Showing X of Y tickets", and the summary at the top still counts the whole sprint. Try **No epic**, then **Clear filter**.
3. In the Backlog the Epic filter and the epic chips still work. On an epic page click **Open in backlog** to see its tickets there.

**E. Archive and restore**

1. Open "Search" and press **Archive epic**. A yellow note appears and the editing form and add list disappear. It moves to the **Archived** tab.
2. Open a ticket that belongs to it: the epic shows as "Search (archived)" and saving the ticket does not drop it. The Epic dropdown on other tickets no longer offers it, and the Add tickets list is not shown on its page.
3. Press **Restore epic**: it is back on the **Open** tab and editable again.
4. Edit the details of "Checkout redesign" (change colour and target date) → **Save changes**.

**F. View role and archived workspace**

1. Sign in as the **View** user (private window). They can open **Epics**, epic pages, the board filter and tickets, but there is no New epic form, no Archive, no edit form, no Add tickets and no Remove. They can still comment on a ticket.
2. As admin archive the workspace (Settings, Archive). Epics become read-only for everyone. Restore it afterwards.

## Verification status

Checked automatically:

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` (100 unit tests, 14 new: epic form and ticket-id parsing, progress mapping, overdue rule, labels, grouping by stage, board epic filter) — pass.
- **Database rules on a throwaway local Postgres 16** with the Phase 0, 2, 3, 4 and 5 migrations (`supabase/tests/run_phase5_smoke.sh`, Phase 5 applied twice to prove it is safe to re-run): progress rollup across two sprints and the backlog, archived tickets left out, done tied to the stage flag and not its name, one-epic rule with no stealing and all-or-nothing adds, archived epic frozen, archived ticket cannot change epic, owner/title/description/colour limits, viewer, outsider and anonymous limits, archived workspace, and workspace delete. The Phase 2, 3 and 4 smoke scripts still pass.

**Not live-tested** (needs the real Supabase project and a signed-in browser): the epic screens themselves, sign-in, and the migration on your actual database. Please run the checklist above and report anything that looks off.

## Notes / known limits

- An epic page lists up to **500** tickets and the add list shows up to **100** tickets without an epic (a note appears if there are more). Progress itself is counted in the database, so it is not capped.
- Moving a ticket between epics is done on the ticket page, one ticket at a time.
- Epic owner is informational (no notifications). There are no epic roadmaps, burn-up charts or nested epics yet.
- Epics cannot be deleted, only archived.
