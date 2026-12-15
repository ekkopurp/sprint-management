import { describe, expect, it } from "vitest";
import { hasActiveFilters, parseTicketFilters, sanitizeSearch, ticketListQuery } from "@/lib/tickets/filters";

const UUID = "123e4567-e89b-42d3-a456-426614174000";

describe("parseTicketFilters", () => {
  it("defaults to everything, manual order, hiding archived", () => {
    const filters = parseTicketFilters({});
    expect(filters).toMatchObject({
      q: "",
      type: null,
      priority: null,
      size: null,
      assignee: "any",
      tag: null,
      epic: "any",
      sprint: "any",
      group: "any",
      archived: false,
      sort: "manual",
    });
    expect(hasActiveFilters(filters)).toBe(false);
  });

  it("accepts valid values", () => {
    const filters = parseTicketFilters({
      q: "login",
      type: "bug",
      priority: "high",
      size: "m",
      assignee: UUID,
      tag: UUID,
      epic: "none",
      sprint: "backlog",
      archived: "1",
      sort: "priority",
    });
    expect(filters).toMatchObject({
      q: "login",
      type: "bug",
      priority: "high",
      size: "m",
      assignee: UUID,
      tag: UUID,
      epic: "none",
      sprint: "backlog",
      archived: true,
      sort: "priority",
    });
    expect(hasActiveFilters(filters)).toBe(true);
  });

  it("ignores junk and uses the first value of repeated params", () => {
    const filters = parseTicketFilters({
      type: "nonsense",
      priority: "urgent",
      assignee: "x",
      sprint: "'; drop",
      sort: "random",
      q: ["first", "second"],
    });
    expect(filters.type).toBeNull();
    expect(filters.priority).toBeNull();
    expect(filters.assignee).toBe("any");
    expect(filters.sprint).toBe("any");
    expect(filters.sort).toBe("manual");
    expect(filters.q).toBe("first");
    expect(filters.group).toBe("any");
  });

  it("keeps a sprint group in the address and treats it as an active filter", () => {
    const filters = parseTicketFilters({ group: UUID, q: "login" });
    expect(filters.group).toBe(UUID);
    expect(hasActiveFilters(filters)).toBe(true);
    expect(ticketListQuery(filters, "none")).toBe(`?q=login&group=none`);
    expect(ticketListQuery({ ...filters, group: "any" })).toBe("?q=login");
  });
});

describe("sanitizeSearch", () => {
  it("removes characters that are special in filters", () => {
    expect(sanitizeSearch('a,b(c)%d_e"f')).toBe("a b c d e f");
  });
  it("limits length", () => {
    expect(sanitizeSearch("x".repeat(300)).length).toBe(100);
  });
});
