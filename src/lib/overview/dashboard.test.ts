import { describe, expect, it } from "vitest";
import {
  addIdToList,
  hasUserReplied,
  parseIdList,
  selectOpenComments,
  summarizeAssignedTickets,
  summarizeMyEpics,
  type OverviewComment,
  type OverviewTicket,
} from "@/lib/overview/dashboard";

const user = "user-me";
const done = new Set(["done"]);

function ticket(partial: Partial<OverviewTicket> & Pick<OverviewTicket, "id" | "number">): OverviewTicket {
  return {
    title: partial.title ?? `Ticket ${partial.number}`,
    points: partial.points ?? null,
    stage_id: partial.stage_id ?? "todo",
    epic_id: partial.epic_id ?? null,
    assignee_ids: partial.assignee_ids ?? [user],
    archived_at: partial.archived_at ?? null,
    ...partial,
  };
}

describe("summarizeAssignedTickets", () => {
  it("counts incomplete tickets assigned to the user and sums their points", () => {
    const summary = summarizeAssignedTickets(
      [
        ticket({ id: "a", number: 2, points: 8, assignee_ids: [user] }),
        ticket({ id: "b", number: 1, points: 21, assignee_ids: [user, "other"] }),
        ticket({ id: "c", number: 3, points: 34, stage_id: "done", assignee_ids: [user] }),
        ticket({ id: "d", number: 4, points: 5, assignee_ids: ["other"] }),
        ticket({ id: "e", number: 5, points: 2, archived_at: "2026-01-01", assignee_ids: [user] }),
        ticket({ id: "f", number: 6, points: null, assignee_ids: [user] }),
      ],
      user,
      done,
    );

    expect(summary.count).toBe(3);
    expect(summary.points).toBe(29);
    expect(summary.tickets.map((item) => item.number)).toEqual([1, 2, 6]);
  });
});

describe("summarizeMyEpics", () => {
  it("lists epics with the user's tickets and measures completion across the whole epic", () => {
    const epics = summarizeMyEpics(
      [
        ticket({ id: "a", number: 1, epic_id: "epic-b", stage_id: "done", assignee_ids: [user] }),
        ticket({ id: "b", number: 2, epic_id: "epic-b", stage_id: "todo", assignee_ids: ["other"] }),
        ticket({ id: "c", number: 3, epic_id: "epic-a", stage_id: "todo", assignee_ids: [user] }),
        ticket({ id: "d", number: 4, epic_id: "epic-a", stage_id: "done", assignee_ids: ["other"] }),
        ticket({ id: "e", number: 5, epic_id: "epic-a", stage_id: "done", assignee_ids: ["other"] }),
        ticket({ id: "f", number: 6, epic_id: "epic-c", stage_id: "todo", assignee_ids: ["other"] }),
        ticket({
          id: "g",
          number: 7,
          epic_id: "epic-archived-ticket",
          archived_at: "2026-01-01",
          assignee_ids: [user],
        }),
      ],
      [
        { id: "epic-a", title: "Alpha", color: "#0d9488", archived_at: null },
        { id: "epic-b", title: "Beta", color: null, archived_at: null },
        { id: "epic-c", title: "Gamma", color: null, archived_at: null },
        { id: "epic-archived-ticket", title: "Hidden", color: null, archived_at: null },
      ],
      user,
      done,
    );

    expect(epics.map((epic) => epic.title)).toEqual(["Alpha", "Beta"]);
    expect(epics[0]).toMatchObject({ completed: 2, total: 3, percent: 67 });
    expect(epics[1]).toMatchObject({ completed: 1, total: 2, percent: 50 });
  });
});

describe("open comments", () => {
  const mention: OverviewComment = {
    id: "c1",
    ticket_id: "t1",
    author_id: "other",
    body: "Please look @me",
    created_at: "2026-12-01T10:00:00.000Z",
    deleted_at: null,
  };

  it("keeps unreplied and unreacted mentions of the user", () => {
    const open = selectOpenComments(
      [
        mention,
        { ...mention, id: "c2", created_at: "2026-12-02T10:00:00.000Z" },
        { ...mention, id: "c3", author_id: user },
        { ...mention, id: "c4", deleted_at: "2026-12-03T10:00:00.000Z" },
        { ...mention, id: "c5", ticket_id: "t2" },
      ],
      {
        userId: user,
        mentionedCommentIds: new Set(["c1", "c2", "c3", "c4", "c5"]),
        laterComments: [
          {
            ticket_id: "t1",
            author_id: user,
            created_at: "2026-12-01T12:00:00.000Z",
            deleted_at: null,
          },
        ],
        reactedCommentIds: new Set(["c5"]),
        dismissedCommentIds: new Set(["c2"]),
      },
    );

    expect(open.map((comment) => comment.id)).toEqual([]);
  });

  it("treats a later comment by the user on the same ticket as a reply", () => {
    expect(
      hasUserReplied(mention, user, [
        {
          ticket_id: "t1",
          author_id: user,
          created_at: "2026-12-01T11:00:00.000Z",
          deleted_at: null,
        },
      ]),
    ).toBe(true);
    expect(
      hasUserReplied(mention, user, [
        {
          ticket_id: "t1",
          author_id: "other",
          created_at: "2026-12-01T11:00:00.000Z",
          deleted_at: null,
        },
      ]),
    ).toBe(false);
  });

  it("returns newest open mentions first", () => {
    const open = selectOpenComments(
      [
        mention,
        { ...mention, id: "newer", created_at: "2026-12-04T10:00:00.000Z", ticket_id: "t9" },
      ],
      {
        userId: user,
        mentionedCommentIds: new Set(["c1", "newer"]),
        laterComments: [],
        reactedCommentIds: new Set(),
        dismissedCommentIds: new Set(),
      },
    );
    expect(open.map((comment) => comment.id)).toEqual(["newer", "c1"]);
  });
});

describe("id cookies", () => {
  const id = "9dda83de-4cd7-4d2c-9ccc-e68f4dc0a7d1";

  it("keeps valid ids and drops the rest", () => {
    expect(parseIdList(`${id}, not-an-id, ${id}`)).toEqual([id]);
    expect(addIdToList([id], "b972e4bd-6fd1-466e-9715-2e354eeebdf0")).toEqual([
      "b972e4bd-6fd1-466e-9715-2e354eeebdf0",
      id,
    ]);
  });
});
