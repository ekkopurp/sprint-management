import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  AddUserToWorkspacesForm,
  MembershipRoleForm,
  RemoveUserFromWorkspacesForm,
  SuperAdminToggle,
} from "@/components/admin/user-access-forms";
import { PageLoading } from "@/components/ui/page-loading";
import { cardClass } from "@/components/ui/styles";
import { ROLE_LABELS } from "@/lib/rbac";
import {
  getAppUser,
  listAllWorkspacesForAdmin,
  listMembershipsForUser,
} from "@/lib/workspaces/data";
import { isUuid } from "@/lib/tickets/options";

export default function AdminUserPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading user…" />}>
      <UserDetail params={params} />
    </Suspense>
  );
}

async function UserDetail({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  if (!isUuid(userId)) notFound();

  const user = await getAppUser(userId);
  if (!user) notFound();

  const [memberships, workspaces] = await Promise.all([
    listMembershipsForUser(user.id),
    listAllWorkspacesForAdmin(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/users" className="text-sm text-[var(--accent)] hover:underline">
          Back to Manage Users
        </Link>
        <h2 className="mt-2 text-lg font-semibold text-[var(--ink)]">
          {user.display_name || user.email}
        </h2>
        <p className="text-sm text-[var(--muted)]">{user.email}</p>
      </div>

      <section className={cardClass} aria-labelledby="super-admin-heading">
        <h3 id="super-admin-heading" className="mb-2 text-base font-medium text-[var(--ink)]">
          Super Admin access
        </h3>
        <p className="mb-3 text-sm text-[var(--muted)]">
          Super Admins can manage every user and every workspace.
        </p>
        <SuperAdminToggle userId={user.id} enabled={user.is_super_admin} />
      </section>

      <section className={cardClass} aria-labelledby="memberships-heading">
        <h3 id="memberships-heading" className="text-base font-medium text-[var(--ink)]">
          Current workspaces ({memberships.length})
        </h3>
        {memberships.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">Not in any workspace.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {memberships.map((membership) => (
              <li
                key={membership.member_id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <Link
                    href={`/w/${membership.workspace_slug}`}
                    className="text-sm font-medium text-[var(--ink)] hover:underline"
                  >
                    {membership.workspace_name}
                  </Link>
                  <p className="text-xs text-[var(--muted)]">
                    {ROLE_LABELS[membership.role]}
                    {membership.archived_at ? " · archived" : ""}
                  </p>
                </div>
                <MembershipRoleForm membership={membership} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardClass} aria-labelledby="add-workspaces-heading">
        <h3 id="add-workspaces-heading" className="mb-2 text-base font-medium text-[var(--ink)]">
          Add to workspaces
        </h3>
        <p className="mb-3 text-sm text-[var(--muted)]">
          Select one or more workspaces. If this person is already a member,
          their role in those workspaces is updated.
        </p>
        <AddUserToWorkspacesForm
          userId={user.id}
          workspaces={workspaces.map((workspace) => ({
            id: workspace.id,
            name: workspace.name,
            archived_at: workspace.archived_at,
          }))}
        />
      </section>

      <section className={cardClass} aria-labelledby="remove-workspaces-heading">
        <h3 id="remove-workspaces-heading" className="mb-2 text-base font-medium text-[var(--ink)]">
          Remove from workspaces
        </h3>
        <RemoveUserFromWorkspacesForm userId={user.id} memberships={memberships} />
      </section>
    </div>
  );
}
