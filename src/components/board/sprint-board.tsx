"use client";

import { Fragment, startTransition, useOptimistic, useState } from "react";
import { TicketCard } from "@/components/board/ticket-card";
import { moveBoardTicketAction } from "@/lib/actions/sprint-actions";
import {
  applyBoardMove,
  buildColumns,
  dropBeforeId,
  type BoardMove,
} from "@/lib/board/columns";
import type { AvatarPerson } from "@/components/ui/avatar-chip";
import type { BoardEpic, BoardTicket, SprintOption, StageRow } from "@/types/app";

type DropTarget = { stageId: string; beforeId: string | null };

export function SprintBoard({
  workspaceSlug,
  stages,
  tickets,
  sprints,
  assigneesById,
  epics,
  canChangeStage,
  canMoveSprint,
}: {
  workspaceSlug: string;
  stages: StageRow[];
  tickets: BoardTicket[];
  sprints: SprintOption[];
  assigneesById: Record<string, AvatarPerson>;
  epics: Record<string, BoardEpic>;
  /** Editor, sprint is active, workspace is live: tickets may change stage and be reordered. */
  canChangeStage: boolean;
  /** Editor, sprint is not completed, workspace is live: tickets may go to the backlog or another sprint. */
  canMoveSprint: boolean;
}) {
  const [optimisticTickets, applyMove] = useOptimistic(
    tickets,
    (current: BoardTicket[], move: BoardMove) => applyBoardMove(current, move),
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const columns = buildColumns(stages, optimisticTickets);
  const stageName = new Map(stages.map((s) => [s.id, s.name]));

  function submitMove(move: BoardMove) {
    const moving = optimisticTickets.find((t) => t.id === move.ticketId);
    if (!moving) return;
    const next = applyBoardMove(optimisticTickets, move);
    const unchanged =
      moving.stage_id === move.stageId &&
      next.map((t) => t.id).join() === optimisticTickets.map((t) => t.id).join();
    if (unchanged) return;

    setError(null);
    setNotice(null);
    startTransition(async () => {
      applyMove(move);
      const result = await moveBoardTicketAction({ workspaceSlug, ...move });
      if (result.error) setError(result.error);
      else {
        setNotice(`Moved #${moving.number} to ${stageName.get(move.stageId) ?? "that stage"}.`);
      }
    });
  }

  function endDrag() {
    setDraggingId(null);
    setTarget(null);
  }

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {notice}
      </p>

      <div className="flex gap-3 overflow-x-auto pb-3" data-testid="board">
        {columns.map((column) => {
          const isTarget = target?.stageId === column.stage.id;
          return (
            <section
              key={column.stage.id}
              aria-label={`${column.stage.name} column`}
              data-stage-id={column.stage.id}
              onDragOver={(event) => {
                if (!draggingId) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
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
                  prev && prev.stageId === column.stage.id && prev.beforeId === beforeId
                    ? prev
                    : { stageId: column.stage.id, beforeId },
                );
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setTarget((prev) => (prev?.stageId === column.stage.id ? null : prev));
                }
              }}
              onDrop={(event) => {
                if (!draggingId) return;
                event.preventDefault();
                const beforeId = isTarget ? (target?.beforeId ?? null) : null;
                const ticketId = draggingId;
                endDrag();
                submitMove({ ticketId, stageId: column.stage.id, beforeTicketId: beforeId });
              }}
              className={`flex w-64 shrink-0 flex-col rounded-lg border bg-[var(--surface)] ${
                isTarget ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30" : "border-[var(--border)]"
              }`}
            >
              <header className="border-b border-[var(--border)] px-3 py-2">
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  {column.stage.name}
                  {column.stage.is_done ? (
                    <span className="ml-1 text-teal-700" title="Counts as finished">
                      ✓
                    </span>
                  ) : null}
                </h3>
                <p className="text-xs text-[var(--muted)]" data-testid="column-count">
                  {column.tickets.length} {column.tickets.length === 1 ? "ticket" : "tickets"}
                  {column.points ? ` · ${column.points} pts` : ""}
                </p>
              </header>
              <ul className="flex min-h-24 flex-1 flex-col gap-2 p-2">
                {column.tickets.map((ticket) => (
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
                      dragging={draggingId === ticket.id}
                      draggable={canChangeStage}
                      canChangeStage={canChangeStage}
                      canMoveSprint={canMoveSprint}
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
                {column.tickets.length === 0 && !isTarget ? (
                  <li className="px-1 py-4 text-center text-xs text-[var(--muted)]">
                    No tickets
                  </li>
                ) : null}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function DropLine() {
  return <li aria-hidden className="h-1 rounded bg-[var(--accent)]" />;
}
