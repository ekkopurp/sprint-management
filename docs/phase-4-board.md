# Phase 4 — Sprint board (Kanban)

Plain-language guide for Erin. Auth is still **email + password**. Nothing here needs new `.env.local` values.

## What you get

| Feature | Where |
|---------|-------|
| Planned and completed sprints, listed under the board | `/w/<workspace>/board` |
| Create a sprint (name, goal, optional dates, optional "start right away") | Board page, **New sprint** |
| Kanban of every active sprint: shared stage columns, one row per sprint, cards stay aligned | `/w/<workspace>/board` |
| Drag a card to another stage, or between two cards to reorder (the **Move…** menu on each card does the same without a mouse) | Sprint board |
| Start a sprint (planned to active) and complete it (with a prompt for unfinished tickets) | Sprint board |
| Add tickets from the backlog to a sprint, or send a card back to the backlog / another sprint | Sprint row **+**, or **Move…** on a card |
| Edit or complete a sprint | Sprint row, **Edit** and **Complete** buttons (dialogs) |
| Manage the board stages: rename, "counts as finished", reorder, add, delete | `/w/<workspace>/settings/stages` (tab **Board stages**) |
| **Board** item in the workspace menu strip (Overview, Board, Backlog, Settings) | under the top bar |

### Choices already made

- **Several sprints can be active at once.** **Board** shows every active sprint in one kanban: the stage columns stay at the top, and each sprint is a row underneath. Planned and completed sprints sit in **Planned and completed** under the board. Opening an active sprint link lands on that row.
- A new sprint is **Planned**. You can fill it with tickets, then press **Start sprint**. Cards only move between stages while the sprint is **Active**.
- A ticket counts as **done** when it sits in a stage marked "counts as finished" (by default **Done**). Progress is shown by points; if nothing has points, by ticket count.
- When you **Complete sprint** and tickets are unfinished, the app asks what to do and never decides for you: move them to the backlog, move them to another planned/active sprint, or leave them in the (now read-only) sprint. Finished tickets always stay with the sprint as its history.
- Moving a ticket to the backlog keeps its stage (it simply has no sprint).
- Completed sprints are read-only. Sprints are never deleted.

### Who can do what

