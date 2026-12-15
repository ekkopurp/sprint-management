"use client";

import { Fragment, startTransition, useEffect, useOptimistic, useState, type DragEvent } from "react";
import { SprintHeaderActions } from "@/components/board/sprint-header-actions";
import { TicketCard } from "@/components/board/ticket-card";
import type { AvatarPerson } from "@/components/ui/avatar-chip";
import { moveBoardTicketAction } from "@/lib/actions/sprint-actions";
import {
  applyBoardMove,
  buildColumns,
  dropBeforeId,
  percentDone,
  summarizeBoard,
  type BoardMove,
} from "@/lib/board/columns";
import { otherOpenSprints } from "@/lib/sprints/rules";
import { formatSprintRange } from "@/lib/format";
import type {
  BacklogCandidate,
  BoardEpic,
  BoardTicket,
  SprintGroupOption,
  SprintRecord,
  StageRow,
} from "@/types/app";

type DropTarget = { sprintId: string; stageId: string; beforeId: string | null };

export type SprintLane = {
  sprint: SprintRecord;
  /** Tickets to show (already epic-filtered). Order is the board order. */
  tickets: BoardTicket[];
  canChangeStage: boolean;
  canMoveSprint: boolean;
  unfinished: { id: string; number: number; title: string }[];
};

/** Seven default stages share the board. More stages scroll at that same column size. */
const COLUMNS_THAT_FIT = 7;
const GAP_REM = 0.75;
const PAD_REM = 1.5;

/**
 * Width of the column grid inside the board scroller (`100cqi`).
 * Up to seven columns fill the window. Extra columns keep that size and scroll.
 */
function columnGridWidth(count: number): string {
  if (count <= COLUMNS_THAT_FIT) return "100%";
  const fittedGaps = (COLUMNS_THAT_FIT - 1) * GAP_REM;
  const extraGaps = (count - 1) * GAP_REM;
  return `calc((100cqi - ${PAD_REM + fittedGaps}rem) * ${count} / ${COLUMNS_THAT_FIT} + ${extraGaps + PAD_REM}rem)`;
}

/**
 * One kanban for every open sprint. Column headers stay pinned; each sprint is a
 * full-width row so the columns stay aligned underneath.
 */
