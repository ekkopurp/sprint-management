import { Suspense } from "react";
import { notFound } from "next/navigation";
import { cardClass } from "@/components/ui/styles";
import { ArchiveWorkspaceForm } from "@/components/workspace/archive-form";
import { canArchiveWorkspace } from "@/lib/rbac";
import { getWorkspaceAccess } from "@/lib/workspaces/data";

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
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  if (!canArchiveWorkspace(workspace.role)) {
    return (
      <p className="text-sm text-[var(--muted)]">
        Only workspace admins can archive or restore a workspace.
      </p>
    );
  }

  const archived = Boolean(workspace.archived_at);

  return (
    <section className={`${cardClass} max-w-xl`}>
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
  );
}
