import type { BoardTicket, SprintTotals, StageRow } from "@/types/app";

export type BoardColumn = {
  stage: StageRow;
  tickets: BoardTicket[];
  points: number;
};

export type BoardMove = {
  ticketId: string;
  stageId: string;
  /** The card the moved ticket was dropped in front of; null/undefined = bottom of the column. */
  beforeTicketId?: string | null;
};

/** One column per stage (in stage order). Tickets keep the order they arrive in. */
export function buildColumns(
  stages: readonly StageRow[],
  tickets: readonly BoardTicket[],
): BoardColumn[] {
  const ordered = [...stages].sort((a, b) => a.position - b.position);
  return ordered.map((stage) => {
    const inStage = tickets.filter((t) => t.stage_id === stage.id);
    return {
      stage,
      tickets: inStage,
      points: inStage.reduce((sum, t) => sum + (t.points ?? 0), 0),
    };
  });
}

/**
 * Same result the database gives `move_ticket`: the ticket lands in `stageId`, directly in front
 * of `beforeTicketId` when that card is in the column, otherwise at the bottom.
 */
export function applyBoardMove(
  tickets: readonly BoardTicket[],
  move: BoardMove,
): BoardTicket[] {
  const moving = tickets.find((t) => t.id === move.ticketId);
  if (!moving) return [...tickets];

  const rest = tickets.filter((t) => t.id !== move.ticketId);
  const moved: BoardTicket = { ...moving, stage_id: move.stageId };

  const before =
    move.beforeTicketId && move.beforeTicketId !== move.ticketId
      ? rest.find((t) => t.id === move.beforeTicketId && t.stage_id === move.stageId)
      : undefined;

  if (!before) return [...rest, moved];
  const index = rest.indexOf(before);
  return [...rest.slice(0, index), moved, ...rest.slice(index)];
}

/** Ticket / point totals, with "done" meaning the stage is marked finished (`is_done`). */
export function summarizeBoard(
  stages: readonly StageRow[],
  tickets: readonly BoardTicket[],
): SprintTotals {
  const doneStages = new Set(stages.filter((s) => s.is_done).map((s) => s.id));
  const totals: SprintTotals = { tickets: 0, points: 0, doneTickets: 0, donePoints: 0 };
  for (const ticket of tickets) {
    totals.tickets += 1;
    totals.points += ticket.points ?? 0;
    if (doneStages.has(ticket.stage_id)) {
      totals.doneTickets += 1;
      totals.donePoints += ticket.points ?? 0;
    }
  }
  return totals;
}

export function percentDone(totals: SprintTotals): number {
  if (totals.points > 0) return Math.round((totals.donePoints / totals.points) * 100);
  if (totals.tickets > 0) return Math.round((totals.doneTickets / totals.tickets) * 100);
  return 0;
}

/** Tickets that are not in a finished stage (what the complete-sprint prompt asks about). */
export function unfinishedTickets(
  stages: readonly StageRow[],
  tickets: readonly BoardTicket[],
): BoardTicket[] {
  const doneStages = new Set(stages.filter((s) => s.is_done).map((s) => s.id));
  return tickets.filter((t) => !doneStages.has(t.stage_id));
}

/**
 * Where a card dropped at height `clientY` should go: the id of the card it lands in front of,
 * or null for the bottom of the column. `cards` are the column's other cards, top to bottom.
 */
export function dropBeforeId(
  cards: ReadonlyArray<{ id: string; top: number; height: number }>,
  clientY: number,
): string | null {
  for (const card of cards) {
    if (clientY < card.top + card.height / 2) return card.id;
  }
  return null;
}
