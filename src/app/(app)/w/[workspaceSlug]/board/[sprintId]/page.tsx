import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AddToSprintButton } from "@/components/board/add-to-sprint-button";
import { CompleteSprintPanel } from "@/components/board/complete-sprint-panel";
import { SprintBoard } from "@/components/board/sprint-board";
import { SprintForm } from "@/components/board/sprint-form";
import { SprintStatusBadge } from "@/components/board/sprint-status-badge";
import { SprintSwitcher } from "@/components/board/sprint-switcher";
import { BoardEpicFilterForm } from "@/components/board/epic-filter";
import { StartSprintButton } from "@/components/board/start-sprint-button";
import { PriorityBadge, SizeBadge, TypeBadge } from "@/components/backlog/badges";
import { cardClass } from "@/components/ui/styles";
import { filterByEpic, parseBoardEpicFilter } from "@/lib/board/epic-filter";
import { percentDone, summarizeBoard, unfinishedTickets } from "@/lib/board/columns";
import {
  BACKLOG_CANDIDATE_LIMIT,
  BOARD_TICKET_LIMIT,
  getSprintRecord,
  listBacklogCandidates,
  listBoardTickets,
  listSprintRecords,
} from "@/lib/board/data";
import { canEditTickets } from "@/lib/rbac";
import { otherOpenSprints } from "@/lib/sprints/rules";
import type { RawSearchParams } from "@/lib/tickets/filters";
import { listEpicOptions } from "@/lib/tickets/data";
import { isUuid } from "@/lib/tickets/options";
import {
  getWorkspaceAccess,
  listWorkspaceMembers,
  listWorkspaceStages,
} from "@/lib/workspaces/data";
import type { BoardEpic } from "@/types/app";
import { PageLoading } from "@/components/ui/page-loading";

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
  const epicFilter = parseBoardEpicFilter((await searchParams).epic);
  if (!isUuid(sprintId)) notFound();

  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();
  const sprint = await getSprintRecord(workspace.id, sprintId);
  if (!sprint) notFound();

  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const canChangeStage = canEdit && sprint.status === "active";
  const canMoveSprint = canEdit && sprint.status !== "completed";

  const [stages, sprints, { tickets, truncated }, members, candidates, epicOptions] = await Promise.all([
    listWorkspaceStages(workspace.id),
    listSprintRecords(workspace.id),
    listBoardTickets(workspace.id, sprint.id),
    listWorkspaceMembers(workspace.id),
    canMoveSprint ? listBacklogCandidates(workspace.id) : Promise.resolve([]),
    listEpicOptions(workspace.id),
  ]);

  const totals = summarizeBoard(stages, tickets);
  const unfinished = unfinishedTickets(stages, tickets);
  const percent = percentDone(totals);
  const assigneesById = Object.fromEntries(
    members.map((m) => [
      m.user_id,
      {
        user_id: m.user_id,
        email: m.email,
        display_name: m.display_name,
        avatar_url: m.avatar_url,
      },
    ]),
  );
  const epicsById: Record<string, BoardEpic> = Object.fromEntries(
    epicOptions.map((e) => [
      e.id,
      { id: e.id, title: e.title, color: e.color ?? null, archived: Boolean(e.archived) },
    ]),
  );
  const shownTickets = filterByEpic(tickets, epicFilter);
  const epicsInSprint = new Set(tickets.map((t) => t.epic_id).filter(Boolean));
  const filterEpics = epicOptions.filter(
    (e) => !e.archived || epicsInSprint.has(e.id) || e.id === epicFilter,
  );

  return (
    <main className="flex flex-col gap-5">
      <SprintSwitcher workspaceSlug={workspace.slug} sprints={sprints} currentId={sprint.id} />

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">{sprint.name}</h1>
          <SprintStatusBadge status={sprint.status} />
        </div>
        {sprint.goal ? <p className="text-sm text-[var(--ink)]">Goal: {sprint.goal}</p> : null}
        <p className="text-xs text-[var(--muted)]">
          {sprint.starts_on || sprint.ends_on
            ? `${sprint.starts_on ?? "?"} → ${sprint.ends_on ?? "?"}`
            : "No dates set"}
        </p>
      </header>

      <section
        aria-label="Sprint progress"
        className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-white p-3"
      >
        <p className="text-sm text-[var(--ink)]" data-testid="sprint-summary">
          <strong>{totals.tickets}</strong> {totals.tickets === 1 ? "ticket" : "tickets"}
          {totals.points ? <> · <strong>{totals.points}</strong> points</> : null} ·{" "}
          <strong>{totals.doneTickets}</strong> done
          {totals.donePoints ? ` (${totals.donePoints} pts)` : ""} · {percent}% complete
        </p>
        <div
          role="progressbar"
          aria-label="Sprint completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
        >
          <div className="h-full bg-teal-600" style={{ width: `${percent}%` }} />
        </div>
      </section>

      {sprint.status === "planned" ? (
        <p
          role="status"
          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          This sprint has not started. Add tickets below, then press <strong>Start sprint</strong>{" "}
          to move them across the board.
        </p>
      ) : null}
      {sprint.status === "completed" ? (
        <p
          role="status"
          className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800"
        >
          This sprint is completed, so its board is read-only. You can still open a ticket to read
          or add comments.
        </p>
      ) : null}
      {!canEdit && sprint.status !== "completed" ? (
        <p className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--muted)]">
          {workspace.archived_at
            ? "This workspace is archived, so the board is read-only."
            : "You have view access: you can read the board and comment on tickets, but not move them."}
        </p>
      ) : null}
      {canChangeStage ? (
        <p className="text-sm text-[var(--muted)]">
          Drag a card to another stage, or drop it between two cards to reorder. Prefer the
          keyboard? Open <strong>Move…</strong> on a card and pick a stage.
        </p>
      ) : null}

      {canEdit && sprint.status !== "completed" ? (
        <div className="flex flex-col gap-3">
          {sprint.status === "planned" ? (
            <StartSprintButton workspaceSlug={workspace.slug} sprintId={sprint.id} />
          ) : (
            <CompleteSprintPanel
              workspaceSlug={workspace.slug}
              sprintId={sprint.id}
              sprintName={sprint.name}
              unfinished={unfinished.map((t) => ({ id: t.id, number: t.number, title: t.title }))}
              otherSprints={otherOpenSprints(sprints, sprint.id).map((s) => ({
                id: s.id,
                name: s.name,
                status: s.status,
              }))}
            />
          )}
          <details className={cardClass}>
            <summary className="cursor-pointer text-sm font-medium text-[var(--ink)]">
              Edit sprint details
            </summary>
            <div className="mt-4">
              <SprintForm mode="edit" workspaceSlug={workspace.slug} sprint={sprint} />
            </div>
          </details>
        </div>
      ) : null}

      {truncated ? (
        <p role="status" className="text-sm text-amber-900">
          Showing the first {BOARD_TICKET_LIMIT} tickets of this sprint.
        </p>
      ) : null}

      <BoardEpicFilterForm
        basePath={`/w/${workspace.slug}/board/${sprint.id}`}
        epics={filterEpics}
        current={epicFilter}
      />
      {epicFilter !== "any" ? (
        <p role="status" className="text-sm text-[var(--muted)]">
          Showing {shownTickets.length} of {tickets.length}{" "}
          {tickets.length === 1 ? "ticket" : "tickets"} in this sprint
          {epicFilter === "none"
            ? " that have no epic"
            : ` in the epic “${epicsById[epicFilter]?.title ?? "unknown"}”`}
          . The summary above still counts the whole sprint.
        </p>
      ) : null}

      <SprintBoard
        workspaceSlug={workspace.slug}
        stages={stages}
        tickets={shownTickets}
        sprints={sprints}
        assigneesById={assigneesById}
        epics={epicsById}
        canChangeStage={canChangeStage}
        canMoveSprint={canMoveSprint}
      />

      {canMoveSprint ? (
        <section className={cardClass} aria-labelledby="add-backlog-heading">
          <details>
            <summary
              id="add-backlog-heading"
              className="cursor-pointer text-base font-medium text-[var(--ink)]"
            >
              Add tickets from the backlog ({candidates.length}
              {candidates.length === BACKLOG_CANDIDATE_LIMIT ? "+" : ""})
            </summary>
            {candidates.length ? (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {candidates.map((ticket) => (
                  <li key={ticket.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-[var(--ink)]">
                        <span className="mr-1 text-xs text-[var(--muted)]">#{ticket.number}</span>
                        {ticket.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <TypeBadge type={ticket.ticket_type} />
                        <PriorityBadge priority={ticket.priority} />
                        <SizeBadge size={ticket.size} />
                      </div>
                    </div>
                    <AddToSprintButton
                      workspaceSlug={workspace.slug}
                      ticketId={ticket.id}
                      ticketNumber={ticket.number}
                      sprintId={sprint.id}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[var(--muted)]">
                No tickets are waiting in the backlog.{" "}
                <Link href={`/w/${workspace.slug}/backlog`} className="underline">
                  Open the backlog
                </Link>{" "}
                to create some.
              </p>
            )}
          </details>
        </section>
      ) : null}
    </main>
  );
}
