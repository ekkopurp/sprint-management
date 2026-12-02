"use client";

import Link from "next/link";
import { SizeBadge, TagChip, TypeBadge } from "@/components/backlog/badges";
import { memberLabel } from "@/lib/format";
import { TICKET_PRIORITY_LABELS } from "@/lib/tickets/options";
import type { BacklogTicket, MemberRow, TagOption } from "@/types/app";
import type { TicketPriority } from "@/types/database";

const PRIORITY_BAR: Record<TicketPriority, string> = {
  high: "bg-red-500",
  medium: "bg-amber-400",
  low: "bg-teal-500",
};

function initials(member: Pick<MemberRow, "display_name" | "email">): string {
  const label = memberLabel(member).trim();
  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  if (label.includes("@")) {
    return label.slice(0, 2).toUpperCase();
  }
  return label.slice(0, 2).toUpperCase() || "?";
}

/** Left-edge priority color; gray when priority is missing. */
export function PriorityBar({ priority }: { priority: TicketPriority | null | undefined }) {
  const color = priority ? PRIORITY_BAR[priority] : "bg-slate-300";
  const label = priority ? TICKET_PRIORITY_LABELS[priority] : "No priority";
  return (
    <span
      aria-label={`Priority: ${label}`}
      title={label}
      className={`absolute inset-y-0 left-0 w-1 rounded-l-md ${color}`}
    />
  );
}

export function AssigneeChips({ assignees }: { assignees: MemberRow[] }) {
  if (!assignees.length) {
    return <span className="text-xs text-[var(--muted)]">Unassigned</span>;
  }
  return (
    <ul className="flex flex-wrap items-center justify-end gap-1" aria-label="Assignees">
      {assignees.map((member) => (
        <li
          key={member.user_id}
          title={memberLabel(member)}
          className="flex h-7 min-w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink)] shadow-sm"
        >
          {initials(member)}
        </li>
      ))}
    </ul>
  );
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
  dragging: boolean;
  draggable: boolean;
  onDragStart: (ticketId: string, event: React.DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}) {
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
      onDragEnd={draggable ? onDragEnd : undefined}
      className={`relative overflow-hidden rounded-md border border-[var(--border)] bg-white py-2.5 pl-3.5 pr-3 shadow-sm ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${dragging ? "opacity-40" : ""}`}
    >
      <PriorityBar priority={ticket.priority} />

      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-[var(--ink)]">
          <span className="mr-1 text-xs font-normal text-[var(--muted)]">#{ticket.number}</span>
          <Link
            href={`/w/${workspaceSlug}/backlog/${ticket.number}`}
            draggable={false}
            className="hover:underline"
          >
            {ticket.title}
          </Link>
        </p>
        <div className="shrink-0">
          <TypeBadge type={ticket.ticket_type} />
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {ticketTags.map((tag) => (
          <TagChip key={tag.id} name={tag.name} />
        ))}
        <SizeBadge size={ticket.size} />
      </div>

      <div className="mt-2 flex items-center justify-end">
        <AssigneeChips assignees={assignees} />
      </div>
    </li>
  );
}
