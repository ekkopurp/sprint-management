# Backlog split-screen redesign

Plain-language guide for Erin. Auth is still **email + password**.

## What you get

| Feature | Where |
|---------|-------|
| Split Backlog: left = tickets not in a sprint; right = upcoming (planned) sprints | `/w/<workspace>/backlog` |
| Upcoming sprints stacked newest-created on top (empty sprints still shown) | Right column |
| Configurable sprint names (date ranges work well, e.g. `2/18/27 - 3/3/27`) | **+** → Create sprint (or Board sprint form) |
| **Start** on each upcoming sprint → status becomes active, sprint leaves Backlog and shows on Board | Sprint header |
| Drag ticket previews (Admin / Edit): reorder within a list; move between sprints; move to/from general backlog | Split view |
| Page title `Backlog - {workspace name}`; previews show **colored** tags, type (top-right), priority color bar, **all** assignees (photo or initials) | Split view |
| Tag picker: click available chips / selected chips; **+ New tag** with preset colour palette | Create / edit ticket forms |
| Tickets can have **many assignees** (optional — empty is fine, including in an active sprint) | Create / edit ticket, previews, board cards |
| Profile photo upload; assignee chips use the photo when set, else initials | **Account** in the header → `/account` |
| Split view near the top; **Filter and sort** is a slim control | Backlog page |
| **+** on the Overview / Board / Backlog / Epics / Settings tab row → Create ticket, Create sprint, Create epic (Save and Close / Save and Add Another), and Add workspace user (invite link, Admin only) | Workspace tab bar (tickets, sprints, and epics: Admin / Edit; users: Admin) |
| View role: read-only (no drag, no Start, no create) | Same page |
| Ticket click → description/comments modal | **Out of scope** (title still opens ticket page) |

Existing nav (Overview / Backlog / Board / Epics / Settings) and product branding stay as they are. The classic ticket table still appears when you filter to **archived** tickets. Authenticated pages use the **full window width** with only a small side padding (no centered narrow column).

### Who can do what

| | Admin | Edit | View |
|---|:---:|:---:|:---:|
| See the split Backlog | yes | yes | yes |
| Drag tickets / Start sprint / create tickets, upcoming sprints, and epics | yes | yes | no |
| Add a workspace user from **+** (invite link) | yes | no | no |
| Comment on tickets | yes | yes | yes |

## What Erin must run in the Supabase SQL Editor (one time)

Phases 0–6 must already be applied. Run **all four** migrations below (order matters).

If you see `Could not find the table 'public.ticket_assignees' in the schema cache`, the app still shows tickets in the backlog (no assignee chips) until this file is applied:

**`supabase/migrations/20261206120000_ticket_assignees.sql`**

For colored tags (chip picker + coloured chips on the backlog), also apply:

**`supabase/migrations/20261208120000_tag_colors.sql`**

1. Open your Supabase project → **SQL Editor** → **New query**.
2. In Terminal, from the unzipped project folder, copy each file, paste into the SQL Editor (Cmd+V), and click **Run**:

   ```bash
   cd ~/Downloads/sprint-management-cursor-backlog-split-screen-1665
   pbcopy < supabase/migrations/20261205120000_backlog_split_screen.sql
   ```

   Paste → **Run** (`move_backlog_ticket`).

   ```bash
   pbcopy < supabase/migrations/20261206120000_ticket_assignees.sql
   ```

   Paste → **Run** (`ticket_assignees` table + backfill).

   ```bash
   pbcopy < supabase/migrations/20261207120000_profile_avatars.sql
   ```

   Paste → **Run** (`avatars` storage bucket + policies).

   ```bash
   pbcopy < supabase/migrations/20261208120000_tag_colors.sql
   ```

   Paste → **Run** (tag colour palette + backfill; keeps `tags` / `ticket_tags` RLS aligned).

3. Refresh PostgREST’s schema cache (required after creating `ticket_assignees` / updating tags). New SQL Editor query → paste → **Run**:

   ```sql
   NOTIFY pgrst, 'reload schema';
   ```

4. (Optional checks) New query → **Run**:

   ```sql
   select proname from pg_proc where proname = 'move_backlog_ticket';
   select to_regclass('public.ticket_assignees');
   select id, public from storage.buckets where id = 'avatars';
   select count(*) filter (where color is not null) from public.tags;
   ```

All migration scripts are safe to run more than once. Tickets with zero assignees always stay visible on the left (general backlog). Missing tags tables show an amber notice — never a blank backlog.

## Step-by-step local test (ZIP — no git)

All commands go in the **Terminal** app. (In Cursor, **Cmd+N** opens a new agent chat, not a new file. There is no sidebar **New File** — use Terminal or Save As from an existing file.)

**Get the code**

1. On the GitHub PR page, click the green **Code** button → **Download ZIP**.
2. Double-click the ZIP in Downloads to unzip.
3. Copy `.env.local` from your previous phase folder into the new folder (hidden file: Finder **Cmd+Shift+.**). Exact copy steps:

   ```bash
   ls ~/Documents | grep -i sprint
   # Pick the folder you used for Phase 6 (name may vary). Example:
   PREV=~/Documents/sprint-management-cursor-phase-6-polish-hardening-b051
   NEW=~/Downloads/sprint-management-cursor-backlog-split-screen-1665
   ls -la "$PREV/.env.local"
   cp "$PREV/.env.local" "$NEW/.env.local"
   ls -la "$NEW/.env.local"
   ```

   If your Phase 6 folder lives somewhere else, change `PREV` after the `ls` check. No new env keys are required for this change.

4. Install and run:

   ```bash
   cd ~/Downloads/sprint-management-cursor-backlog-split-screen-1665
   npm install
   ```

5. Run the SQL migration above, then:

   ```bash
   npm run dev
   ```

6. Open <http://localhost:3000> and sign in as **Admin**. For the View-role check, use the Phase 2 view account in a private window.

Stop the server with Ctrl+C in Terminal.

**A. Split layout**

1. Open **Backlog**. The split view should sit near the top (no big create panels). **Filter and sort** is a slim button.
2. Use **+** on the tab row → **Create sprint**, name like `2/18/27 - 3/3/27` (optional dates), then **Save and Close**. It appears on the right even with **0** tickets.
3. Create a second upcoming sprint (**Save and Add Another** works too). The **newest** one is at the **top**.
4. Use **+** → **Create epic**, name it, then **Save and Close**. It shows on **Epics**. **Save and Add Another** keeps the dialog open for a second epic.
5. As **Admin**, use **+** → **Add workspace user**, enter an email and role, then **Create invite link**. Copy the link from the dialog (it is not emailed). **Edit** does not see this item.

**B. Drag and drop (Admin / Edit)**

1. Use **+** → **Create ticket** (multi-assignee checkboxes) to add a few tickets, or use existing ones.
2. Drag a ticket into an upcoming sprint; drag between sprints; drag back to the left backlog; reorder within a list.
3. As **View**, confirm there is no drag, no Start, and no **+** create menu.

**C. Start**

1. On an upcoming sprint header, press **Start**. The sprint disappears from Backlog and appears under **Board** as active.

## Notes

- Tickets already in an **active** sprint stay on the Board; they do not appear in this Backlog split.
- Default sort is **Manual order (drag)** so list order matches what you drag.
