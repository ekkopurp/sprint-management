import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AddStageForm } from "@/components/workspace/add-stage-form";
import { StageRowItem } from "@/components/workspace/stage-row";
import { cardClass } from "@/components/ui/styles";
import { ticketCountsByStage } from "@/lib/board/data";
import { canAdmin } from "@/lib/rbac";
import { getWorkspaceAccess, listWorkspaceStages } from "@/lib/workspaces/data";
import { PageLoading } from "@/components/ui/page-loading";

export default function StagesPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading stages…" />}>
      <Stages params={params} />
    </Suspense>
  );
}

async function Stages({ params }: { params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await params;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  const stages = await listWorkspaceStages(workspace.id);
  const counts = await ticketCountsByStage(stages);
  const canManage = canAdmin(workspace.role) && !workspace.archived_at;

  return (
    <main className="flex flex-col gap-6">
      <section className={cardClass} aria-labelledby="stages-heading">
        <h2 id="stages-heading" className="text-base font-medium text-[var(--ink)]">
          Board stages
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Every sprint board uses these columns, left to right. Stages marked{" "}
          <strong>finished</strong> count as done in sprint progress and when completing a sprint.
          {canManage
            ? " A stage that still holds tickets cannot be deleted, and the board always keeps at least one finished stage."
            : workspace.archived_at
              ? " This workspace is archived, so stages are read-only."
              : " Only workspace admins can change them."}
        </p>
        <ol className="mt-3 divide-y divide-[var(--border)]">
          {stages.map((stage, index) => (
            <StageRowItem
              key={stage.id}
              workspaceSlug={workspace.slug}
              stage={stage}
              index={index}
              total={stages.length}
              ticketCount={counts.get(stage.id) ?? 0}
              canManage={canManage}
            />
          ))}
        </ol>
      </section>

      {canManage ? (
        <section className={cardClass} aria-label="Add a stage">
          <AddStageForm workspaceSlug={workspace.slug} />
        </section>
      ) : null}
    </main>
  );
}
