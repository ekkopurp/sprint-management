"use client";

import { useRef } from "react";
import Link from "next/link";
import { useTicketModal } from "@/components/backlog/ticket-modal";
import { SizeBadge, TagChip, TypeBadge } from "@/components/backlog/badges";
import { SprintGroupChips } from "@/components/sprint-groups/sprint-group-picker";
import { NeedsReviewBadge } from "@/components/backlog/needs-review-badge";
import { needsIntakeReview } from "@/lib/intake/review";
import { AvatarChipList } from "@/components/ui/avatar-chip";
import { TICKET_PRIORITY_LABELS } from "@/lib/tickets/options";
import type { BacklogTicket, MemberRow, SprintGroupOption, TagOption } from "@/types/app";
import type { TicketPriority } from "@/types/database";

const PRIORITY_BAR: Record<TicketPriority, string> = {
  high: "bg-red-600",
  medium: "bg-yellow-400",
  low: "bg-green-600",
};

/** Left-edge priority line: red, yellow, green, or grey when unassigned. */
export function PriorityBar({ priority }: { priority: TicketPriority | null | undefined }) {
  const color = priority ? PRIORITY_BAR[priority] : "bg-slate-400";
  const label = priority ? TICKET_PRIORITY_LABELS[priority] : "Unassigned";
  return (
    <span
      aria-label={`Priority: ${label}`}
      title={label}
      className={`absolute inset-y-0 left-0 w-1 rounded-l-md ${color}`}
    />
  );
}

export function AssigneeChips({ assignees }: { assignees: MemberRow[] }) {
  return <AvatarChipList people={assignees} />;
}

/** Resolve every assignee chip for a ticket (order follows `assignee_ids`). */
export function assigneesForTicket(
  ticket: Pick<BacklogTicket, "assignee_ids">,
  members: readonly MemberRow[],
): MemberRow[] {
  const byId = new Map(members.map((m) => [m.user_id, m]));
  return ticket.assignee_ids
    .map((id) => byId.get(id))
    .filter((m): m is MemberRow => Boolean(m));
}

export function BacklogTicketPreview({
  workspaceSlug,
  ticket,
  assignees,
  tags,
  sprintGroups = [],
  dragging,
  draggable,
  onDragStart,
  onDragEnd,
}: {
  workspaceSlug: string;
  ticket: BacklogTicket;
  /** Every assignee to show (pass all; do not truncate). */
  assignees: MemberRow[];
  tags: TagOption[];
  sprintGroups?: SprintGroupOption[];
  dragging: boolean;
  draggable: boolean;
  onDragStart: (ticketId: string, event: React.DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}) {
  const openTicket = useTicketModal();
  const ignoreClick = useRef(false);
  const tagById = new Map(tags.map((t) => [t.id, t]));
  const ticketTags = ticket.tag_ids
    .map((id) => tagById.get(id))
    .filter((t): t is TagOption => Boolean(t));

  return (
    <li
      data-ticket-id={ticket.id}
      data-ticket-number={ticket.number}
      draggable={draggable}
      onDragStart={draggable ? (event) => onDragStart(ticket.id, event) : undefined}
      onDragEnd={
        draggable
          ? () => {
              ignoreClick.current = true;
              onDragEnd();
              window.setTimeout(() => {
                ignoreClick.current = false;
              }, 50);
            }
          : undefined
      }
      className={`relative overflow-hidden rounded-md border bg-white py-2.5 pl-3.5 pr-3 shadow-sm ${
        needsIntakeReview(ticket) ? "border-amber-300 bg-amber-50/40" : "border-[var(--border)]"
      } ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${dragging ? "opacity-40" : ""}`}
    >
      <PriorityBar priority={ticket.priority} />
      {needsIntakeReview(ticket) ? (
        <span aria-hidden className="absolute inset-y-0 left-1 w-1 rounded-full bg-amber-500" />
      ) : null}

      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-[var(--ink)]">
          <span className="mr-1 text-xs font-normal text-[var(--muted)]">#{ticket.number}</span>
          {openTicket ? (
            <button
              type="button"
              draggable={false}
              className="text-left hover:underline"
              onClick={() => {
                if (ignoreClick.current) return;
                openTicket(ticket);
              }}
            >
              {ticket.title}
            </button>
          ) : (
            <Link
              href={`/w/${workspaceSlug}/backlog/${ticket.number}`}
              draggable={false}
              className="hover:underline"
            >
              {ticket.title}
            </Link>
          )}
        </p>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <TypeBadge type={ticket.ticket_type} />
          {needsIntakeReview(ticket) ? <NeedsReviewBadge /> : null}
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <SprintGroupChips groups={sprintGroups} ids={ticket.sprint_group_ids ?? []} />
        {ticketTags.map((tag) => (
          <TagChip key={tag.id} name={tag.name} color={tag.color} />
        ))}
        <SizeBadge size={ticket.size} />
      </div>

      <div className="mt-2 flex items-center justify-end">
        <AssigneeChips assignees={assignees} />
      </div>
    </li>
  );
}
