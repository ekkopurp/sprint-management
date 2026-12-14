import Link from "next/link";
import { Suspense } from "react";
import { AddEmailToWorkspacesForm } from "@/components/admin/user-access-forms";
import { PageLoading } from "@/components/ui/page-loading";
import { cardClass } from "@/components/ui/styles";
import {
  listAllAppUsers,
  listAllWorkspacesForAdmin,
} from "@/lib/workspaces/data";

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading users…" />}>
      <Users />
    </Suspense>
  );
}

async function Users() {
  const [users, workspaces] = await Promise.all([
    listAllAppUsers(),
    listAllWorkspacesForAdmin(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <section className={cardClass} aria-labelledby="add-email-heading">
        <h2 id="add-email-heading" className="text-base font-medium text-[var(--ink)]">
          Add a person to several workspaces
        </h2>
        <p className="mb-4 mt-1 text-sm text-[var(--muted)]">
          If they already have an account, they are added immediately. If not,
          you get an invite link for each selected workspace.
        </p>
        <AddEmailToWorkspacesForm
          workspaces={workspaces.map((workspace) => ({
            id: workspace.id,
            name: workspace.name,
            archived_at: workspace.archived_at,
          }))}
        />
      </section>

      <section className={cardClass} aria-labelledby="users-heading">
        <h2 id="users-heading" className="text-base font-medium text-[var(--ink)]">
          All users ({users.length})
        </h2>
        {users.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">No accounts yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {users.map((user) => (
              <li
                key={user.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--ink)]">
                    {user.display_name || user.email}
                    {user.is_super_admin ? (
                      <span className="ml-2 text-xs font-normal text-[var(--muted)]">
                        Super Admin
                      </span>
                    ) : null}
                  </p>
                  {user.display_name ? (
                    <p className="truncate text-xs text-[var(--muted)]">{user.email}</p>
                  ) : null}
                </div>
                <Link
                  href={`/admin/users/${user.id}`}
                  className="text-sm font-medium text-[var(--accent)] hover:underline"
                >
                  Manage access
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
