# Super Admin

Super Admin is an app-wide role. It is separate from the workspace roles Admin, Edit, and View.

## What a Super Admin can do

- See and open every workspace, including ones they did not create and ones they are not a member of. Inside a workspace they have full Admin access.
- Edit any workspace: rename, archive, restore, manage members, and change settings.
- Delete any workspace. Deletion is permanent and removes that workspace’s tickets, sprints, epics, and memberships.
- See every account.
- Add one person to several workspaces at once, and choose the role.
- Remove one person from several workspaces at once.
- Change a person’s role in a workspace.
- Grant or remove Super Admin access. The app keeps at least one Super Admin.
- Add someone by email to several workspaces. Existing accounts are added immediately. An email with no account gets an invite link for each selected workspace.

The Super Admin screens are at `/admin`. The header shows **Manage Users** only for Super Admins.

**Manage Users** (`/admin/users`) is a table of every account. Each row shows the workspaces that person can open and their permission in each one (Admin, Edit, or View). From that table a Super Admin can:

- Add a person by email to one or more workspaces. An existing account is added immediately. An email with no account gets an invite link for each selected workspace.
- Change a permission. The new permission saves as soon as it is chosen.
- Grant access to another workspace.
- Remove access to one workspace.
- Remove a person from every workspace and cancel their pending invites. Their sign-in stays, and Super Admin access is unchanged, so they can be added again.
- Grant or remove Super Admin access.
- Cancel a pending invite that has not been accepted yet.

Open a person’s name for the same controls on a single page, including adding them to several workspaces in one step.

## Workspace creation and deletion

- A Super Admin can create workspaces.
- A workspace Admin can create more workspaces.
- A signed-in person who does not belong to any workspace can create their first one, and becomes its Admin.
- Someone who is only Edit or View, and is not an Admin anywhere, cannot create a workspace.
- The Admin who created a workspace can delete that workspace, while they are still an Admin of it.
- Other workspace Admins can archive a workspace, but cannot delete one they did not create.
- A Super Admin can delete any workspace.

## Make the first Super Admin

Apply `supabase/migrations/20261214140000_super_admin.sql` in the Supabase SQL Editor, or with `npx supabase db push`.

Then use one of these:

1. Set `SUPER_ADMIN_EMAILS` to a comma-separated list of account emails, and set `SUPABASE_SERVICE_ROLE_KEY`. Those accounts become Super Admins the next time they load the signed-in app. Removing an email from the list does not remove Super Admin access.
2. Or, in the SQL Editor, run:

```sql
update public.profiles
set is_super_admin = true
where lower(email) = lower('you@company.com');
```

After the first Super Admin exists, they can grant Super Admin access to other accounts from **Manage Users**.
