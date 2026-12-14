import { Suspense } from "react";
import { AdminWorkspaceCard } from "@/components/admin/workspace-admin-forms";
import { PageLoading } from "@/components/ui/page-loading";
import { listAllWorkspacesForAdmin } from "@/lib/workspaces/data";

export default function AdminWorkspacesPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading workspaces…" />}>
      <Workspaces />
    </Suspense>
  );
}

async function Workspaces() {
  const workspaces = await listAllWorkspacesForAdmin();
  if (workspaces.length === 0) {
    return <p className="text-sm text-[var(--muted)]">No workspaces yet.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {workspaces.map((workspace) => (
        <AdminWorkspaceCard key={workspace.id} workspace={workspace} />
      ))}
    </div>
  );
}
