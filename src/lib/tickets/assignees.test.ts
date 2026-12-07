import { describe, expect, it } from "vitest";
import { isTicketAssigneesUnavailableError } from "@/lib/tickets/assignees";

describe("isTicketAssigneesUnavailableError", () => {
  it("matches PostgREST schema-cache misses for ticket_assignees", () => {
    expect(
      isTicketAssigneesUnavailableError(
        "Could not find the table 'public.ticket_assignees' in the schema cache",
      ),
    ).toBe(true);
  });

  it("matches missing-relation style errors", () => {
    expect(
      isTicketAssigneesUnavailableError(
        'relation "public.ticket_assignees" does not exist',
      ),
    ).toBe(true);
  });

  it("ignores unrelated errors", () => {
    expect(isTicketAssigneesUnavailableError("permission denied for table tickets")).toBe(
      false,
    );
  });
});
