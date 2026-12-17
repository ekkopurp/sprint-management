import { Suspense } from "react";
import { notFound } from "next/navigation";
import { WorkspaceNav } from "@/components/layout/workspace-nav";
import { PageLoading } from "@/components/ui/page-loading";
import { canEditTickets, canManageMembers } from "@/lib/rbac";
import { listWorkspaceSprintGroups } from "@/lib/sprint-groups/data";
import { listEpicOptions, listSprints, listWorkspaceTags } from "@/lib/tickets/data";
import { getWorkspaceAccess, listWorkspaceMembers } from "@/lib/workspaces/data";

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

  const canCreate = canEditTickets(workspace.role) && !workspace.archived_at;
  const canInvite = canManageMembers(workspace.role) && !workspace.archived_at;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <Suspense
        fallback={
          <WorkspaceNav slug={workspace.slug} canCreate={false} canInvite={false} />
        }
      >
        <WorkspaceNavLoaded
          workspaceId={workspace.id}
          slug={workspace.slug}
          canCreate={canCreate}
          canInvite={canInvite}
        />
      </Suspense>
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

async function WorkspaceNavLoaded({
  workspaceId,
  slug,
  canCreate,
  canInvite,
}: {
  workspaceId: string;
  slug: string;
  canCreate: boolean;
  canInvite: boolean;
}) {
  const createProps = canCreate ? await loadCreateProps(workspaceId) : undefined;
  return (
    <WorkspaceNav
      slug={slug}
      canCreate={canCreate}
      canInvite={canInvite}
      createProps={createProps}
    />
  );
}

async function loadCreateProps(workspaceId: string) {
  const [members, sprints, epics, tagResult, groupResult] = await Promise.all([
    listWorkspaceMembers(workspaceId),
    listSprints(workspaceId),
    listEpicOptions(workspaceId),
    listWorkspaceTags(workspaceId),
    listWorkspaceSprintGroups(workspaceId),
  ]);
  return {
    members,
    sprints: sprints.filter((s) => s.status === "planned" || s.status === "active"),
    epics,
    tags: tagResult.tags,
    tagsUnavailable: tagResult.unavailable,
    sprintGroups: groupResult.groups,
    sprintGroupsUnavailable: groupResult.unavailable,
  };
}
