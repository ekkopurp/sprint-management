import { describe, expect, it } from "vitest";
import {
  applyBacklogMove,
  buildPlannedColumns,
  generalBacklogTickets,
  sprintDurationLabel,
} from "@/lib/backlog/columns";
import type { BacklogTicket, SprintRecord } from "@/types/app";

function ticket(
  id: string,
  sprint_id: string | null,
  number = 1,
): BacklogTicket {
  return {
    id,
    number,
    title: `Ticket ${id}`,
    description: null,
    ticket_type: "task",
    priority: "medium",
    size: null,
    points: 8,
    stage_id: "st1",
    sprint_id,
    epic_id: null,
    assignee_ids: [],
    reporter_id: null,
    archived_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    tag_ids: [],
    sprint_group_ids: [],
    position: number * 1024,
  };
}

const sprints: SprintRecord[] = [
  {
    id: "sp-new",
    name: "2/18/27 - 3/3/27",
    goal: null,
    status: "planned",
    starts_on: "2027-02-18",
    ends_on: "2027-03-03",
    created_at: "2026-12-02T00:00:00Z",
  },
  {
    id: "sp-old",
    name: "12/10/26 - 12/23/26",
    goal: null,
    status: "planned",
    starts_on: "2026-12-10",
    ends_on: "2026-12-23",
    created_at: "2026-11-01T00:00:00Z",
  },
];

describe("generalBacklogTickets / buildPlannedColumns", () => {
  it("splits unassigned tickets from planned sprint columns (empty sprints kept)", () => {
    const tickets = [
      ticket("t1", null, 1),
      ticket("t2", "sp-old", 2),
      ticket("t3", null, 3),
    ];
    expect(generalBacklogTickets(tickets).map((t) => t.id)).toEqual(["t1", "t3"]);
    const columns = buildPlannedColumns(sprints, tickets);
    expect(columns.map((c) => c.sprint.id)).toEqual(["sp-new", "sp-old"]);
    expect(columns[0].tickets).toEqual([]);
    expect(columns[1].tickets.map((t) => t.id)).toEqual(["t2"]);
    expect(columns[1].points).toBe(8);
  });
});

describe("applyBacklogMove", () => {
  const tickets = [
    ticket("t1", null, 1),
    ticket("t2", null, 2),
    ticket("t3", "sp-old", 3),
  ];

  it("moves a backlog ticket into a sprint list", () => {
    const next = applyBacklogMove(tickets, {
      ticketId: "t1",
      sprintId: "sp-old",
      beforeTicketId: "t3",
    });
    expect(next.filter((t) => t.sprint_id === "sp-old").map((t) => t.id)).toEqual([
      "t1",
      "t3",
    ]);
    expect(next.find((t) => t.id === "t1")?.sprint_id).toBe("sp-old");
  });

  it("reorders inside the general backlog", () => {
    const next = applyBacklogMove(tickets, {
      ticketId: "t2",
      sprintId: null,
      beforeTicketId: "t1",
    });
    expect(generalBacklogTickets(next).map((t) => t.id)).toEqual(["t2", "t1"]);
  });

  it("returns a ticket to the general backlog at the bottom", () => {
    const next = applyBacklogMove(tickets, { ticketId: "t3", sprintId: null });
    expect(generalBacklogTickets(next).map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
  });
});

describe("sprintDurationLabel", () => {
  it("formats whole weeks and day spans", () => {
    expect(sprintDurationLabel("2026-12-10", "2026-12-23")).toBe("2w");
    expect(sprintDurationLabel("2026-12-01", "2026-12-03")).toBe("3d");
    expect(sprintDurationLabel(null, "2026-12-03")).toBeNull();
  });
});
