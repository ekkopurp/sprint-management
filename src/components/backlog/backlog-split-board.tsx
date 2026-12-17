"use client";

import { Fragment, startTransition, useOptimistic, useState } from "react";
import {
  assigneesForTicket,
  BacklogTicketPreview,
} from "@/components/backlog/backlog-ticket-preview";
import { StartSprintButton } from "@/components/board/start-sprint-button";
import {
  applyBacklogMove,
  buildPlannedColumns,
  dropBeforeId,
  generalBacklogTickets,
  sprintDurationLabel,
  type BacklogMove,
} from "@/lib/backlog/columns";
import { moveBacklogTicketAction } from "@/lib/actions/sprint-actions";
import {
  BACKLOG_REVIEW_VIEWS,
  matchesBacklogReviewView,
  type BacklogReviewView,
} from "@/lib/intake/review";
import type {
  BacklogTicket,
  MemberRow,
  SprintGroupOption,
  SprintRecord,
  TagOption,
} from "@/types/app";

type DropTarget = { sprintId: string | null; beforeId: string | null };

export function BacklogSplitBoard({
  workspaceSlug,
  tickets,
  plannedSprints,
  members,
  tags,
  sprintGroups = [],
  canEdit,
}: {
  workspaceSlug: string;
  tickets: BacklogTicket[];
  plannedSprints: SprintRecord[];
  members: MemberRow[];
  tags: TagOption[];
  sprintGroups?: SprintGroupOption[];
  canEdit: boolean;
}) {
  const [optimisticTickets, applyMove] = useOptimistic(
    tickets,
    (current: BacklogTicket[], move: BacklogMove) => applyBacklogMove(current, move),
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openSprints, setOpenSprints] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(plannedSprints.map((s) => [s.id, true])),
  );
  const [reviewView, setReviewView] = useState<BacklogReviewView>("all");

  const backlog = generalBacklogTickets(optimisticTickets);
  const visibleBacklog = backlog.filter((ticket) => matchesBacklogReviewView(ticket, reviewView));
  const columns = buildPlannedColumns(plannedSprints, optimisticTickets);
  const backlogPoints = visibleBacklog.reduce((sum, t) => sum + (t.points ?? 0), 0);

  function submitMove(move: BacklogMove) {
    const moving = optimisticTickets.find((t) => t.id === move.ticketId);
    if (!moving) return;
    const next = applyBacklogMove(optimisticTickets, move);
    const unchanged =
      (moving.sprint_id ?? null) === (move.sprintId ?? null) &&
      next.map((t) => t.id).join() === optimisticTickets.map((t) => t.id).join();
    if (unchanged) return;

    setError(null);
    setNotice(null);
    startTransition(async () => {
      applyMove(move);
      const result = await moveBacklogTicketAction({ workspaceSlug, ...move });
      if (result.error) setError(result.error);
      else {
        const dest =
          move.sprintId === null
            ? "Backlog"
            : (plannedSprints.find((s) => s.id === move.sprintId)?.name ?? "that sprint");
        setNotice(`Moved #${moving.number} to ${dest}.`);
      }
    });
  }

  function endDrag() {
    setDraggingId(null);
    setTarget(null);
  }

  function listHandlers(sprintId: string | null) {
    return {
      onDragOver: (event: React.DragEvent<HTMLElement>) => {
        if (!draggingId || !canEdit) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (sprintId) {
          setOpenSprints((prev) => (prev[sprintId] ? prev : { ...prev, [sprintId]: true }));
        }
        const cards = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>("[data-ticket-id]"),
        )
          .filter((el) => el.dataset.ticketId !== draggingId)
          .map((el) => {
            const rect = el.getBoundingClientRect();
            return {
              id: el.dataset.ticketId as string,
              top: rect.top,
              height: rect.height,
            };
          });
        const beforeId = dropBeforeId(cards, event.clientY);
        setTarget((prev) =>
          prev && prev.sprintId === sprintId && prev.beforeId === beforeId
            ? prev
            : { sprintId, beforeId },
        );
      },
      onDragLeave: (event: React.DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setTarget((prev) => (prev?.sprintId === sprintId ? null : prev));
        }
      },
      onDrop: (event: React.DragEvent<HTMLElement>) => {
        if (!draggingId || !canEdit) return;
        event.preventDefault();
        const isTarget = target?.sprintId === sprintId;
        const beforeId = isTarget ? (target?.beforeId ?? null) : null;
        const ticketId = draggingId;
        endDrag();
        submitMove({ ticketId, sprintId, beforeTicketId: beforeId });
      },
    };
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
      {canEdit ? (
        <p className="text-sm text-[var(--muted)]">
          Drag tickets between the backlog and upcoming sprints, or reorder within a list.
        </p>
      ) : null}

      <div
        className="grid gap-0 overflow-hidden rounded-lg border border-[var(--border)] bg-white shadow-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
        data-testid="backlog-split"
      >
        {/* Left: general backlog */}
        <section
          aria-labelledby="general-backlog-heading"
          className="flex min-h-[28rem] flex-col border-b border-[var(--border)] lg:border-b-0 lg:border-r"
        >
          <header className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="general-backlog-heading" className="text-base font-semibold text-[var(--ink)]">
                Backlog{" "}
                <span className="font-normal text-[var(--muted)]">({visibleBacklog.length})</span>
              </h2>
              {backlogPoints ? (
                <p className="text-xs text-[var(--muted)]">{backlogPoints} pts</p>
              ) : null}
            </div>
            <div role="tablist" aria-label="Backlog review" className="mt-2 flex flex-wrap gap-1">
              {BACKLOG_REVIEW_VIEWS.map((view) => {
                const count = backlog.filter((ticket) => matchesBacklogReviewView(ticket, view.id)).length;
                const selected = reviewView === view.id;
                return (
                  <button
                    key={view.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`rounded-md px-2 py-1 text-xs font-medium ${
                      selected
                        ? "bg-white text-[var(--ink)] shadow-sm ring-1 ring-[var(--border)]"
                        : "text-[var(--muted)] hover:bg-white/70 hover:text-[var(--ink)]"
                    }`}
                    onClick={() => setReviewView(view.id)}
                  >
                    {view.label} <span className="font-normal">({count})</span>
                  </button>
                );
              })}
            </div>
          </header>
          <ul
            className={`flex flex-1 flex-col gap-2 overflow-y-auto p-3 ${
              target?.sprintId === null ? "bg-[var(--accent)]/5" : ""
            }`}
            {...listHandlers(null)}
          >
            {visibleBacklog.map((ticket) => (
              <Fragment key={ticket.id}>
                {target?.sprintId === null && target.beforeId === ticket.id ? (
                  <DropLine />
                ) : null}
                <BacklogTicketPreview
                  workspaceSlug={workspaceSlug}
                  ticket={ticket}
                  assignees={assigneesForTicket(ticket, members)}
                  tags={tags}
                  sprintGroups={sprintGroups}
                  dragging={draggingId === ticket.id}
                  draggable={canEdit}
                  onDragStart={(id, event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", id);
                    setDraggingId(id);
                  }}
                  onDragEnd={endDrag}
                />
              </Fragment>
            ))}
            {target?.sprintId === null && target.beforeId === null ? <DropLine /> : null}
            {visibleBacklog.length === 0 && target?.sprintId !== null ? (
              <li className="px-1 py-8 text-center text-sm text-[var(--muted)]">
                {emptyBacklogMessage(reviewView)}
              </li>
            ) : null}
          </ul>
        </section>

        {/* Right: upcoming planned sprints, newest created on top */}
        <section
          aria-labelledby="upcoming-sprints-heading"
          className="flex min-h-[28rem] flex-col bg-[var(--surface)]"
        >
          <header className="border-b border-[var(--border)] px-4 py-3">
            <h2
              id="upcoming-sprints-heading"
              className="text-base font-semibold text-[var(--ink)]"
            >
              Upcoming sprints
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Newest created at the top. Start moves a sprint to the Board.
            </p>
          </header>

          <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
            {columns.length === 0 ? (
              <p className="rounded-md border border-dashed border-[var(--border)] bg-white px-3 py-8 text-center text-sm text-[var(--muted)]">
                No upcoming sprints yet. Create a planned sprint above — empty ones still show
                here.
              </p>
            ) : (
              columns.map((column) => {
                const open = openSprints[column.sprint.id] !== false;
                const isTarget = target?.sprintId === column.sprint.id;
                const duration = sprintDurationLabel(
                  column.sprint.starts_on,
                  column.sprint.ends_on,
                );
                const dateMeta =
                  column.sprint.starts_on || column.sprint.ends_on
                    ? `${column.sprint.starts_on ?? "?"} → ${column.sprint.ends_on ?? "?"}`
                    : null;
                return (
                  <article
                    key={column.sprint.id}
                    className={`overflow-hidden rounded-md border bg-white ${
                      isTarget
                        ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30"
                        : "border-[var(--border)]"
                    }`}
                    data-sprint-id={column.sprint.id}
                  >
                    <header className="flex flex-wrap items-center gap-2 bg-[var(--surface-2)] px-3 py-2">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-start gap-2 text-left"
                        aria-expanded={open}
                        onClick={() =>
                          setOpenSprints((prev) => ({
                            ...prev,
                            [column.sprint.id]: !open,
                          }))
                        }
                      >
                        <span className="mt-0.5 text-[var(--muted)]" aria-hidden>
                          {open ? "▾" : "▸"}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-[var(--ink)]">
                            {column.sprint.name}{" "}
                            <span className="font-normal text-[var(--muted)]">
                              ({column.tickets.length})
                            </span>
                          </span>
                          <span className="mt-0.5 block text-xs text-[var(--muted)]">
                            {[dateMeta, duration, column.points ? `${column.points} pts` : null]
                              .filter(Boolean)
                              .join(" · ") || "No dates set"}
                          </span>
                        </span>
                      </button>
                      {canEdit ? (
                        <StartSprintButton
                          workspaceSlug={workspaceSlug}
                          sprintId={column.sprint.id}
                          label="Start"
                          variant="secondary"
                        />
                      ) : null}
                    </header>

                    {open || isTarget ? (
                      <ul
                        className={`flex min-h-16 flex-col gap-2 p-2 ${
                          isTarget ? "bg-[var(--accent)]/5" : ""
                        }`}
                        {...listHandlers(column.sprint.id)}
                      >
                        {column.tickets.map((ticket) => (
                          <Fragment key={ticket.id}>
                            {isTarget && target?.beforeId === ticket.id ? <DropLine /> : null}
                            <BacklogTicketPreview
                              workspaceSlug={workspaceSlug}
                              ticket={ticket}
                              assignees={assigneesForTicket(ticket, members)}
                              tags={tags}
                              sprintGroups={sprintGroups}
                              dragging={draggingId === ticket.id}
                              draggable={canEdit}
                              onDragStart={(id, event) => {
                                event.dataTransfer.effectAllowed = "move";
                                event.dataTransfer.setData("text/plain", id);
                                setDraggingId(id);
                              }}
                              onDragEnd={endDrag}
                            />
                          </Fragment>
                        ))}
                        {isTarget && target?.beforeId === null ? <DropLine /> : null}
                        {column.tickets.length === 0 && !isTarget ? (
                          <li className="px-1 py-4 text-center text-xs text-[var(--muted)]">
                            No tickets — drag from the backlog
                          </li>
                        ) : null}
                      </ul>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function emptyBacklogMessage(view: BacklogReviewView): string {
  if (view === "needs_review") return "No tickets need review.";
  if (view === "reviewed") return "No reviewed intake tickets.";
  return "No tickets in the backlog.";
}

function DropLine() {
  return <li aria-hidden className="h-1 rounded bg-[var(--accent)]" />;
}
