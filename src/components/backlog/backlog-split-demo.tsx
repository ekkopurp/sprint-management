"use client";

import { Fragment, useState } from "react";
import { BacklogTicketPreview } from "@/components/backlog/backlog-ticket-preview";
import { secondaryButtonClass } from "@/components/ui/styles";
import {
  applyBacklogMove,
  buildPlannedColumns,
  dropBeforeId,
  generalBacklogTickets,
  sprintDurationLabel,
  type BacklogMove,
} from "@/lib/backlog/columns";
import type { BacklogTicket, MemberRow, SprintRecord, TagOption } from "@/types/app";
import type { TicketPriority, TicketType } from "@/types/database";

const DEMO_MEMBERS: MemberRow[] = [
  {
    id: "m1",
    user_id: "u-erin",
    role: "admin",
    created_at: "2026-11-01T00:00:00Z",
    email: "erin@example.com",
    display_name: "Erin Lavender",
  },
  {
    id: "m2",
    user_id: "u-me",
    role: "edit",
    created_at: "2026-11-01T00:00:00Z",
    email: "me@example.com",
    display_name: "ME",
  },
  {
    id: "m3",
    user_id: "u-lu",
    role: "edit",
    created_at: "2026-11-01T00:00:00Z",
    email: "lu@example.com",
    display_name: "LU",
  },
];

const DEMO_TAGS: TagOption[] = [
  { id: "tag-frontend", name: "frontend" },
  { id: "tag-wgi", name: "Workplace Giving" },
  { id: "tag-ops", name: "ops" },
  { id: "tag-freeze", name: "code-freeze" },
];

const DEMO_SPRINTS: SprintRecord[] = [
  {
    id: "sp-future",
    name: "2/18/27 - 3/3/27",
    goal: null,
    status: "planned",
    starts_on: "2027-02-18",
    ends_on: "2027-03-03",
    created_at: "2026-12-02T12:00:00Z",
  },
  {
    id: "sp-freeze",
    name: "[Code Freeze] 12/10/26 - 12/23/26",
    goal: null,
    status: "planned",
    starts_on: "2026-12-10",
    ends_on: "2026-12-23",
    created_at: "2026-12-01T12:00:00Z",
  },
  {
    id: "sp-next",
    name: "11/26/26 - 12/9/26",
    goal: null,
    status: "planned",
    starts_on: "2026-11-26",
    ends_on: "2026-12-09",
    created_at: "2026-11-20T12:00:00Z",
  },
];

function seedTicket(opts: {
  id: string;
  number: number;
  title: string;
  sprint_id: string | null;
  assignee_id?: string | null;
  ticket_type?: TicketType;
  priority?: TicketPriority;
  tag_ids?: string[];
}): BacklogTicket {
  return {
    id: opts.id,
    number: opts.number,
    title: opts.title,
    description: null,
    ticket_type: opts.ticket_type ?? "story",
    priority: opts.priority ?? "medium",
    size: "m",
    points: 21,
    stage_id: "st-todo",
    sprint_id: opts.sprint_id,
    epic_id: null,
    assignee_id: opts.assignee_id ?? null,
    reporter_id: "u-erin",
    position: opts.number * 1024,
    archived_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    tag_ids: opts.tag_ids ?? [],
  };
}

const SEED_TICKETS: BacklogTicket[] = [
  seedTicket({
    id: "t1",
    number: 12985,
    title: "Persist selected rows when adding new filters to table",
    sprint_id: null,
    // Primary assignee; demo also shows a second chip (see DEMO_EXTRA_ASSIGNEES).
    assignee_id: "u-me",
    ticket_type: "story",
    priority: "high",
    tag_ids: ["tag-frontend", "tag-wgi"],
  }),
  seedTicket({
    id: "t2",
    number: 12980,
    title: "Fix empty state on workspace switcher",
    sprint_id: null,
    assignee_id: "u-erin",
    ticket_type: "bug",
    priority: "medium",
    tag_ids: ["tag-frontend"],
  }),
  seedTicket({
    id: "t3",
    number: 12970,
    title: "Document invite expiry cron for ops",
    sprint_id: null,
    assignee_id: null,
    ticket_type: "task",
    priority: "low",
    tag_ids: ["tag-ops"],
  }),
  seedTicket({
    id: "t4",
    number: 12801,
    title: "Code freeze checklist for Giving Tuesday",
    sprint_id: "sp-freeze",
    assignee_id: "u-erin",
    ticket_type: "task",
    priority: "high",
    tag_ids: ["tag-freeze", "tag-ops"],
  }),
  seedTicket({
    id: "t5",
    number: 12790,
    title: "Lock deploy pipeline during freeze window",
    sprint_id: "sp-freeze",
    assignee_id: "u-lu",
    ticket_type: "bug",
    priority: "medium",
    tag_ids: ["tag-freeze"],
  }),
  seedTicket({
    id: "t6",
    number: 12600,
    title: "Board WIP indicator polish",
    sprint_id: "sp-next",
    assignee_id: "u-erin",
    ticket_type: "story",
    priority: "low",
    tag_ids: ["tag-frontend"],
  }),
];

/** Fixture-only: extra assignee chips so the preview can show more than one person. */
const DEMO_EXTRA_ASSIGNEES: Record<string, string[]> = {
  t1: ["u-erin"],
};

