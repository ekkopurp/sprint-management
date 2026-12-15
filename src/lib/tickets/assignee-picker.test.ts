import { describe, expect, it } from "vitest";
import { assigneeDisplayName } from "@/lib/format";
import { matchingAssignees } from "@/lib/tickets/assignee-picker";
import type { MemberRow } from "@/types/app";

function member(partial: Pick<MemberRow, "user_id" | "email" | "display_name">): MemberRow {
  return {
    id: partial.user_id,
    role: "edit",
    created_at: "2026-01-01T00:00:00Z",
    avatar_url: null,
    ...partial,
  };
}

const erin = member({
  user_id: "erin",
  email: "erin.lavender+cursortest@doublethedonation.com",
  display_name: "Erin Test 4",
});
const adam = member({
  user_id: "adam",
  email: "adam@doublethedonation.com",
  display_name: "Adam Weinger",
});
const mailbox = member({
  user_id: "box",
  email: "sam@doublethedonation.com",
  display_name: "sam",
});

describe("assigneeDisplayName", () => {
  it("uses the profile name and hides the email", () => {
    expect(assigneeDisplayName(erin)).toBe("Erin Test 4");
    expect(assigneeDisplayName(erin)).not.toContain("@");
  });

  it("does not treat an email local-part as a name", () => {
    expect(assigneeDisplayName(mailbox)).toBe("Unnamed member");
    expect(
      assigneeDisplayName({
        display_name: "sam@doublethedonation.com",
        email: "sam@doublethedonation.com",
      }),
    ).toBe("Unnamed member");
  });
});

describe("matchingAssignees", () => {
  const members = [erin, adam, mailbox];

  it("hides people who are already assigned", () => {
    expect(matchingAssignees(members, ["erin"], "").map((m) => m.user_id)).toEqual([
      "adam",
      "box",
    ]);
  });

  it("filters by the visible name", () => {
    expect(matchingAssignees(members, [], "weinger").map((m) => m.user_id)).toEqual(["adam"]);
  });

  it("still finds someone when the typed text is part of the email", () => {
    expect(matchingAssignees(members, [], "adam@").map((m) => m.user_id)).toEqual(["adam"]);
  });
});
