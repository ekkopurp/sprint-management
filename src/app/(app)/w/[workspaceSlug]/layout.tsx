import { Suspense } from "react";
import { notFound } from "next/navigation";
import { WorkspaceNav } from "@/components/layout/workspace-nav";
import { PageLoading } from "@/components/ui/page-loading";
import { getWorkspaceAccess } from "@/lib/workspaces/data";

export default function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading workspace…" />}>
      <WorkspaceGate params={params}>{children}</WorkspaceGate>
    </Suspense>
  );
}

/** Membership gate: non-members (or unknown slugs) get a 404, never workspace data. */
async function WorkspaceGate({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  return (
    <div className="flex flex-1 flex-col gap-6">
      <WorkspaceNav slug={workspace.slug} />
      {workspace.archived_at ? (
        <p
          role="status"
          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          This workspace is archived.{" "}
          {workspace.role === "admin"
            ? "Restore it from Settings → Archive."
            : "Ask an admin to restore it."}
        </p>
      ) : null}
      {children}
    </div>
  );
}
