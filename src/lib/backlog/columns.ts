import { dropBeforeId } from "@/lib/board/columns";
import type { BacklogTicket, SprintRecord } from "@/types/app";

export { dropBeforeId };

/** List key for the general backlog (no sprint) or a planned sprint id. */
export type BacklogListKey = string | null;

export type BacklogMove = {
  ticketId: string;
  /** null = general backlog; otherwise a planned sprint id. */
  sprintId: string | null;
  beforeTicketId?: string | null;
};

export type BacklogSprintColumn = {
  sprint: SprintRecord;
  tickets: BacklogTicket[];
  points: number;
};

/** Tickets with no sprint, preserving arrival order. */
export function generalBacklogTickets(
  tickets: readonly BacklogTicket[],
): BacklogTicket[] {
  return tickets.filter((t) => t.sprint_id === null);
}

/** One column per planned sprint (caller supplies newest-first order). */
export function buildPlannedColumns(
  sprints: readonly SprintRecord[],
  tickets: readonly BacklogTicket[],
): BacklogSprintColumn[] {
  return sprints.map((sprint) => {
    const inSprint = tickets.filter((t) => t.sprint_id === sprint.id);
    return {
      sprint,
      tickets: inSprint,
      points: inSprint.reduce((sum, t) => sum + (t.points ?? 0), 0),
    };
  });
}

/**
 * Same result the database gives `move_backlog_ticket`: ticket lands in `sprintId`,
 * directly in front of `beforeTicketId` when that card is in the list, otherwise at the bottom.
 */
export function applyBacklogMove(
  tickets: readonly BacklogTicket[],
  move: BacklogMove,
): BacklogTicket[] {
  const moving = tickets.find((t) => t.id === move.ticketId);
  if (!moving) return [...tickets];

  const rest = tickets.filter((t) => t.id !== move.ticketId);
  const moved: BacklogTicket = { ...moving, sprint_id: move.sprintId };

  const before =
    move.beforeTicketId && move.beforeTicketId !== move.ticketId
      ? rest.find(
          (t) =>
            t.id === move.beforeTicketId &&
            (t.sprint_id ?? null) === (move.sprintId ?? null),
        )
      : undefined;

  if (!before) return [...rest, moved];
  const index = rest.indexOf(before);
  return [...rest.slice(0, index), moved, ...rest.slice(index)];
}

/** Human-readable duration between two ISO dates (inclusive weeks, or days if under a week). */
export function sprintDurationLabel(
  startsOn: string | null,
  endsOn: string | null,
): string | null {
  if (!startsOn || !endsOn) return null;
  const start = Date.parse(`${startsOn}T00:00:00Z`);
  const end = Date.parse(`${endsOn}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const days = Math.round((end - start) / 86_400_000) + 1;
  if (days >= 7 && days % 7 === 0) {
    const weeks = days / 7;
    return `${weeks}w`;
  }
  return `${days}d`;
}
