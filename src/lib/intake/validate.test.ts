import { describe, expect, it } from "vitest";
import {
  computeRequestCount,
  isValidEmail,
  missingAttachmentWarning,
  parseIntakeTicket,
} from "@/lib/intake/validate";

const workspaceId = "123e4567-e89b-42d3-a456-426614174000";

describe("intake validation", () => {
  it("accepts a complete request", () => {
    const result = parseIntakeTicket({
      submitterName: "Erin",
      submitterEmail: "Erin@Example.com",
      workspaceId,
      title: "Hosted Page copy",
      ticketType: "story",
      epicId: "",
      description: "<p>Customers cannot finish the hosted page checkout.</p>",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.submitterEmail).toBe("erin@example.com");
  });

  it("rejects a bad email and an empty description", () => {
    const result = parseIntakeTicket({
      submitterName: "Erin",
      submitterEmail: "not-an-email",
      workspaceId,
      title: "Hosted Page copy",
      ticketType: "story",
      epicId: "",
      description: "<p></p>",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.submitterEmail).toBeTruthy();
      expect(result.errors.description).toBeTruthy();
    }
  });

  it("validates email format", () => {
    expect(isValidEmail("person@example.com")).toBe(true);
    expect(isValidEmail("person@example")).toBe(false);
  });

  it("warns when visual details have no attachment", () => {
    expect(missingAttachmentWarning("The button on the payroll page is wrong.", 0)).toMatch(
      /screenshot/i,
    );
    expect(missingAttachmentWarning("The button on the payroll page is wrong.", 1)).toBeNull();
  });

  it("counts the original request, unique upvotes, and addendums", () => {
    expect(computeRequestCount(2, 3)).toBe(6);
    expect(computeRequestCount(0, 0)).toBe(1);
  });
});
