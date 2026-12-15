"use client";

import Link from "next/link";
import { EpicChip } from "@/components/epics/epic-chip";
import { SprintGroupChips } from "@/components/sprint-groups/sprint-group-picker";
import { PriorityBar } from "@/components/backlog/backlog-ticket-preview";
import { SizeBadge, TypeBadge } from "@/components/backlog/badges";
import { NeedsReviewBadge } from "@/components/backlog/needs-review-badge";
import { needsIntakeReview } from "@/lib/intake/review";
import { SprintMoveForm } from "@/components/backlog/sprint-move-form";
import { AvatarChipList, type AvatarPerson } from "@/components/ui/avatar-chip";
import { inputClass } from "@/components/ui/styles";
import type { BoardEpic, BoardTicket, SprintGroupOption, SprintOption, StageRow } from "@/types/app";

export function TicketCard({
  workspaceSlug,
  ticket,
  stages,
  sprints,
  assignees,
  epic,
  groups = [],
  dragging,
  draggable,
  canChangeStage,
  canMoveSprint,
  onDragStart,
  onDragEnd,
  onStageChange,
}: {
  workspaceSlug: string;
  ticket: BoardTicket;
  stages: StageRow[];
  sprints: SprintOption[];
  assignees: AvatarPerson[];
  epic: BoardEpic | null;
  groups?: SprintGroupOption[];
  dragging: boolean;
  draggable: boolean;
  canChangeStage: boolean;
  canMoveSprint: boolean;
  onDragStart: (ticketId: string, event: React.DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onStageChange: (ticketId: string, stageId: string) => void;
}) {
  return (
    <li
      data-ticket-id={ticket.id}
      data-ticket-number={ticket.number}
      draggable={draggable}
      onDragStart={draggable ? (event) => onDragStart(ticket.id, event) : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
      className={`relative overflow-hidden rounded-md border bg-white py-3 pl-4 pr-3 shadow-sm ${
        needsIntakeReview(ticket) ? "border-amber-300 bg-amber-50/40" : "border-[var(--border)]"
      } ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${dragging ? "opacity-40" : ""}`}
    >
      <PriorityBar priority={ticket.priority} />
      {needsIntakeReview(ticket) ? (
        <span aria-hidden className="absolute inset-y-0 left-1 w-1 rounded-full bg-amber-500" />
      ) : null}
      <p className="break-words text-sm font-medium leading-snug text-[var(--ink)]">
        <span className="mr-1 text-xs font-normal text-[var(--muted)]">#{ticket.number}</span>
        <Link
          href={`/w/${workspaceSlug}/backlog/${ticket.number}`}
          draggable={false}
          className="hover:underline"
        >
          {ticket.title}
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <TypeBadge type={ticket.ticket_type} />
        <SizeBadge size={ticket.size} />
        <SprintGroupChips groups={groups} ids={ticket.sprint_group_ids} />
        {needsIntakeReview(ticket) ? <NeedsReviewBadge /> : null}
      </div>
      {epic ? (
        <div className="mt-2 flex">
          <EpicChip workspaceSlug={workspaceSlug} epic={epic} />
        </div>
      ) : null}
      <div className="mt-2 flex justify-end">
        <AvatarChipList people={assignees} />
      </div>

      {canChangeStage || canMoveSprint ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-[var(--muted)] hover:text-[var(--ink)]">
            Move…
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            {canChangeStage ? (
              <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                Stage
                <select
                  aria-label={`Stage for ticket #${ticket.number}`}
                  value={ticket.stage_id}
                  className={`${inputClass} w-full min-w-0 max-w-full py-1`}
                  onChange={(event) => onStageChange(ticket.id, event.target.value)}
                >
                  {stages.map((stage) => (
                    <option key={stage.id} value={stage.id}>
                      {stage.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {canMoveSprint ? (
              <div className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                Sprint
                <SprintMoveForm
                  workspaceSlug={workspaceSlug}
                  ticketId={ticket.id}
                  ticketNumber={ticket.number}
                  currentSprintId={ticket.sprint_id}
                  sprints={sprints}
                />
              </div>
            ) : null}
          </div>
        </details>
      ) : null}
    </li>
  );
}
