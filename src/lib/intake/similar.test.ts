import { describe, expect, it } from "vitest";
import {
  buildSimilarSearchResult,
  classifyIntakeTicketPlace,
  scoreSimilarTickets,
  type LocatedCandidate,
} from "@/lib/intake/similar";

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
  {
    id: "4",
    number: 21,
    title: "Receipt layout",
    description: "Include payroll giving totals on the printed receipt.",
    ticket_type: "story",
    request_count: 0,
  },
];

function located(
  partial: LocatedCandidate,
): LocatedCandidate {
  return partial;
}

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

  it("matches description words against existing titles", () => {
    const matches = scoreSimilarTickets(
      {
        title: "",
        description:
          "The hosted page donation form should explain the gift more clearly for people checking out on a phone.",
      },
      candidates,
    );
    expect(matches[0]?.title).toContain("Hosted Page");
  });

  it("matches description words that appear only in an existing description", () => {
    const matches = scoreSimilarTickets(
      {
        title: "",
        description: "Donors asked us to show payroll giving totals before they finish.",
      },
      candidates,
    );
    expect(matches.map((match) => match.title)).toContain("Receipt layout");
    expect(matches.some((match) => match.title.includes("Unrelated"))).toBe(false);
  });

  it("matches title keywords against existing descriptions", () => {
    const matches = scoreSimilarTickets(
      { title: "payroll giving totals", description: "" },
      candidates,
    );
    expect(matches[0]?.title).toBe("Receipt layout");
  });

  it("ignores a ticket that only shares an everyday word", () => {
    const matches = scoreSimilarTickets(
      { title: "bunny animation on the home page", description: "" },
      [
        {
          id: "bunny",
          number: 9,
          title: "Add bunny animation to home page",
          description: "Jumping bunnies on the homepage, including one blue bunny.",
          ticket_type: "story",
          request_count: 0,
        },
        {
          id: "login",
          number: 1,
          title: "Allow Forgot password on login page",
          description: "When users forget their password.",
          ticket_type: "bug",
          request_count: 0,
        },
        {
          id: "settings",
          number: 10,
          title: "Settings page layout",
          description: "Move the settings page.",
          ticket_type: "task",
          request_count: 0,
        },
      ],
    );
    expect(matches.map((match) => match.id)).toEqual(["bunny"]);
  });

  it("does not treat two generic words in a long description as a match", () => {
    const matches = scoreSimilarTickets(
      {
        title: "",
        description:
          "Allow users to export filtered analytics into a downloadable CSV file from the reporting view.",
      },
      [
        {
          id: "csv",
          number: 4,
          title: "Implement CSV Export for Analytics Dashboard",
          description: "Allow users to export filtered table data from the main reporting view into a downloadable csv file.",
          ticket_type: "story",
          request_count: 0,
        },
        {
          id: "billing",
          number: 6,
          title: "Add Role-Based Permissions for Billing Settings",
          description: "Restrict access so only users with the Admin role can view or modify billing.",
          ticket_type: "story",
          request_count: 0,
        },
      ],
    );
    expect(matches.map((match) => match.id)).toEqual(["csv"]);
  });

  it("matches a plural keyword to its singular form", () => {
    const matches = scoreSimilarTickets(
      { title: "donation forms", description: "" },
      candidates,
    );
    expect(matches.some((match) => match.title.includes("Hosted Page"))).toBe(true);
  });
});

describe("intake ticket place", () => {
  it("keeps backlog tickets, sprint backlogs, and active sprints", () => {
    expect(
      classifyIntakeTicketPlace({ sprintId: null, sprintStatus: null, hasAssignee: false }),
    ).toBe("unassigned_backlog");
    expect(
      classifyIntakeTicketPlace({ sprintId: null, sprintStatus: null, hasAssignee: true }),
    ).toBe("backlog");
    expect(
      classifyIntakeTicketPlace({ sprintId: "sprint-1", sprintStatus: "planned", hasAssignee: true }),
    ).toBe("sprint_backlog");
    expect(
      classifyIntakeTicketPlace({ sprintId: "sprint-2", sprintStatus: "active", hasAssignee: true }),
    ).toBe("active_sprint");
    expect(
      classifyIntakeTicketPlace({ sprintId: "sprint-3", sprintStatus: "completed", hasAssignee: false }),
    ).toBeNull();
    expect(
      classifyIntakeTicketPlace({ sprintId: "missing", sprintStatus: null, hasAssignee: false }),
    ).toBeNull();
  });
});

describe("epic backlog tickets", () => {
  const pool: LocatedCandidate[] = [
    located({
      id: "backlog",
      number: 3,
      title: "Old epic idea",
      description: "Quiet backlog work.",
      ticket_type: "story",
      request_count: 0,
      place: "unassigned_backlog",
      sprint_name: null,
      epic_id: "epic-1",
    }),
    located({
      id: "planned",
      number: 9,
      title: "Planned epic story",
      description: "Waiting in a sprint backlog.",
      ticket_type: "story",
      request_count: 1,
      place: "sprint_backlog",
      sprint_name: "March",
      epic_id: "epic-1",
    }),
    located({
      id: "assigned",
      number: 8,
      title: "Bulletin board for blue hair",
      description: "Assigned, but still in the backlog.",
      ticket_type: "task",
      request_count: 0,
      place: "backlog",
      sprint_name: null,
      epic_id: "epic-1",
    }),
    located({
      id: "active",
      number: 11,
      title: "Hosted page work underway",
      description: "Already started on the hosted page.",
      ticket_type: "story",
      request_count: 2,
      place: "active_sprint",
      sprint_name: "Now",
      epic_id: "epic-1",
    }),
    located({
      id: "other",
      number: 4,
      title: "Other epic",
      description: "Different epic.",
      ticket_type: "task",
      request_count: 0,
      place: "unassigned_backlog",
      sprint_name: null,
      epic_id: "epic-2",
    }),
  ];

  it("lists backlog tickets for the chosen epic even before a title is typed", () => {
    const result = buildSimilarSearchResult({ title: "", description: "" }, pool, "epic-1");
    expect(result.matches).toEqual([]);
    expect(result.epicTickets.map((ticket) => ticket.id)).toEqual(["planned", "assigned", "backlog"]);
  });

  it("keeps an in-progress epic ticket in similar results and out of the epic backlog list", () => {
    const result = buildSimilarSearchResult(
      { title: "hosted page", description: "" },
      pool,
      "epic-1",
    );
    expect(result.epicTickets.map((ticket) => ticket.id)).not.toContain("active");
    expect(result.matches.map((ticket) => ticket.id)).toContain("active");
    expect(result.matches[0]?.place).toBe("active_sprint");
  });

  it("shows a keyword match from the epic backlog on the epic list", () => {
    const result = buildSimilarSearchResult(
      { title: "planned epic story", description: "" },
      pool,
      "epic-1",
    );
    expect(result.epicTickets[0]?.id).toBe("planned");
    expect(result.matches.map((ticket) => ticket.id)).not.toContain("planned");
  });
});
