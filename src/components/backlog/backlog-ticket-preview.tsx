"use client";

import Link from "next/link";
import { PriorityBadge, SizeBadge, TypeBadge } from "@/components/backlog/badges";
import { memberLabel } from "@/lib/format";
import type { BacklogTicket, MemberRow } from "@/types/app";

export function BacklogTicketPreview({
  workspaceSlug,
  ticket,
  members,
  dragging,
  draggable,
  onDragStart,
  onDragEnd,
}: {
  workspaceSlug: string;
  ticket: BacklogTicket;
  members: MemberRow[];
  dragging: boolean;
  draggable: boolean;
  onDragStart: (ticketId: string, event: React.DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}) {
  const assignee = ticket.assignee_id
    ? members.find((m) => m.user_id === ticket.assignee_id)
    : null;

  return (
    <li
      data-ticket-id={ticket.id}
      data-ticket-number={ticket.number}
      draggable={draggable}
      onDragStart={draggable ? (event) => onDragStart(ticket.id, event) : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
      className={`rounded-md border border-[var(--border)] bg-white px-3 py-2.5 shadow-sm ${
        draggable ? "cursor-grab active:cursor-grabbing" : ""
      } ${dragging ? "opacity-40" : ""}`}
    >
      <p className="text-sm font-medium leading-snug text-[var(--ink)]">
        <span className="mr-1 text-xs font-normal text-[var(--muted)]">#{ticket.number}</span>
        <Link
          href={`/w/${workspaceSlug}/backlog/${ticket.number}`}
          draggable={false}
          className="hover:underline"
        >
          {ticket.title}
        </Link>
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <TypeBadge type={ticket.ticket_type} />
        <PriorityBadge priority={ticket.priority} />
        <SizeBadge size={ticket.size} />
      </div>
      <p className="mt-1.5 truncate text-xs text-[var(--muted)]">
        {assignee ? memberLabel(assignee) : "Unassigned"}
      </p>
    </li>
  );
}
