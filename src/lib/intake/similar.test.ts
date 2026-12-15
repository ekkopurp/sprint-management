import { describe, expect, it } from "vitest";
import { scoreSimilarTickets } from "@/lib/intake/similar";

const candidates = [
  {
    id: "1",
    number: 12,
    title: "Hosted Page checkout copy",
    description: "Update the hosted page donation form.",
    ticket_type: "story",
    request_count: 2,
  },
  {
    id: "2",
    number: 18,
    title: "Payroll Giving receipt",
    description: "Send a receipt after payroll giving.",
    ticket_type: "task",
    request_count: 1,
  },
  {
    id: "3",
    number: 4,
    title: "Unrelated board filter",
    description: "Sort the sprint board.",
    ticket_type: "task",
    request_count: 0,
  },
];

describe("similar ticket scoring", () => {
  it("matches Hosted Page requests", () => {
    const matches = scoreSimilarTickets(
      { title: "Hosted Page donation form", description: "The hosted page needs clearer copy." },
      candidates,
    );
    expect(matches[0]?.title).toContain("Hosted Page");
    expect(matches.some((match) => match.title.includes("Unrelated"))).toBe(false);
  });

  it("matches Payroll Giving requests", () => {
    const matches = scoreSimilarTickets(
      { title: "Payroll Giving receipt email", description: "Donors need the payroll giving receipt." },
      candidates,
    );
    expect(matches[0]?.title).toContain("Payroll Giving");
  });
});
