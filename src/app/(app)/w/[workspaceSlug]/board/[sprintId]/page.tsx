import { Suspense } from "react";
import { SprintBoardScreen } from "@/components/board/sprint-board-screen";
import { PageLoading } from "@/components/ui/page-loading";
import type { RawSearchParams } from "@/lib/tickets/filters";

export default function SprintBoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; sprintId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading board…" />}>
      <SprintBoardView params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SprintBoardView({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; sprintId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { workspaceSlug, sprintId } = await params;
  const { epic, assignee, group } = await searchParams;
  return (
    <SprintBoardScreen
      workspaceSlug={workspaceSlug}
      sprintId={sprintId}
      epicRaw={epic}
      assigneeRaw={assignee}
      groupRaw={group}
    />
  );
}
