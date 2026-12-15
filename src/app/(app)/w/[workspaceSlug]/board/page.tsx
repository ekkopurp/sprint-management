import { Suspense } from "react";
import { SprintBoardScreen } from "@/components/board/sprint-board-screen";
import { PageLoading } from "@/components/ui/page-loading";
import type { RawSearchParams } from "@/lib/tickets/filters";

export default function BoardIndexPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading sprints…" />}>
      <BoardIndex params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function BoardIndex({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { workspaceSlug } = await params;
  const { epic, assignee, group } = await searchParams;
  return (
    <SprintBoardScreen
      workspaceSlug={workspaceSlug}
      epicRaw={epic}
      assigneeRaw={assignee}
      groupRaw={group}
    />
  );
}
