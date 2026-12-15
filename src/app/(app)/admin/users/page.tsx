import { Suspense } from "react";
import { AddEmailToWorkspacesForm } from "@/components/admin/user-access-forms";
import { ManageUsersTable } from "@/components/admin/manage-users-table";
import { PendingInvitesTable } from "@/components/admin/pending-invites-table";
import { PageLoading } from "@/components/ui/page-loading";
import { cardClass } from "@/components/ui/styles";
import { ROLE_LABELS } from "@/lib/rbac";
import {
  getCurrentUser,
  listAllAppUsers,
  listAllPendingInvites,
  listAllUserMemberships,
  listAllWorkspacesForAdmin,
} from "@/lib/workspaces/data";
import type { ManageUserRow } from "@/components/admin/manage-users-table";

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading users…" />}>
      <Users />
    </Suspense>
  );
}

async function Users() {
  const [currentUser, users, memberships, workspaces, invites] = await Promise.all([
    getCurrentUser(),
    listAllAppUsers(),
    listAllUserMemberships(),
    listAllWorkspacesForAdmin(),
    listAllPendingInvites(),
  ]);

  const membershipsByUser = new Map<string, ManageUserRow["memberships"]>();
  for (const membership of memberships) {
    const list = membershipsByUser.get(membership.user_id) ?? [];
    list.push(membership);
    membershipsByUser.set(membership.user_id, list);
  }

  const rows: ManageUserRow[] = users.map((user) => ({
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    is_super_admin: user.is_super_admin,
    memberships: membershipsByUser.get(user.id) ?? [],
  }));

  const workspaceChoices = workspaces.map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    archived_at: workspace.archived_at,
  }));

  return (
    <div className="flex flex-col gap-6">
      <section className={cardClass} aria-labelledby="add-user-heading">
        <h2 id="add-user-heading" className="text-base font-medium text-[var(--ink)]">
          Add a user
        </h2>
        <ol className="mb-4 mt-2 list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
          <li>Enter their email and choose one or more workspaces.</li>
          <li>Choose the permission they should have in those workspaces.</li>
          <li>
            If they already have an account, they are added immediately. If not,
            you get an invite link for each workspace. Send each link to them.
          </li>
        </ol>
        <AddEmailToWorkspacesForm workspaces={workspaceChoices} />
      </section>

      <section className={cardClass} aria-labelledby="users-heading">
        <h2 id="users-heading" className="text-base font-medium text-[var(--ink)]">
          All users ({users.length})
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Each row is one account. The middle column lists every workspace they
          can open, with their permission: {ROLE_LABELS.admin}, {ROLE_LABELS.edit},
          or {ROLE_LABELS.view}. Choosing a new permission saves immediately.
          Open a name when you want to add that person to several workspaces at
          once.
        </p>
        <ul className="mb-4 mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--muted)]">
          <li>
            <span className="font-medium text-[var(--ink)]">Admin</span> manages
            members, roles, and workspace settings.
          </li>
          <li>
            <span className="font-medium text-[var(--ink)]">Edit</span> creates and
            changes tickets and sprints.
          </li>
          <li>
            <span className="font-medium text-[var(--ink)]">View</span> can read
            everything and post comments.
          </li>
        </ul>
        <ManageUsersTable
          users={rows}
          workspaces={workspaceChoices}
          currentUserId={currentUser?.id ?? ""}
        />
      </section>

      <section className={cardClass} aria-labelledby="invites-heading">
        <h2 id="invites-heading" className="text-base font-medium text-[var(--ink)]">
          Pending invites ({invites.length})
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          These emails do not have access yet. They join when they open the
          invite link with that same email. Cancel an invite here to take it back.
        </p>
        <PendingInvitesTable invites={invites} />
      </section>
    </div>
  );
}