| | Admin | Edit | View |
|---|:---:|:---:|:---:|
| See the board, sprints and stages | yes | yes | yes |
| Create / edit / start / complete sprints, move cards, add tickets to a sprint | yes | yes | no |
| Add, rename, reorder, delete stages | yes | no | no |
| Comment on tickets (open a card's ticket) | yes | yes | yes |
| Anything in an **archived** workspace | read-only | read-only | read-only |

Rules enforced **in the database** (not just the screens), in `supabase/migrations/20261202120000_phase4_sprint_board.sql`:

- **Stage moves:** a ticket can only move between stages of its own workspace, and only while its sprint is **active** (or it has no sprint). Cards in planned or completed sprints cannot change stage. Archived tickets cannot move.
- **Moving and ordering** go through one database function (`move_ticket`) that puts the card exactly where it was dropped and keeps the order stable even if positions tie. Viewers are refused.
- **Sprint rules:** status only goes planned to active to completed (never backwards); a completed sprint cannot be edited or reopened; the end date cannot be before the start date; the goal is at most 500 characters.
- **Complete sprint** (`complete_sprint`) is all-or-nothing: the unfinished tickets are handled and the sprint is closed in one step. Moving them requires a target sprint in the same workspace that is planned or active.
- **Stages:** names are unique per workspace (ignoring upper/lower case) and at most 40 characters; reordering is atomic; a stage that still holds tickets cannot be deleted; the workspace must always keep at least one finished stage and at least one stage.

## What Erin must run in the Supabase SQL Editor (one time)

Phases 0, 2 and 3 must already be applied.

1. Open your Supabase project, then **SQL Editor**, then **New query**.
2. Get the SQL onto your clipboard. In Terminal, from the project folder, run:

   ```bash
   pbcopy < supabase/migrations/20261202120000_phase4_sprint_board.sql
   ```

   (To read it first instead: `open -e supabase/migrations/20261202120000_phase4_sprint_board.sql` opens it in TextEdit.)
3. Paste into the SQL Editor (Cmd+V) and click **Run**. You should see **Success. No rows returned.**
4. (Optional check) run: `select proname from pg_proc where proname in ('move_ticket','complete_sprint','reorder_kanban_stages');` — you should see **3 rows**.

It is safe to run more than once. With the Supabase CLI instead: `npx supabase db push`.

## Step-by-step local test

All commands go in the Terminal app. (In Cursor, Cmd+N opens a new agent chat, not a new file, so use Terminal or Finder as described.)

**Get the code (no git needed)**

1. In your browser open <https://github.com/ekkopurp/sprint-management/tree/cursor/phase-4-sprint-board-5e38>, click the green **Code** button, then **Download ZIP**.
2. Double-click the ZIP in Downloads to unzip it. You get a folder like `sprint-management-cursor-phase-4-sprint-board-5e38`.
3. Copy your existing `.env.local` from the folder you used for Phase 3 into the new folder. (It is a hidden file: in Finder press **Cmd+Shift+.** to show hidden files.)
4. In Terminal (adjust the path if you unzipped somewhere else):

   ```bash
   cd ~/Downloads/sprint-management-cursor-phase-4-sprint-board-5e38
   npm install
   ```

5. Run the SQL migration above, then:

   ```bash
   npm run dev
   ```

6. Open <http://localhost:3000> and sign in. Use a workspace where you are **Admin** and that has a few tickets from Phase 3 (create 4 or 5 in the Backlog first if it is empty; give a couple a size). For step F you need a second account with the **View** role.

Stop the server any time with Ctrl+C in Terminal.

**A. Sprints**

1. Click **Board** in the strip under the top bar. The stage columns are already at the top. Open **New sprint**: name "Sprint 1", goal "Ship login", start/end dates a week apart, leave "start right away" unticked → **Create sprint**. Sprint 1 is listed under **Planned and completed**.
2. Create **Sprint 2** the same way, but tick **Start the sprint right away**. It appears as a row on the board.
3. Open Sprint 1 (click its name under **Planned and completed**). A note says it has not started, and the row has **Start**.

**B. Fill and start a sprint**

1. On Sprint 1 press **+** and click **Add to sprint** on 3 or 4 tickets. They appear in the **To Do** column and the sprint row’s counts update.
2. Try dragging a card: nothing moves yet because the sprint is planned (stage moves are only allowed in an active sprint).
3. Click **Start**. Sprint 1 joins the active board, and its cards can move between columns.

**C. Drag and reorder**

1. Drag a card from **To Do** into **In Progress**. It moves right away and stays after you reload the page.
2. Drag a card and drop it **between two** cards in a column: it lands exactly there. Reload to confirm the order stuck.
3. Open **Move…** on a card, pick **Done**: the card moves and the progress bar and "% complete" update.
4. Click a card's title to open its ticket page and then use the browser Back button.
5. On a card use the sprint dropdown to send it to **Backlog**: it leaves the board. Add it back from **+** on the sprint row.

**D. Complete a sprint**

1. With at least one ticket still not in **Done**, press **Complete** on that sprint’s row. It lists the unfinished tickets and offers three choices. Nothing is chosen for you, and **Complete sprint** will not work until you pick one.
2. Choose **Move them to another sprint**, pick Sprint 2, then **Complete sprint**. Check that Sprint 1 is now **Completed** and read-only (cards cannot be dragged, no Start/Complete buttons), and the unfinished tickets are in Sprint 2.
3. Optionally repeat with a new sprint and try the other two choices (**back to the backlog**, **leave them in this sprint**).

**E. Board stages (Admin)**

1. Go to **Settings**, then the **Board stages** tab. You see the stages with ticket counts.
2. Add a stage called "Blocked". Rename it to "On hold", move it up with ↑ and tick or untick **Counts as finished**, then press **Save** on that row.
3. Open the Board: the column is there in the new position. Move a card into it.
4. Try deleting a stage that has tickets: the button is disabled. Delete the empty "On hold" stage.

**F. View role and archived workspace**

1. Sign in as the **View** user (private window). They can open **Board**, sprints and stages, but there is no New sprint form, no Start/Complete, no drag and no Move menu, and the Board stages tab is read-only. They can open a ticket and post a comment.
2. As admin archive the workspace (Settings, Archive). The Board and Board stages become read-only for everyone. Restore it afterwards.

## Verification status

Checked automatically:

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` (86 unit tests, 30 new: board columns/move/totals/drop position, sprint form and complete-choice rules, stage rules) — pass.
- **Database rules on a throwaway local Postgres 16** with the Phase 0, 2, 3 and 4 migrations (`supabase/tests/run_phase4_smoke.sh`, Phase 4 applied twice to prove it is safe to re-run): moves and ordering (append, reorder, tied positions, stale neighbour), planned/completed/archived-ticket blocks, viewer limits, sprint lifecycle, all four `complete_sprint` choices, stage rename/duplicate/length/reorder/delete rules, archived workspace, workspace delete cascade, and anonymous denial.

**Not live-tested** (needs the real Supabase project and a signed-in browser): the board screens themselves, in particular the mouse drag-and-drop interaction, sign-in, and the migration on your actual database. Please run the checklist above and report anything that looks off.

## Notes / known limits

- A sprint board shows up to **500** tickets (a note appears if there are more). The sprint index totals read up to 1,000 tickets in total.
- Drag and drop uses the browser's built-in feature, so it needs a mouse or trackpad. On touch screens and for keyboard users use the **Move…** menu on a card.
- No WIP limits, burndown charts or sprint reports yet. Active sprints share one board, one row each. Epics have their own screen from Phase 5 (see phase-5-epics.md).
- Stage names cannot be changed to a duplicate; stages cannot be deleted while they hold tickets (including tickets in completed sprints or the backlog).
- Sprints cannot be deleted or reopened.
