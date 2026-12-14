import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AssignedTicketsCard } from "@/components/overview/assigned-tickets-card";
import { MyEpicsCard } from "@/components/overview/my-epics-card";
import { OpenCommentsCard } from "@/components/overview/open-comments-card";
import { PageLoading } from "@/components/ui/page-loading";
import { ROLE_LABELS, canAdmin } from "@/lib/rbac";
import { loadOverviewDashboard } from "@/lib/overview/data";
import {
  getCurrentUser,
  getWorkspaceAccess,
  listWorkspaceStages,
} from "@/lib/workspaces/data";

export default function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading workspace…" />}>
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const [workspace, user] = await Promise.all([
    getWorkspaceAccess(workspaceSlug),
    getCurrentUser(),
  ]);
  if (!workspace || !user) notFound();
  const stages = await listWorkspaceStages(workspace.id);
  const dashboard = await loadOverviewDashboard(workspace.id, user.id, stages);

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
            {workspace.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Welcome back, {dashboard.displayName}. Your role:{" "}
            <strong>{ROLE_LABELS[workspace.role]}</strong>.
          </p>
        </div>
        <Link
          href={`/w/${workspace.slug}/settings/members`}
          className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-2)]"
        >
          {canAdmin(workspace.role) ? "Manage members" : "View members"}
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <AssignedTicketsCard
          workspaceSlug={workspace.slug}
          userId={user.id}
          count={dashboard.assigned.count}
          points={dashboard.assigned.points}
          tickets={dashboard.assigned.tickets.map((ticket) => ({
            id: ticket.id,
            number: ticket.number,
            title: ticket.title,
            points: ticket.points,
          }))}
        />
        <MyEpicsCard workspaceSlug={workspace.slug} epics={dashboard.epics} />
        <OpenCommentsCard workspaceSlug={workspace.slug} comments={dashboard.comments} />
      </div>
    </main>
  );
}