/**
 * Local fixture of the split Backlog (no Supabase). For Try Live / recordings when
 * workspace secrets are not available in this VM. Drag and Start update in-memory only.
 */
export function BacklogSplitDemo() {
  const [tickets, setTickets] = useState(SEED_TICKETS);
  const [sprints, setSprints] = useState(DEMO_SPRINTS);
  const [canEdit, setCanEdit] = useState(true);

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        <strong>Fixture demo</strong> — sample data only (not your Supabase workspace). Drag
        works in memory.{" "}
        <button type="button" className="underline" onClick={() => setCanEdit((v) => !v)}>
          {canEdit ? "Switch to View role" : "Switch to Admin/Edit"}
        </button>
      </div>
      <DemoSplitBoard
        tickets={tickets}
        plannedSprints={sprints}
        members={DEMO_MEMBERS}
        tags={DEMO_TAGS}
        canEdit={canEdit}
        onLocalMove={(move) => setTickets((prev) => applyBacklogMove(prev, move))}
        onStart={(sprintId) => setSprints((prev) => prev.filter((s) => s.id !== sprintId))}
      />
    </div>
  );
}

function DemoSplitBoard({
  tickets,
  plannedSprints,
  members,
  tags,
  canEdit,
  onLocalMove,
  onStart,
}: {
  tickets: BacklogTicket[];
  plannedSprints: SprintRecord[];
  members: MemberRow[];
  tags: TagOption[];
  canEdit: boolean;
  onLocalMove: (move: BacklogMove) => void;
  onStart: (sprintId: string) => void;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [target, setTarget] = useState<{
    sprintId: string | null;
    beforeId: string | null;
  } | null>(null);
  const [openSprints, setOpenSprints] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(plannedSprints.map((s) => [s.id, true])),
  );

  const backlog = generalBacklogTickets(tickets);
  const columns = buildPlannedColumns(plannedSprints, tickets);
  const backlogPoints = backlog.reduce((sum, t) => sum + (t.points ?? 0), 0);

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
        onLocalMove({ ticketId, sprintId, beforeTicketId: beforeId });
      },
    };
  }

  return (
    <div
      className="grid gap-0 overflow-hidden rounded-lg border border-[var(--border)] bg-white shadow-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
      data-testid="backlog-split-demo"
    >
      <section className="flex min-h-[28rem] flex-col border-b border-[var(--border)] lg:border-b-0 lg:border-r">
        <header className="flex items-baseline justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Backlog <span className="font-normal text-[var(--muted)]">({backlog.length})</span>
          </h2>
          {backlogPoints ? (
            <p className="text-xs text-[var(--muted)]">{backlogPoints} pts</p>
          ) : null}
        </header>
        <ul
          className={`flex flex-1 flex-col gap-2 overflow-y-auto p-3 ${
            target?.sprintId === null ? "bg-[var(--accent)]/5" : ""
          }`}
          {...listHandlers(null)}
        >
          {backlog.map((ticketRow) => (
            <Fragment key={ticketRow.id}>
              {target?.sprintId === null && target.beforeId === ticketRow.id ? (
                <DropLine />
              ) : null}
              <BacklogTicketPreview
                workspaceSlug="demo"
                ticket={ticketRow}
                assignees={demoAssignees(ticketRow, members)}
                tags={tags}
                dragging={draggingId === ticketRow.id}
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
        </ul>
      </section>

      <section className="flex min-h-[28rem] flex-col bg-[var(--surface)]">
        <header className="border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-base font-semibold text-[var(--ink)]">Upcoming sprints</h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Newest created at the top. Start moves a sprint to the Board.
          </p>
        </header>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
          {columns.map((column) => {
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
                    <button
                      type="button"
                      className={`${secondaryButtonClass} px-2.5 py-1.5`}
                      onClick={() => onStart(column.sprint.id)}
                    >
                      Start
                    </button>
                  ) : null}
                </header>
                {open || isTarget ? (
                  <ul
                    className={`flex min-h-16 flex-col gap-2 p-2 ${
                      isTarget ? "bg-[var(--accent)]/5" : ""
                    }`}
                    {...listHandlers(column.sprint.id)}
                  >
                    {column.tickets.map((ticketRow) => (
                      <Fragment key={ticketRow.id}>
                        {isTarget && target?.beforeId === ticketRow.id ? <DropLine /> : null}
                        <BacklogTicketPreview
                          workspaceSlug="demo"
                          ticket={ticketRow}
                          assignees={demoAssignees(ticketRow, members)}
                          tags={tags}
                          dragging={draggingId === ticketRow.id}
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
          })}
        </div>
      </section>
    </div>
  );
}

function DropLine() {
  return <li aria-hidden className="h-1 rounded bg-[var(--accent)]" />;
}

function demoAssignees(ticket: BacklogTicket, members: MemberRow[]): MemberRow[] {
  const ids = [
    ...(ticket.assignee_id ? [ticket.assignee_id] : []),
    ...(DEMO_EXTRA_ASSIGNEES[ticket.id] ?? []),
  ];
  const seen = new Set<string>();
  const out: MemberRow[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const member = members.find((m) => m.user_id === id);
    if (member) out.push(member);
  }
  return out;
}
