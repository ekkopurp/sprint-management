import { describe, expect, it } from "vitest";
import {
  MAX_SPRINT_GROUPS_PER_TICKET,
  SPRINT_GROUP_NAME_MAX,
  filterBySprintGroup,
  parseSprintGroupFilter,
  parseSprintGroupIds,
  parseSprintGroupName,
} from "@/lib/sprint-groups/rules";

const GROUP = "123e4567-e89b-42d3-a456-426614174000";
const OTHER = "123e4567-e89b-42d3-a456-426614174001";

describe("parseSprintGroupName", () => {
  it("trims and keeps a usable name", () => {
    expect(parseSprintGroupName("  Platform   team ")).toEqual({
      ok: true,
      name: "Platform team",
    });
  });

  it("rejects an empty or oversized name", () => {
    expect(parseSprintGroupName("   ").ok).toBe(false);
    expect(parseSprintGroupName("a".repeat(SPRINT_GROUP_NAME_MAX + 1)).ok).toBe(false);
  });
});

describe("parseSprintGroupFilter", () => {
  it("accepts none, a group id, and treats anything else as all", () => {
    expect(parseSprintGroupFilter("none")).toBe("none");
    expect(parseSprintGroupFilter([GROUP])).toBe(GROUP);
    expect(parseSprintGroupFilter("Platform")).toBe("any");
    expect(parseSprintGroupFilter(undefined)).toBe("any");
  });
});

describe("filterBySprintGroup", () => {
  const tickets = [
    { id: "both", sprint_group_ids: [GROUP, OTHER] },
    { id: "one", sprint_group_ids: [GROUP] },
    { id: "other", sprint_group_ids: [OTHER] },
    { id: "none", sprint_group_ids: [] },
  ];

  it("shows a ticket when it belongs to the selected group", () => {
    expect(filterBySprintGroup(tickets, GROUP).map((ticket) => ticket.id)).toEqual([
      "both",
      "one",
    ]);
    expect(filterBySprintGroup(tickets, OTHER).map((ticket) => ticket.id)).toEqual([
      "both",
      "other",
    ]);
  });

  it("shows unlabeled tickets only under No group, and everything under All", () => {
    expect(filterBySprintGroup(tickets, "none").map((ticket) => ticket.id)).toEqual(["none"]);
    expect(filterBySprintGroup(tickets, "any")).toHaveLength(4);
  });
});

describe("parseSprintGroupIds", () => {
  it("leaves groups alone when the picker did not render", () => {
    const result = parseSprintGroupIds(
      () => "",
      () => [GROUP],
    );
    expect(result).toEqual({ ok: true, ids: null });
  });

  it("reads the selected groups and drops duplicates", () => {
    const result = parseSprintGroupIds(
      (key) => (key === "sprint_groups_mode" ? "picker" : ""),
      (key) => (key === "sprint_group_ids" ? [GROUP, GROUP, OTHER] : []),
    );
    expect(result).toEqual({ ok: true, ids: [GROUP, OTHER] });
  });

  it("rejects a selection that is not a group id", () => {
    const result = parseSprintGroupIds(
      () => "picker",
      () => ["not-a-group"],
    );
    expect(result.ok).toBe(false);
  });

  it("caps how many groups one ticket can have", () => {
    const ids = Array.from({ length: MAX_SPRINT_GROUPS_PER_TICKET + 1 }, (_, index) => {
      const tail = index.toString(16).padStart(12, "0");
      return `123e4567-e89b-42d3-a456-${tail}`;
    });
    const result = parseSprintGroupIds(
      () => "picker",
      () => ids,
    );
    expect(result.ok).toBe(false);
  });
});
