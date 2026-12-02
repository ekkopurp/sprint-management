import { describe, expect, it } from "vitest";
import {
  COMMENT_MAX,
  TITLE_MAX,
  parseAssigneeIds,
  parseShortName,
  parseTicketInput,
  validateCommentBody,
} from "@/lib/tickets/validate";

const UUID = "123e4567-e89b-42d3-a456-426614174000";
const UUID2 = "123e4567-e89b-42d3-a456-426614174001";

function form(fields: Record<string, string>, multi: Record<string, string[]> = {}) {
  const base: Record<string, string> = {
    title: "Fix login",
    ticket_type: "bug",
    priority: "high",
  };
  const all = { ...base, ...fields };
  return {
    get: (key: string) => all[key] ?? "",
    getAll: (key: string) => multi[key] ?? [],
  };
}

describe("parseTicketInput", () => {
  it("accepts a minimal ticket with no assignees", () => {
    const { get, getAll } = form({});
    const result = parseTicketInput(get, getAll);
    expect(result).toEqual({
      ok: true,
      value: {
        title: "Fix login",
        description: null,
        ticket_type: "bug",
        priority: "high",
        size: null,
        sprint_id: null,
        epic_id: null,
        assignee_ids: [],
        tagNames: [],
      },
    });
  });

  it("accepts multiple assignees", () => {
    const { get, getAll } = form(
      {
        description: " details ",
        size: "xl",
        sprint_id: UUID,
        epic_id: UUID,
        tags: "a, b",
        ticket_type: "integration",
        priority: "low",
      },
      { assignee_ids: [UUID, UUID2, UUID] },
    );
    const result = parseTicketInput(get, getAll);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.assignee_ids).toEqual([UUID, UUID2]);
      expect(result.value.tagNames).toEqual(["a", "b"]);
    }
  });

  it("falls back to legacy single assignee_id", () => {
    const { get, getAll } = form({ assignee_id: UUID });
    const result = parseTicketInput(get, getAll);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.assignee_ids).toEqual([UUID]);
  });

  it("requires a title and enforces its length", () => {
    expect(parseTicketInput(form({ title: "   " }).get).ok).toBe(false);
    expect(parseTicketInput(form({ title: "x".repeat(TITLE_MAX + 1) }).get).ok).toBe(false);
  });

  it("rejects values outside the locked option lists", () => {
    expect(parseTicketInput(form({ priority: "urgent" }).get).ok).toBe(false);
    expect(parseTicketInput(form({ priority: "none" }).get).ok).toBe(false);
    expect(parseTicketInput(form({ ticket_type: "epic" }).get).ok).toBe(false);
    expect(parseTicketInput(form({ size: "xxl" }).get).ok).toBe(false);
  });

  it("rejects malformed ids", () => {
    expect(parseTicketInput(form({ sprint_id: "nope" }).get).ok).toBe(false);
    expect(parseAssigneeIds(["1; drop table"]).ok).toBe(false);
  });
});

describe("validateCommentBody", () => {
  it("rejects blank and too-long comments", () => {
    expect(validateCommentBody("  ")).not.toBeNull();
    expect(validateCommentBody("x".repeat(COMMENT_MAX + 1))).not.toBeNull();
    expect(validateCommentBody("looks good @bob")).toBeNull();
  });
});

describe("parseShortName", () => {
  it("trims and collapses spaces", () => {
    expect(parseShortName("  Sprint   1 ", "sprint")).toEqual({ ok: true, name: "Sprint 1" });
  });
  it("rejects blank names", () => {
    expect(parseShortName(" ", "epic").ok).toBe(false);
  });
});
