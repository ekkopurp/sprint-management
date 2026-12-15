import { describe, expect, it } from "vitest";
import {
  applyBoardMove,
  buildColumns,
  dropBeforeId,
  percentDone,
  summarizeBoard,
  unfinishedTickets,
} from "@/lib/board/columns";
import type { BoardTicket, StageRow } from "@/types/app";

const stages: StageRow[] = [
  { id: "s2", name: "In Progress", position: 2, is_done: false },
  { id: "s1", name: "To Do", position: 1, is_done: false },
  { id: "s3", name: "Done", position: 3, is_done: true },
];

function ticket(id: string, stage_id: string, points: number | null = null): BoardTicket {
  return {
    id,
    number: Number(id.replace(/\D/g, "")) || 1,
    title: `Ticket ${id}`,
    ticket_type: "task",
    priority: "medium",
    size: null,
    points,
    stage_id,
    sprint_id: "sp1",
    assignee_ids: [],
    epic_id: null,
    sprint_group_ids: [],
  };
}

describe("buildColumns", () => {
  it("orders columns by stage position and keeps ticket order", () => {
    const tickets = [ticket("t1", "s1", 2), ticket("t2", "s3", 8), ticket("t3", "s1", 8)];
    const columns = buildColumns(stages, tickets);
    expect(columns.map((c) => c.stage.id)).toEqual(["s1", "s2", "s3"]);
    expect(columns[0].tickets.map((t) => t.id)).toEqual(["t1", "t3"]);
    expect(columns[0].points).toBe(10);
    expect(columns[1].tickets).toEqual([]);
  });
});

describe("applyBoardMove", () => {
  const tickets = [ticket("t1", "s1"), ticket("t2", "s1"), ticket("t3", "s2")];

  it("appends to the bottom of the target column when no neighbour is given", () => {
    const next = applyBoardMove(tickets, { ticketId: "t1", stageId: "s2" });
    expect(next.map((t) => `${t.id}:${t.stage_id}`)).toEqual(["t2:s1", "t3:s2", "t1:s2"]);
  });

  it("inserts in front of the given card", () => {
    const next = applyBoardMove(tickets, { ticketId: "t1", stageId: "s2", beforeTicketId: "t3" });
    expect(next.filter((t) => t.stage_id === "s2").map((t) => t.id)).toEqual(["t1", "t3"]);
  });

  it("reorders inside the same column", () => {
    const next = applyBoardMove(tickets, { ticketId: "t2", stageId: "s1", beforeTicketId: "t1" });
    expect(next.filter((t) => t.stage_id === "s1").map((t) => t.id)).toEqual(["t2", "t1"]);
  });

  it("falls back to the bottom when the neighbour is in another column", () => {
    const next = applyBoardMove(tickets, { ticketId: "t1", stageId: "s2", beforeTicketId: "t2" });
    expect(next.filter((t) => t.stage_id === "s2").map((t) => t.id)).toEqual(["t3", "t1"]);
  });

  it("ignores an unknown ticket and does not mutate the input", () => {
    const copy = JSON.stringify(tickets);
    expect(applyBoardMove(tickets, { ticketId: "nope", stageId: "s2" })).toHaveLength(3);
    applyBoardMove(tickets, { ticketId: "t1", stageId: "s3" });
    expect(JSON.stringify(tickets)).toBe(copy);
  });
});

describe("summarizeBoard / percentDone / unfinishedTickets", () => {
  const tickets = [ticket("t1", "s1", 8), ticket("t2", "s3", 2), ticket("t3", "s3", 8)];

  it("counts tickets and points in finished stages as done", () => {
    expect(summarizeBoard(stages, tickets)).toEqual({
      tickets: 3,
      points: 18,
      doneTickets: 2,
      donePoints: 10,
    });
  });

  it("uses points for the percentage when there are points", () => {
    expect(percentDone(summarizeBoard(stages, tickets))).toBe(56);
  });

  it("falls back to ticket counts when nothing has points", () => {
    const unsized = [ticket("t1", "s1"), ticket("t2", "s3")];
    expect(percentDone(summarizeBoard(stages, unsized))).toBe(50);
  });

  it("is 0 for an empty board", () => {
    expect(percentDone(summarizeBoard(stages, []))).toBe(0);
  });

  it("lists only tickets outside finished stages", () => {
    expect(unfinishedTickets(stages, tickets).map((t) => t.id)).toEqual(["t1"]);
  });
});

describe("dropBeforeId", () => {
  const cards = [
    { id: "a", top: 0, height: 100 },
    { id: "b", top: 110, height: 100 },
  ];

  it("returns the first card whose midpoint is below the pointer", () => {
    expect(dropBeforeId(cards, 20)).toBe("a");
    expect(dropBeforeId(cards, 120)).toBe("b");
  });

  it("returns null at the bottom or in an empty column", () => {
    expect(dropBeforeId(cards, 400)).toBeNull();
    expect(dropBeforeId([], 10)).toBeNull();
  });
});
