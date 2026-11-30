# Phase 2 — Workspaces, roles, invites, onboarding

Plain-language guide for Erin. Auth is still **email + password** (Google SSO is deferred).

## What you get

| Feature | Where |
|---------|-------|
| Create a workspace (you become **admin**; the 7 default board stages are added; only **Done** counts as finished) | `/onboarding` |
| Onboarding screen for people with no workspace (also lists invitations waiting for your email) | `/onboarding` |
| Workspace switcher (top bar). Archived workspaces are hidden from it | header |
| Workspace home (shows your role and the 7 stages) | `/w/<workspace>` |
| Settings → General (rename) | `/w/<workspace>/settings` |
| Settings → Members (invite, change roles, remove, cancel invites) | `/w/<workspace>/settings/members` |
| Settings → Archive (archive / restore; admin only) | `/w/<workspace>/settings/danger` |
| Accept an invite from a link, after signing in or signing up | `/invite/<token>` |

### Who can do what

| | Admin | Edit | View |
|---|:---:|:---:|:---:|
| See the workspace, members, stages | yes | yes | yes |
| Post comments (used from Phase 3) | yes | yes | yes |
| Create/change tickets & sprints (used from Phase 3–4) | yes | yes | no |
| Invite people, change roles, remove members | yes | no | no |
| Rename, archive, or restore the workspace | yes | no | no |

Rules enforced **in the database** (not just the screens):

- You cannot remove or demote the **last admin** of a workspace.
- Only an admin can change roles, invite, archive, or rename.
- An invite only works for the **email address it was sent to**, once, before it expires (**14 days**).
- The same email can have pending invites in several workspaces at once.

## Invites: no real email yet (copy the link)

Sending real email is **not set up yet**. Instead, when an admin creates an invite the app shows a **link to copy** and send yourself (Slack, email, etc.).

- The link is shown **once**. Only a scrambled (hashed) version is stored. Lost it? Use **New link** next to the pending invite (this cancels the old link).
- Links expire after 14 days. Admins can **Cancel invite** any time.

### What is needed for real email delivery (later)

1. Pick a sending service (for example Resend, Postmark, or SendGrid — or your own SMTP) and create an API key.
2. Verify a sending domain (SPF/DKIM DNS records, usually done by whoever manages the domain).
3. Add the key as a **server-only** secret (for example `RESEND_API_KEY`) in `.env.local` and Vercel.
4. Small code change in `src/lib/actions/invite-actions.ts`: after the invite row is created, send an email containing the link. The copy-link box can stay as a fallback.

Supabase's built-in auth emails (sign-up confirmation) are separate and do not send invite emails.

## What Erin must run in the Supabase SQL Editor (one time)

Phase 0 already created the tables and security rules. Phase 2 needs **one small new migration** for things that were missing:

- a rule that blocks removing/demoting the last admin;
- secure functions so an invited person (who is not yet a member and so cannot read the invites table) can open and accept an invite: `preview_invite`, `accept_invite`, `accept_invite_by_id`, `list_my_pending_invites`.

Steps:

1. Open your Supabase project → **SQL Editor** → **New query**.
2. Open the file `supabase/migrations/20261130120000_phase2_workspaces_invites.sql` from the project folder, copy **all** of it, paste it into the editor.
3. Click **Run**. You should see **Success. No rows returned.**
4. (Optional check) run: `select proname from pg_proc where proname in ('accept_invite','preview_invite','list_my_pending_invites','accept_invite_by_id');` — you should see 4 rows.

It is safe to run more than once. If you use the Supabase CLI instead: `npx supabase db push`.

Phase 0 must already be applied (it is, if sign-up worked in Phase 1).

## Supabase Auth settings for the invite flow

In Supabase → **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:3000` (local) / your Vercel URL (production).
- **Redirect URLs:** add `http://localhost:3000/**` (and `https://YOUR_VERCEL_HOST/**`). The `/**` is new in Phase 2: sign-up confirmation emails now include `?next=/invite/...` so people land back on their invite.

Optional `.env.local` line so invite links always use the right address (otherwise the app uses the address in your browser):

