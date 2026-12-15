import { describe, expect, it } from "vitest";
import {
  boardFilterQuery,
  filterByAssignee,
  parseBoardAssigneeFilter,
} from "@/lib/board/assignee-filter";

const user = "9ca374f7-b82b-49f7-86ef-a25870ff7a46";

describe("board assignee filter", () => {
  it("accepts a user id and ignores anything else", () => {
    expect(parseBoardAssigneeFilter(user)).toBe(user);
    expect(parseBoardAssigneeFilter([user])).toBe(user);
    expect(parseBoardAssigneeFilter("me")).toBeNull();
    expect(parseBoardAssigneeFilter(undefined)).toBeNull();
  });

  it("keeps tickets assigned to that person", () => {
    const tickets = [
      { id: "a", assignee_ids: [user] },
      { id: "b", assignee_ids: ["other"] },
      { id: "c", assignee_ids: [user, "other"] },
    ];
    expect(filterByAssignee(tickets, user).map((ticket) => ticket.id)).toEqual(["a", "c"]);
    expect(filterByAssignee(tickets, null)).toHaveLength(3);
  });

  it("builds a query that preserves both filters", () => {
    expect(boardFilterQuery({ epic: "any", assignee: user })).toBe(`?assignee=${user}`);
    expect(boardFilterQuery({ epic: "none", assignee: user })).toBe(
      `?epic=none&assignee=${user}`,
    );
    expect(boardFilterQuery({ epic: "any", assignee: null })).toBe("");
    expect(boardFilterQuery({ epic: "none", assignee: null, group: "none" })).toBe(
      "?epic=none&group=none",
    );
  });
});
