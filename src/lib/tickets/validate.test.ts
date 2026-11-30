import { describe, expect, it } from "vitest";
import {
  COMMENT_MAX,
  TITLE_MAX,
  parseShortName,
  parseTicketInput,
  validateCommentBody,
} from "@/lib/tickets/validate";

const UUID = "123e4567-e89b-42d3-a456-426614174000";

function form(fields: Record<string, string>) {
  const base: Record<string, string> = {
    title: "Fix login",
    ticket_type: "bug",
    priority: "high",
  };
  const all = { ...base, ...fields };
  return (key: string) => all[key] ?? "";
}

describe("parseTicketInput", () => {
  it("accepts a minimal ticket", () => {
    const result = parseTicketInput(form({}));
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
        assignee_id: null,
        tagNames: [],
      },
    });
  });

  it("accepts every locked field", () => {
    const result = parseTicketInput(
      form({
        description: " details ",
        size: "xl",
        sprint_id: UUID,
        epic_id: UUID,
        assignee_id: UUID,
        tags: "a, b",
        ticket_type: "integration",
        priority: "low",
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.size).toBe("xl");
      expect(result.value.description).toBe("details");
      expect(result.value.tagNames).toEqual(["a", "b"]);
      expect(result.value.ticket_type).toBe("integration");
    }
  });

  it("requires a title and enforces its length", () => {
    expect(parseTicketInput(form({ title: "   " })).ok).toBe(false);
    expect(parseTicketInput(form({ title: "x".repeat(TITLE_MAX + 1) })).ok).toBe(false);
  });

  it("rejects values outside the locked option lists", () => {
    expect(parseTicketInput(form({ priority: "urgent" })).ok).toBe(false);
    expect(parseTicketInput(form({ priority: "none" })).ok).toBe(false);
    expect(parseTicketInput(form({ ticket_type: "epic" })).ok).toBe(false);
    expect(parseTicketInput(form({ size: "xxl" })).ok).toBe(false);
  });

  it("rejects malformed ids", () => {
    expect(parseTicketInput(form({ sprint_id: "nope" })).ok).toBe(false);
    expect(parseTicketInput(form({ assignee_id: "1; drop table" })).ok).toBe(false);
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
