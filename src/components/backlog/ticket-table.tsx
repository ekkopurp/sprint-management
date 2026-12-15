"use client";

import Link from "next/link";
import { useTicketModal } from "@/components/backlog/ticket-modal";
import { ArchiveTicketButton } from "@/components/backlog/archive-ticket-button";
import { PriorityBadge, SizeBadge, TagChip, TypeBadge } from "@/components/backlog/badges";
import { SprintGroupChips } from "@/components/sprint-groups/sprint-group-picker";
import { NeedsReviewBadge } from "@/components/backlog/needs-review-badge";
import { needsIntakeReview } from "@/lib/intake/review";
import { SprintMoveForm } from "@/components/backlog/sprint-move-form";
import { epicOptionLabel } from "@/lib/epics/rules";
import { memberLabel } from "@/lib/format";
import type {
  BacklogTicket,
  EpicOption,
  MemberRow,
  SprintGroupOption,
  SprintOption,
  TagOption,
} from "@/types/app";

export function TicketTable({
  workspaceSlug,
  tickets,
  members,
  sprints,
  epics,
  tags,
  sprintGroups = [],
  canEdit,
}: {
  workspaceSlug: string;
  tickets: BacklogTicket[];
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags: TagOption[];
  sprintGroups?: SprintGroupOption[];
  canEdit: boolean;
}) {
  const openTicket = useTicketModal();
  const memberById = new Map(members.map((m) => [m.user_id, m]));
  const sprintById = new Map(sprints.map((s) => [s.id, s]));
  const epicById = new Map(epics.map((e) => [e.id, e]));
  const tagById = new Map(tags.map((t) => [t.id, t]));

  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-white shadow-sm">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-xs uppercase tracking-wide text-[var(--muted)]">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">#</th>
            <th scope="col" className="px-3 py-2 font-medium">Ticket</th>
            <th scope="col" className="px-3 py-2 font-medium">Type</th>
            <th scope="col" className="px-3 py-2 font-medium">Priority</th>
            <th scope="col" className="px-3 py-2 font-medium">Size</th>
            <th scope="col" className="px-3 py-2 font-medium">Assignees</th>
            <th scope="col" className="px-3 py-2 font-medium">Sprint</th>
            {canEdit ? (
              <th scope="col" className="px-3 py-2 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {tickets.map((ticket) => {
            const assignees = ticket.assignee_ids
              .map((id) => memberById.get(id))
              .filter((m): m is NonNullable<typeof m> => Boolean(m));
            const sprint = ticket.sprint_id ? sprintById.get(ticket.sprint_id) : null;
            const epic = ticket.epic_id ? epicById.get(ticket.epic_id) : null;
            const ticketTags = ticket.tag_ids
              .map((id) => tagById.get(id))
              .filter((t): t is TagOption => Boolean(t));
            return (
              <tr key={ticket.id} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 text-[var(--muted)]">
                  {ticket.number}
                </td>
                <td className="px-3 py-2">
                  {openTicket ? (
                    <button
                      type="button"
                      className="text-left font-medium text-[var(--ink)] hover:text-[var(--accent)] hover:underline"
                      onClick={() => openTicket(ticket)}
                    >
                      {ticket.title}
                    </button>
                  ) : (
                    <Link
                      href={`/w/${workspaceSlug}/backlog/${ticket.number}`}
                      className="font-medium text-[var(--ink)] hover:text-[var(--accent)] hover:underline"
                    >
                      {ticket.title}
                    </Link>
                  )}
                  {needsIntakeReview(ticket) ? (
                    <span className="ml-2 inline-flex">
                      <NeedsReviewBadge />
                    </span>
                  ) : null}
                  {epic || ticketTags.length || (ticket.sprint_group_ids?.length ?? 0) > 0 ? (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {epic ? (
                        <Link
                          href={`/w/${workspaceSlug}/epics/${epic.id}`}
                          className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-xs text-violet-900 hover:underline"
                        >
                          Epic: {epicOptionLabel(epic)}
                        </Link>
                      ) : null}
                      <SprintGroupChips groups={sprintGroups} ids={ticket.sprint_group_ids ?? []} />
                      {ticketTags.map((tag) => (
                        <TagChip key={tag.id} name={tag.name} color={tag.color} />
                      ))}
                    </div>
                  ) : null}
                </td>
                <td className="px-3 py-2"><TypeBadge type={ticket.ticket_type} /></td>
                <td className="px-3 py-2"><PriorityBadge priority={ticket.priority} /></td>
                <td className="px-3 py-2"><SizeBadge size={ticket.size} /></td>
                <td className="px-3 py-2 text-[var(--ink)]">
                  {assignees.length ? (
                    assignees.map((a) => memberLabel(a)).join(", ")
                  ) : (
                    <span className="text-[var(--muted)]">Unassigned</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {canEdit && !ticket.archived_at ? (
                    <SprintMoveForm
                      workspaceSlug={workspaceSlug}
                      ticketId={ticket.id}
                      ticketNumber={ticket.number}
                      currentSprintId={ticket.sprint_id}
                      sprints={sprints}
                    />
                  ) : sprint ? (
                    <span>{sprint.name}</span>
                  ) : (
                    <span className="text-[var(--muted)]">Backlog</span>
                  )}
                </td>
                {canEdit ? (
                  <td className="px-3 py-2">
                    <ArchiveTicketButton
                      workspaceSlug={workspaceSlug}
                      ticketId={ticket.id}
                      archived={Boolean(ticket.archived_at)}
                    />
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
