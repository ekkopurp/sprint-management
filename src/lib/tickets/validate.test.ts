import { describe, expect, it } from "vitest";
import {
  DESCRIPTION_STORED_MAX,
  DESCRIPTION_MAX,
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
    const { get, getAll } = form({ tags_mode: "chips" });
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
        tagIds: [],
        newTags: [],
        sprintGroupIds: null,
      },
    });
  });

  it("accepts multiple assignees and chip-picked tags", () => {
    const { get, getAll } = form(
      {
        description: " details ",
        size: "xl",
        sprint_id: UUID,
        epic_id: UUID,
        tags_mode: "chips",
        ticket_type: "integration",
        priority: "low",
      },
      {
        assignee_ids: [UUID, UUID2, UUID],
        tag_ids: [UUID],
        new_tag_names: ["urgent"],
        new_tag_colors: ["#dc2626"],
      },
    );
    const result = parseTicketInput(get, getAll);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.assignee_ids).toEqual([UUID, UUID2]);
      expect(result.value.tagIds).toEqual([UUID]);
      expect(result.value.newTags).toEqual([{ name: "urgent", color: "#dc2626" }]);
    }
  });

  it("falls back to legacy free-text tags when chips mode is off", () => {
    const { get, getAll } = form({ tags: "a, b" });
    const result = parseTicketInput(get, getAll);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.tagIds).toEqual([]);
      expect(result.value.newTags.map((t) => t.name)).toEqual(["a", "b"]);
    }
  });

  it("falls back to legacy single assignee_id", () => {
    const { get, getAll } = form({ assignee_id: UUID, tags_mode: "chips" });
    const result = parseTicketInput(get, getAll);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.assignee_ids).toEqual([UUID]);
  });

  it("accepts a short note with a large pasted image", () => {
    const description = `<p>Button is misaligned</p><img src="data:image/png;base64,${"A".repeat(25_000)}" alt="">`;
    const result = parseTicketInput(form({ description, tags_mode: "chips" }).get);
    expect(result.ok).toBe(true);
  });

  it("rejects description text over the limit", () => {
    const result = parseTicketInput(
      form({ description: "x".repeat(DESCRIPTION_MAX + 1), tags_mode: "chips" }).get,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(String(DESCRIPTION_MAX));
  });

  it("requires a title and enforces its length", () => {
    expect(parseTicketInput(form({ title: "   ", tags_mode: "chips" }).get).ok).toBe(false);
    expect(
      parseTicketInput(form({ title: "x".repeat(TITLE_MAX + 1), tags_mode: "chips" }).get).ok,
    ).toBe(false);
  });

  it("rejects values outside the locked option lists", () => {
    expect(parseTicketInput(form({ priority: "urgent", tags_mode: "chips" }).get).ok).toBe(
      false,
    );
    expect(parseTicketInput(form({ priority: "none", tags_mode: "chips" }).get).ok).toBe(false);
    expect(parseTicketInput(form({ ticket_type: "epic", tags_mode: "chips" }).get).ok).toBe(
      false,
    );
    expect(parseTicketInput(form({ size: "xxl", tags_mode: "chips" }).get).ok).toBe(false);
  });

  it("rejects malformed ids", () => {
    expect(parseTicketInput(form({ sprint_id: "nope", tags_mode: "chips" }).get).ok).toBe(
      false,
    );
    expect(parseAssigneeIds(["1; drop table"]).ok).toBe(false);
  });
});

describe("validateCommentBody", () => {
  it("allows long formatted comments and still rejects an empty one", () => {
    expect(validateCommentBody("  ")).not.toBeNull();
    expect(validateCommentBody("<p><br></p>")).not.toBeNull();
    expect(validateCommentBody("x".repeat(8_000))).toBeNull();
    expect(validateCommentBody(`<p>${"x".repeat(8_000)}</p>`)).toBeNull();
    expect(validateCommentBody("x".repeat(DESCRIPTION_STORED_MAX + 1))).not.toBeNull();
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