export function SprintBoard({
  workspaceSlug,
  stages,
  lanes,
  sprints,
  assigneesById,
  epics,
  groups = [],
  candidates,
  candidatesCapped,
  canEdit,
  commitMove,
}: {
  workspaceSlug: string;
  stages: StageRow[];
  lanes: SprintLane[];
  sprints: SprintRecord[];
  assigneesById: Record<string, AvatarPerson>;
  epics: Record<string, BoardEpic>;
  groups?: SprintGroupOption[];
  candidates: BacklogCandidate[];
  candidatesCapped: boolean;
  /** Editor in a live workspace: sprint actions are available. Completed sprints still hide them. */
  canEdit: boolean;
  /** Demo boards pass this so a drop does not call the server. */
  commitMove?: (move: BoardMove) => Promise<{ error?: string } | void>;
}) {
  const [optimisticTickets, applyMove] = useOptimistic(
    lanes.flatMap((lane) => lane.tickets),
    (current: BoardTicket[], move: BoardMove) => applyBoardMove(current, move),
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const columns = buildColumns(stages, optimisticTickets);
  const stageName = new Map(stages.map((stage) => [stage.id, stage.name]));
  const laneById = new Map(lanes.map((lane) => [lane.sprint.id, lane]));
  const count = columns.length;
  const boardWidth = columnGridWidth(count);

  useEffect(() => {
    const id = window.location.hash.replace(/^#/, "");
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);

  function submitMove(move: BoardMove) {
    const moving = optimisticTickets.find((ticket) => ticket.id === move.ticketId);
    if (!moving) return;
    const next = applyBoardMove(optimisticTickets, move);
    const unchanged =
      moving.stage_id === move.stageId &&
      next.map((ticket) => ticket.id).join() === optimisticTickets.map((ticket) => ticket.id).join();
    if (unchanged) return;

    setError(null);
    setNotice(null);
    startTransition(async () => {
      applyMove(move);
      const persist =
        commitMove ??
        ((nextMove: BoardMove) => moveBoardTicketAction({ workspaceSlug, ...nextMove }));
      const result = await persist(move);
      if (result?.error) setError(result.error);
      else {
        setNotice(`Moved #${moving.number} to ${stageName.get(move.stageId) ?? "that stage"}.`);
      }
    });
  }

  function endDrag() {
    setDraggingId(null);
    setTarget(null);
  }

  function cellHandlers(sprintId: string, stageId: string) {
    const lane = laneById.get(sprintId);
    return {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!draggingId || !lane?.canChangeStage) return;
        const moving = optimisticTickets.find((ticket) => ticket.id === draggingId);
        if (!moving || moving.sprint_id !== sprintId) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (closed[sprintId]) setClosed((prev) => ({ ...prev, [sprintId]: false }));
        const cards = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>("[data-ticket-id]"),
        )
          .filter((el) => el.dataset.ticketId !== draggingId)
          .map((el) => {
            const rect = el.getBoundingClientRect();
            return { id: el.dataset.ticketId as string, top: rect.top, height: rect.height };
          });
        const beforeId = dropBeforeId(cards, event.clientY);
        setTarget((prev) =>
          prev &&
          prev.sprintId === sprintId &&
          prev.stageId === stageId &&
          prev.beforeId === beforeId
            ? prev
            : { sprintId, stageId, beforeId },
        );
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setTarget((prev) =>
            prev?.sprintId === sprintId && prev.stageId === stageId ? null : prev,
          );
        }
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (!draggingId || !lane?.canChangeStage) return;
        const moving = optimisticTickets.find((ticket) => ticket.id === draggingId);
        if (!moving || moving.sprint_id !== sprintId) return;
        event.preventDefault();
        const isTarget = target?.sprintId === sprintId && target.stageId === stageId;
        const beforeId = isTarget ? (target?.beforeId ?? null) : null;
        const ticketId = draggingId;
        endDrag();
        submitMove({ ticketId, stageId, beforeTicketId: beforeId });
      },
    };
  }

  if (count === 0) {
    return (
      <p
        role="status"
        className="rounded-lg border border-dashed border-[var(--border)] bg-white px-4 py-8 text-center text-sm text-[var(--muted)]"
      >
        This workspace has no board stages yet.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {error ? (
        <p
          role="alert"
          className="shrink-0 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {notice}
      </p>

      <div
        className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-[var(--border)] bg-[var(--surface)] [container-type:inline-size]"
        data-testid="board"
      >
        <div
          className="grid gap-x-3 px-3 pb-3"
          style={{
            width: boardWidth,
            gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
          }}
        >
          <div
            className="sticky top-0 z-30 col-span-full grid h-16 items-center border-b border-[var(--border)] bg-[var(--surface)]"
            style={{ gridTemplateColumns: "subgrid" }}
          >
            {columns.map((column) => (
              <div key={column.stage.id} className="min-w-0 px-0.5">
                <div className="flex h-14 flex-col justify-center rounded-md border border-[var(--border)] bg-white px-2 py-1 shadow-sm">
                  <h3
                    className="line-clamp-2 text-sm font-medium leading-tight text-[var(--ink)]"
                    title={column.stage.name}
                  >
                    {column.stage.name}
                    <span className="ml-1 font-normal text-[var(--muted)]">
                      ({column.tickets.length})
                    </span>
                    {column.stage.is_done ? (
                      <span className="ml-1 text-teal-700" title="Counts as finished">
                        ✓
                      </span>
                    ) : null}
                  </h3>
                  <p className="text-xs text-[var(--muted)]" data-testid="column-count">
                    {column.points} pts
                  </p>
                </div>
              </div>
            ))}
          </div>

          {lanes.length === 0 ? (
            <p className="col-span-full px-2 py-10 text-center text-sm text-[var(--muted)]">
              No active sprints. Create one, then press Start to bring it onto this board.
            </p>
          ) : null}

          {lanes.map((lane) => {
            const open = !closed[lane.sprint.id];
            const tickets = optimisticTickets.filter((ticket) => ticket.sprint_id === lane.sprint.id);
            const totals = summarizeBoard(stages, tickets);
            const percent = percentDone(totals);
            return (
              <section
                key={lane.sprint.id}
                aria-label={lane.sprint.name}
                data-testid="sprint-lane"
                data-sprint-id={lane.sprint.id}
                className="col-span-full mt-3 grid"
                style={{ gridTemplateColumns: "subgrid" }}
              >
                <header
                  id={`sprint-${lane.sprint.id}`}
                  className="sticky top-16 left-3 z-20 col-span-full flex min-h-12 w-[calc(100cqi-1.5rem)] scroll-mt-16 items-center justify-self-start gap-2 border-b border-[var(--border)] bg-white px-2"
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    aria-expanded={open}
                    onClick={() =>
                      setClosed((prev) => ({ ...prev, [lane.sprint.id]: open }))
                    }
                  >
                    <span aria-hidden className="w-3 text-xs text-[var(--muted)]">
                      {open ? "▾" : "▸"}
                    </span>
                    <CalendarIcon />
                    <span className="truncate text-sm font-semibold text-[var(--ink)]">
                      {lane.sprint.name}
                    </span>
                    <span className="hidden truncate text-xs font-normal text-[var(--muted)] sm:inline">
                      {formatSprintRange(lane.sprint.starts_on, lane.sprint.ends_on)}
                    </span>
                    {lane.sprint.goal ? <span className="sr-only">{lane.sprint.goal}</span> : null}
                  </button>
                  <div className="flex shrink-0 items-center gap-2">
                    <p className="hidden text-xs text-[var(--muted)] md:block">
                      {totals.tickets} {totals.tickets === 1 ? "ticket" : "tickets"}
                      {totals.points ? ` · ${totals.points} pts` : ""} · {percent}%
                    </p>
                    <div
                      role="progressbar"
                      aria-label={`${lane.sprint.name} completion`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[var(--surface-2)] sm:block"
                    >
                      <div className="h-full bg-teal-600" style={{ width: `${percent}%` }} />
                    </div>
                    <SprintHeaderActions
                      workspaceSlug={workspaceSlug}
                      sprint={lane.sprint}
                      canEdit={canEdit}
                      canMoveSprint={lane.canMoveSprint}
                      unfinished={lane.unfinished}
                      otherSprints={otherOpenSprints(sprints, lane.sprint.id)}
                      groups={groups}
                      candidates={candidates}
                      candidatesCapped={candidatesCapped}
                    />
                  </div>
                </header>

                {open
                  ? columns.map((column) => {
                      const cellTickets = column.tickets.filter(
                        (ticket) => ticket.sprint_id === lane.sprint.id,
                      );
                      const isTarget =
                        target?.sprintId === lane.sprint.id && target.stageId === column.stage.id;
                      return (
                        <ul
                          key={column.stage.id}
                          aria-label={`${lane.sprint.name}, ${column.stage.name}`}
                          data-stage-id={column.stage.id}
                          {...cellHandlers(lane.sprint.id, column.stage.id)}
                          className={`flex h-full min-h-28 flex-col gap-2 px-0.5 py-2 ${
                            isTarget ? "rounded-md bg-[var(--accent)]/5 ring-2 ring-[var(--accent)]/30" : ""
                          }`}
                        >
                          {cellTickets.map((ticket) => (
                            <Fragment key={ticket.id}>
                              {isTarget && target?.beforeId === ticket.id ? <DropLine /> : null}
                              <TicketCard
                                workspaceSlug={workspaceSlug}
                                ticket={ticket}
                                stages={stages}
                                sprints={sprints}
                                assignees={ticket.assignee_ids
                                  .map((id) => assigneesById[id])
                                  .filter((person): person is AvatarPerson => Boolean(person))}
                                epic={ticket.epic_id ? (epics[ticket.epic_id] ?? null) : null}
                                groups={groups}
                                dragging={draggingId === ticket.id}
                                draggable={lane.canChangeStage}
                                canChangeStage={lane.canChangeStage}
                                canMoveSprint={lane.canMoveSprint}
                                onDragStart={(id, event) => {
                                  event.dataTransfer.effectAllowed = "move";
                                  event.dataTransfer.setData("text/plain", id);
                                  setDraggingId(id);
                                }}
                                onDragEnd={endDrag}
                                onStageChange={(id, stageId) =>
                                  submitMove({ ticketId: id, stageId, beforeTicketId: null })
                                }
                              />
                            </Fragment>
                          ))}
                          {isTarget && target?.beforeId === null ? <DropLine /> : null}
                          {cellTickets.length === 0 && !isTarget ? (
                            <li className="flex flex-1 items-center justify-center px-2 py-6 text-center text-xs text-[var(--muted)]">
                              No items available
                            </li>
                          ) : null}
                        </ul>
                      );
                    })
                  : null}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DropLine() {
  return <li aria-hidden className="h-1 list-none rounded bg-[var(--accent)]" />;
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="h-4 w-4 shrink-0 text-[var(--muted)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
    </svg>
  );
}
