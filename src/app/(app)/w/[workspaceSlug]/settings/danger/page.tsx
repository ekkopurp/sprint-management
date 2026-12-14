import { Suspense } from "react";
import { notFound } from "next/navigation";
import { cardClass } from "@/components/ui/styles";
import { ArchiveWorkspaceForm } from "@/components/workspace/archive-form";
import { DeleteWorkspaceForm } from "@/components/workspace/delete-workspace-form";
import { canArchiveWorkspace, canDeleteWorkspace } from "@/lib/rbac";
import {
  getCurrentUser,
  getWorkspaceAccess,
  isCurrentUserSuperAdmin,
} from "@/lib/workspaces/data";

export default function ArchivePage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <Archive params={params} />
    </Suspense>
  );
}

async function Archive({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const [workspace, user, isSuperAdmin] = await Promise.all([
    getWorkspaceAccess(workspaceSlug),
    getCurrentUser(),
    isCurrentUserSuperAdmin(),
  ]);
  if (!workspace || !user) notFound();

  if (!canArchiveWorkspace(workspace.role)) {
    return (
      <p className="text-sm text-[var(--muted)]">
        Only workspace admins can archive or restore a workspace.
      </p>
    );
  }

  const archived = Boolean(workspace.archived_at);
  const canDelete = canDeleteWorkspace({
    isSuperAdmin,
    userId: user.id,
    createdBy: workspace.created_by,
    role: workspace.role,
  });

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <section className={cardClass}>
        <h2 className="text-base font-medium text-[var(--ink)]">
          {archived ? "Restore workspace" : "Archive workspace"}
        </h2>
        <p className="mb-4 mt-1 text-sm text-[var(--muted)]">
          {archived
            ? "This workspace is archived and hidden from the switcher. Restore it to bring it back."
            : "Archiving hides the workspace from the switcher. Nothing is deleted, and an admin can restore it any time."}
        </p>
        <ArchiveWorkspaceForm workspaceSlug={workspace.slug} archived={archived} />
      </section>

      {canDelete ? (
        <section className={cardClass}>
          <h2 className="text-base font-medium text-[var(--ink)]">Delete workspace</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--muted)]">
            Deleting removes this workspace and everything in it. This cannot be
            undone. The admin who created the workspace can delete it. A Super
            Admin can delete any workspace.
          </p>
          <DeleteWorkspaceForm
            workspaceSlug={workspace.slug}
            workspaceName={workspace.name}
          />
        </section>
      ) : (
        <p className="text-sm text-[var(--muted)]">
          Only the admin who created this workspace, or a Super Admin, can delete
          it.
        </p>
      )}
    </div>
  );
}
