import { describe, expect, it } from "vitest";
import {
  SPRINT_GOAL_MAX,
  otherOpenSprints,
  parseCompleteChoice,
  parseDateInput,
  parseSprintInput,
} from "@/lib/sprints/rules";

const fields = (values: Record<string, string>) => (key: string) => values[key] ?? "";
const UUID = "3f6c2a4e-8b1d-4c53-9a7e-0d2b5f8e1c34";

describe("parseDateInput", () => {
  it("accepts real dates and blanks", () => {
    expect(parseDateInput("2026-12-02", "start date")).toEqual({ ok: true, value: "2026-12-02" });
    expect(parseDateInput("  ", "start date")).toEqual({ ok: true, value: null });
  });

  it("rejects bad formats and impossible dates", () => {
    expect(parseDateInput("12/02/2026", "start date").ok).toBe(false);
    expect(parseDateInput("2026-02-30", "start date").ok).toBe(false);
  });
});

describe("parseSprintInput", () => {
  it("parses a full form", () => {
    const result = parseSprintInput(
      fields({ name: " Sprint 1 ", goal: " Ship it ", starts_on: "2026-12-01", ends_on: "2026-12-14" }),
    );
    expect(result).toEqual({
      ok: true,
      value: { name: "Sprint 1", goal: "Ship it", starts_on: "2026-12-01", ends_on: "2026-12-14" },
    });
  });

  it("treats goal and dates as optional", () => {
    const result = parseSprintInput(fields({ name: "Sprint 2" }));
    expect(result).toEqual({
      ok: true,
      value: { name: "Sprint 2", goal: null, starts_on: null, ends_on: null },
    });
  });

  it("requires a name", () => {
    expect(parseSprintInput(fields({ name: "  " })).ok).toBe(false);
  });

  it("rejects an end date before the start date", () => {
    const result = parseSprintInput(
      fields({ name: "S", starts_on: "2026-12-10", ends_on: "2026-12-01" }),
    );
    expect(result.ok).toBe(false);
  });

  it("rejects an overlong goal", () => {
    const result = parseSprintInput(fields({ name: "S", goal: "x".repeat(SPRINT_GOAL_MAX + 1) }));
    expect(result.ok).toBe(false);
  });
});

describe("parseCompleteChoice", () => {
  it("needs no choice when nothing is unfinished", () => {
    expect(parseCompleteChoice(fields({}), 0)).toEqual({
      ok: true,
      value: { unfinished: null, targetSprintId: null },
    });
  });

  it("never decides for the user when tickets are unfinished", () => {
    expect(parseCompleteChoice(fields({}), 3).ok).toBe(false);
    expect(parseCompleteChoice(fields({ unfinished: "delete" }), 3).ok).toBe(false);
  });

  it("accepts leave and backlog", () => {
    expect(parseCompleteChoice(fields({ unfinished: "leave" }), 2)).toEqual({
      ok: true,
      value: { unfinished: "leave", targetSprintId: null },
    });
    expect(parseCompleteChoice(fields({ unfinished: "backlog" }), 2).ok).toBe(true);
  });

  it("needs a real target sprint for the sprint choice", () => {
    expect(parseCompleteChoice(fields({ unfinished: "sprint" }), 2).ok).toBe(false);
    expect(
      parseCompleteChoice(fields({ unfinished: "sprint", target_sprint_id: "nope" }), 2).ok,
    ).toBe(false);
    expect(
      parseCompleteChoice(fields({ unfinished: "sprint", target_sprint_id: UUID }), 2),
    ).toEqual({ ok: true, value: { unfinished: "sprint", targetSprintId: UUID } });
  });
});

describe("otherOpenSprints", () => {
  it("excludes the current and completed sprints", () => {
    const sprints = [
      { id: "a", status: "active" as const },
      { id: "b", status: "planned" as const },
      { id: "c", status: "completed" as const },
      { id: "d", status: "active" as const },
    ];
    expect(otherOpenSprints(sprints, "a").map((s) => s.id)).toEqual(["b", "d"]);
  });
});
