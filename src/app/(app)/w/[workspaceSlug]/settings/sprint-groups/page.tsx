import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AddSprintGroupForm } from "@/components/workspace/add-sprint-group-form";
import { SprintGroupRow } from "@/components/workspace/sprint-group-row";
import { PageLoading } from "@/components/ui/page-loading";
import { cardClass } from "@/components/ui/styles";
import { canAdmin } from "@/lib/rbac";
import { listWorkspaceSprintGroups } from "@/lib/sprint-groups/data";
import { SPRINT_GROUPS_UNAVAILABLE_NOTICE } from "@/lib/sprint-groups/rules";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceAccess } from "@/lib/workspaces/data";

export default function SprintGroupsPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading sprint groups…" />}>
      <SprintGroups params={params} />
    </Suspense>
  );
}

async function ticketCountsByGroup(groupIds: readonly string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!groupIds.length) return counts;
  const supabase = await createClient();
  const { data } = await supabase
    .from("ticket_sprint_groups")
    .select("sprint_group_id")
    .in("sprint_group_id", [...groupIds]);
  for (const row of data ?? []) {
    const id = row.sprint_group_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

async function SprintGroups({ params }: { params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await params;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  const { groups, unavailable } = await listWorkspaceSprintGroups(workspace.id);
  const counts = await ticketCountsByGroup(groups.map((group) => group.id));
  const canManage = canAdmin(workspace.role) && !workspace.archived_at;

  return (
    <main className="flex flex-col gap-6">
      <section className={cardClass} aria-labelledby="sprint-groups-heading">
        <h2 id="sprint-groups-heading" className="text-base font-medium text-[var(--ink)]">
          Sprint groups
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Sub-teams that share this backlog and sprint board. A ticket can belong to more than one
          group. The label is only for filtering: it does not change who can see or edit a ticket.
          {canManage
            ? " Archive a group to hide it from the filter. Delete is available only when no ticket still uses the name."
            : workspace.archived_at
              ? " This workspace is archived, so sprint groups are read-only."
              : " Only workspace admins can add or rename them."}
        </p>
        {unavailable ? (
          <p
            role="status"
            className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
          >
            {SPRINT_GROUPS_UNAVAILABLE_NOTICE}
          </p>
        ) : groups.length ? (
          <ol className="mt-3 divide-y divide-[var(--border)]">
            {groups.map((group) => (
              <SprintGroupRow
                key={group.id}
                workspaceSlug={workspace.slug}
                group={group}
                ticketCount={counts.get(group.id) ?? 0}
                canManage={canManage}
              />
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-[var(--muted)]">No sprint groups yet.</p>
        )}
      </section>

      {canManage && !unavailable ? (
        <section className={cardClass} aria-label="Add a sprint group">
          <AddSprintGroupForm workspaceSlug={workspace.slug} />
        </section>
      ) : null}
    </main>
  );
}