```bash
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

## Step-by-step local test

You need **two accounts** to test invites. Use two different emails you can receive mail at (Gmail “plus” addresses work, e.g. `you+member@gmail.com`), and a second browser or a private/incognito window for the second person.

**Get the code**

```bash
cd ~/Documents/sprint-management-main
git fetch origin
git checkout cursor/phase-2-workspaces-rbac-1049
npm install
```

(If your folder is not a git checkout, download the branch as a ZIP from the PR page and copy over your `.env.local`.)

Run the SQL migration above, then:

```bash
npm run dev
```

Open <http://localhost:3000>.

**A. Create a workspace (admin)**

1. Sign in with your first account. With no workspace you land on **/onboarding**.
2. Type a name (e.g. “Team Alpha”) → **Create workspace**.
3. You land on the workspace home. Check: your role says **Admin**, and **7 stages** are listed: To Do, In Progress, Staging/QA, PR for Review, Waiting for Deploy, Deployed (PO to Check), Done ✓ (only Done is ticked).
4. Open the header switcher: Team Alpha is listed. **+ Create workspace** opens a second-workspace form (try creating “Team Beta”).

**B. Invite someone**

1. Workspace → **Manage members** (or Settings → Members).
2. Enter the second account’s email, pick **Edit**, click **Create invite link**. Copy the link.
3. In the second browser (signed out), paste the link. You see “You have been invited”.
   - Click **Create account** (or **Sign in** if it already exists) using **exactly the invited email**. After confirming email (if required) and signing in, you return to the invite page.
4. Click **Join Team Alpha**. You land in the workspace with role **Edit**.
5. Back as admin: Members now lists both people; the invite is gone from Pending.

**C. Roles and protections**

1. As admin change the second person to **View** → **Save role**. As that person, reload Members: no invite box, no role dropdowns (read-only), and Settings has no **Archive** tab.
2. As admin, try changing **yourself** to Edit while you are the only admin → you get “A workspace must keep at least one admin”. Same for **Remove** on yourself.
3. Promote the second person to **Admin**, then you can demote yourself.
4. Invite a third email, then use **New link** (old link stops working) and **Cancel invite** (link says “Invite cancelled”).
5. Open an invite link while signed in as a **different** email → “Wrong account” with a sign-out button.
6. Same email invited to two workspaces: create invites for the same email in Team Alpha and Team Beta, sign in as that person → **/onboarding** shows both under “Invitations waiting for you” with **Join** buttons.

**D. Archive**

1. Settings → **Archive** → **Archive workspace** → confirm. The workspace disappears from the switcher (admins see it under **Show archived**).
2. **Restore workspace** brings it back.
3. Sign in as a user with **no** workspaces → you are sent to **/onboarding**.

## Verification status

Checked automatically (no Supabase secrets in the build environment):

- `npm run lint`, `npx tsc --noEmit`, `npm run build` — pass.
- `npm test` — 26 unit tests (slugs, invite tokens/expiry, role rules, redirect safety).
- **Database rules tested on a throwaway local Postgres 16** with the Phase 0 + Phase 2 migrations and a stand-in `auth` schema (`supabase/tests/run_phase2_smoke.sh`): creator becomes admin; 7 stages in order, only Done `is_done`; duplicate slug rejected; same email invited to 2 workspaces; outsider cannot read invites/workspaces or accept someone else’s invite; expired/used invites rejected; view can comment but cannot create tickets or archive; last admin cannot be removed/demoted; anon cannot call invite functions.
- Signed-out behavior of `/invite/<token>`, `/onboarding`, `/w/...` checked against a running production build.

**Not live-tested** (needs real Supabase credentials and a browser session): sign-in/sign-up round trip into an invite, Server Actions against the real Supabase project, Supabase redirect-URL allow-list behavior, and the copy-link button in a real browser. Please run the checklist above and report anything that looks off.

## Notes / known limits

- `/home` sends you to your first active workspace (alphabetical); remembering the last-used one can come later.
- Members cannot leave a workspace on their own yet (an admin removes them).
- Archived workspaces are still reachable by direct link (shown with an “archived” banner); ticket features in later phases should treat archived workspaces as read-only.
- Expired invites are detected on use/display; a cleanup job is planned for Phase 6.
- `SUPABASE_SERVICE_ROLE_KEY` is **not** used by Phase 2. All access goes through the signed-in user and the database security rules.
