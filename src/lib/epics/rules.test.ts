import { describe, expect, it } from "vitest";
import {
  ATTACH_TICKETS_MAX,
  EMPTY_EPIC_TOTALS,
  EPIC_COLORS,
  EPIC_DESCRIPTION_MAX,
  epicOptionLabel,
  groupTicketsByStage,
  isEpicColor,
  isEpicOverdue,
  parseEpicInput,
  parseTicketIds,
  toEpicTotals,
} from "@/lib/epics/rules";
import { filterByEpic, parseBoardEpicFilter } from "@/lib/board/epic-filter";

const fields = (values: Record<string, string>) => (key: string) => values[key] ?? "";
const UUID = "3f6c2a4e-8b1d-4c53-9a7e-0d2b5f8e1c34";
const UUID2 = "9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d";

describe("parseEpicInput", () => {
  it("parses a full form and trims", () => {
    const result = parseEpicInput(
      fields({
        title: "  Checkout redesign ",
        description: " New flow ",
        owner_id: UUID,
        target_date: "2026-12-31",
        color: "#2563EB",
      }),
    );
    expect(result).toEqual({
      ok: true,
      value: {
        title: "Checkout redesign",
        description: "New flow",
        owner_id: UUID,
        target_date: "2026-12-31",
        color: "#2563eb",
      },
    });
  });

  it("turns blank optional fields into null", () => {
    const result = parseEpicInput(fields({ title: "Epic" }));
    expect(result).toEqual({
      ok: true,
      value: { title: "Epic", description: null, owner_id: null, target_date: null, color: null },
    });
  });

  it("rejects a blank or too long title", () => {
    expect(parseEpicInput(fields({ title: "   " })).ok).toBe(false);
    expect(parseEpicInput(fields({ title: "x".repeat(81) })).ok).toBe(false);
  });

  it("rejects an over-long description, bad owner, bad date and unknown colour", () => {
    expect(
      parseEpicInput(fields({ title: "E", description: "x".repeat(EPIC_DESCRIPTION_MAX + 1) })).ok,
    ).toBe(false);
    expect(parseEpicInput(fields({ title: "E", owner_id: "nope" })).ok).toBe(false);
    expect(parseEpicInput(fields({ title: "E", target_date: "2026-02-30" })).ok).toBe(false);
    expect(parseEpicInput(fields({ title: "E", color: "#123456" })).ok).toBe(false);
  });
});

describe("isEpicColor", () => {
  it("accepts palette colours only", () => {
    expect(EPIC_COLORS.every((c) => isEpicColor(c.value))).toBe(true);
    expect(isEpicColor("red")).toBe(false);
    expect(isEpicColor(null)).toBe(false);
  });
});

describe("parseTicketIds", () => {
  it("de-duplicates valid ids", () => {
    expect(parseTicketIds([UUID, UUID, ` ${UUID2} `])).toEqual({ ok: true, value: [UUID, UUID2] });
  });

  it("rejects empty, invalid and oversized selections", () => {
    expect(parseTicketIds([]).ok).toBe(false);
    expect(parseTicketIds(["", "  "]).ok).toBe(false);
    expect(parseTicketIds([UUID, "not-an-id"]).ok).toBe(false);
    const many = Array.from({ length: ATTACH_TICKETS_MAX + 1 }, (_, i) =>
      `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(parseTicketIds(many).ok).toBe(false);
  });
});

describe("toEpicTotals", () => {
  it("maps a database row and tolerates missing rows", () => {
    expect(
      toEpicTotals({
        epic_id: UUID,
        ticket_count: 4,
        done_count: 3,
        points_total: 65,
        points_done: 44,
      }),
    ).toEqual({ tickets: 4, doneTickets: 3, points: 65, donePoints: 44 });
    expect(toEpicTotals(undefined)).toEqual(EMPTY_EPIC_TOTALS);
  });

  it("copes with numeric strings from the database", () => {
    const row = { epic_id: UUID, ticket_count: "2", done_count: "1", points_total: "8", points_done: "0" };
    expect(toEpicTotals(row as never)).toEqual({ tickets: 2, doneTickets: 1, points: 8, donePoints: 0 });
  });
});

describe("isEpicOverdue", () => {
  const open = { tickets: 3, doneTickets: 1, points: 0, donePoints: 0 };
  const finished = { tickets: 3, doneTickets: 3, points: 0, donePoints: 0 };

  it("is overdue only when past target with unfinished work", () => {
    expect(isEpicOverdue("2026-11-30", open, "2026-12-01")).toBe(true);
    expect(isEpicOverdue("2026-11-30", finished, "2026-12-01")).toBe(false);
    expect(isEpicOverdue("2026-12-01", open, "2026-12-01")).toBe(false);
    expect(isEpicOverdue(null, open, "2026-12-01")).toBe(false);
    expect(isEpicOverdue("2026-11-30", EMPTY_EPIC_TOTALS, "2026-12-01")).toBe(false);
  });
});

describe("epicOptionLabel", () => {
  it("marks archived epics", () => {
    expect(epicOptionLabel({ title: "Search" })).toBe("Search");
    expect(epicOptionLabel({ title: "Search", archived: true })).toBe("Search (archived)");
  });
});

describe("groupTicketsByStage", () => {
  const stages = [
    { id: "b", name: "Done", position: 2, is_done: true },
    { id: "a", name: "To do", position: 1, is_done: false },
  ];
  it("orders by position and totals points", () => {
    const groups = groupTicketsByStage(stages, [
      { stage_id: "a", points: 8 },
      { stage_id: "a", points: null },
      { stage_id: "b", points: 21 },
    ]);
    expect(groups.map((g) => g.stage.name)).toEqual(["To do", "Done"]);
    expect(groups.map((g) => g.tickets.length)).toEqual([2, 1]);
    expect(groups.map((g) => g.points)).toEqual([8, 21]);
  });
});

describe("board epic filter", () => {
  it("parses the query value", () => {
    expect(parseBoardEpicFilter(undefined)).toBe("any");
    expect(parseBoardEpicFilter("")).toBe("any");
    expect(parseBoardEpicFilter("garbage")).toBe("any");
    expect(parseBoardEpicFilter("none")).toBe("none");
    expect(parseBoardEpicFilter([UUID, UUID2])).toBe(UUID);
  });

  it("filters tickets", () => {
    const tickets = [
      { id: 1, epic_id: UUID },
      { id: 2, epic_id: null },
      { id: 3, epic_id: UUID2 },
    ];
    expect(filterByEpic(tickets, "any")).toHaveLength(3);
    expect(filterByEpic(tickets, "none").map((t) => t.id)).toEqual([2]);
    expect(filterByEpic(tickets, UUID).map((t) => t.id)).toEqual([1]);
  });
});
