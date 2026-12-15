"use client";

import { useState } from "react";
import { OtherSprintsDisclosure } from "@/components/board/other-sprints";
import { sprintBoardMainClass } from "@/components/board/board-frame";
import { SprintBoard, type SprintLane } from "@/components/board/sprint-board";
import { NewSprintButton } from "@/components/board/sprint-header-actions";
import { SprintGroupFilterBar } from "@/components/sprint-groups/sprint-group-filter";
import type { AvatarPerson } from "@/components/ui/avatar-chip";
import { applyBoardMove, type BoardMove } from "@/lib/board/columns";
import { filterBySprintGroup, type SprintGroupFilter } from "@/lib/sprint-groups/rules";
import { DEFAULT_KANBAN_STAGES } from "@/types/app";
import type { BoardEpic, BoardTicket, SprintGroupOption, SprintRecord, StageRow } from "@/types/app";

const STAGES: StageRow[] = DEFAULT_KANBAN_STAGES.map((stage, index) => ({
  id: `stage-${index + 1}`,
  name: stage.name,
  position: stage.position,
  is_done: stage.is_done,
}));

const SPRINTS: SprintRecord[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "SP213 - Code freeze",
    goal: "Lock the release branch",
    status: "active",
    starts_on: "2026-12-10",
    ends_on: "2026-12-23",
    created_at: "2026-12-01T00:00:00Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "SP212 - Code freeze",
    goal: "Finish employer appends",
    status: "active",
    starts_on: "2026-11-25",
    ends_on: "2026-12-08",
    created_at: "2026-11-15T00:00:00Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "SP214 - Next",
    goal: null,
    status: "planned",
    starts_on: "2026-12-24",
    ends_on: "2027-01-06",
    created_at: "2026-12-08T00:00:00Z",
  },
];

const EPICS: Record<string, BoardEpic> = {
  "epic-modules": {
    id: "epic-modules",
    title: "Modules",
    color: "#0f6e6b",
    archived: false,
  },
  "epic-giving": {
    id: "epic-giving",
    title: "Workplace giving",
    color: "#b45309",
    archived: false,
  },
};

const PEOPLE: Record<string, AvatarPerson> = {
  "user-1": {
    user_id: "user-1",
    email: "product@example.com",
    display_name: "Product",
    avatar_url: null,
  },
  "user-2": {
    user_id: "user-2",
    email: "eng@example.com",
    display_name: "Engineering",
    avatar_url: null,
  },
};

function card(
  id: string,
  number: number,
  title: string,
  stage: number,
  sprintId: string,
  opts: Partial<BoardTicket> = {},
): BoardTicket {
  return {
    id,
    number,
    title,
    ticket_type: "story",
    priority: "medium",
    size: "m",
    points: 2,
    stage_id: STAGES[stage].id,
    sprint_id: sprintId,
    assignee_ids: ["user-1"],
    epic_id: null,
    sprint_group_ids: [],
    ...opts,
  };
}

const DEMO_GROUPS: SprintGroupOption[] = [
  { id: "11111111-1111-4111-8111-111111111101", name: "Platform", archived: false },
  { id: "11111111-1111-4111-8111-111111111102", name: "Growth", archived: false },
];

const INITIAL_TICKETS: BoardTicket[] = [
  card("t1", 13004, "Registration count upper limit is not inclusive", 0, SPRINTS[0].id, {
    points: 3,
    epic_id: "epic-modules",
    ticket_type: "bug",
    priority: "high",
    sprint_group_ids: ["11111111-1111-4111-8111-111111111101"],
  }),
  card("t2", 12943, "Support plaintext company entries in bulk edit", 1, SPRINTS[0].id, {
    points: 5,
    epic_id: "epic-giving",
    assignee_ids: ["user-2"],
    sprint_group_ids: ["11111111-1111-4111-8111-111111111102"],
  }),
  card("t3", 13029, "Accessibility requirements for custom questions", 0, SPRINTS[1].id, {
    points: 2,
    epic_id: "epic-modules",
    sprint_group_ids: [
      "11111111-1111-4111-8111-111111111101",
      "11111111-1111-4111-8111-111111111102",
    ],
  }),
  card("t4", 12740, "Outreach center end-of-year template", 1, SPRINTS[1].id, {
    points: 3,
    ticket_type: "task",
  }),
  card("t5", 12892, "External appends end-to-end testing", 2, SPRINTS[1].id, {
    points: 5,
    epic_id: "epic-giving",
    priority: "high",
  }),
  card("t6", 13020, "Employer info of an in-progress external append is locked", 3, SPRINTS[1].id, {
    points: 2,
    epic_id: "epic-giving",
    ticket_type: "bug",
  }),
  card("t7", 12842, "Display comment for one-off credits in the credit logs", 2, SPRINTS[1].id, {
    points: 1,
    assignee_ids: ["user-1", "user-2"],
  }),
  card("t8", 12990, "Retain selected rows on filter application", 3, SPRINTS[1].id, {
    points: 3,
    epic_id: "epic-giving",
  }),
  card("t9", 13015, "Specify the private key name on copy for superadmin users", 0, SPRINTS[1].id, {
    points: 2,
    ticket_type: "task",
    priority: "low",
    size: "s",
  }),
];

/** Public fixture of the combined sprint board. Drag stays in memory. */
export function SprintBoardDemo() {
  const [tickets, setTickets] = useState(INITIAL_TICKETS);
  const [group, setGroup] = useState<SprintGroupFilter>("any");
  const active = SPRINTS.filter((sprint) => sprint.status === "active");
  const visible = filterBySprintGroup(tickets, group);
  const lanes: SprintLane[] = active.map((sprint) => ({
    sprint,
    tickets: visible.filter((ticket) => ticket.sprint_id === sprint.id),
    canChangeStage: true,
    canMoveSprint: true,
    unfinished: tickets
      .filter((ticket) => ticket.sprint_id === sprint.id && ticket.stage_id !== STAGES[6].id)
      .map((ticket) => ({ id: ticket.id, number: ticket.number, title: ticket.title })),
  }));

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface)]">
      <header className="flex h-14 items-center border-b border-[var(--border)] bg-white px-4">
        <p className="text-sm font-semibold text-[var(--ink)]">Sprint Management</p>
        <p className="ml-3 text-xs text-[var(--muted)]">Fixture preview — sample sprints only</p>
      </header>
      <div className="flex flex-1 flex-col gap-4 px-3 py-6 sm:px-4 lg:px-5">
        <div className="flex items-end border-b border-[var(--border)]">
          <span className="-mb-px border-b-2 border-[var(--accent)] px-3 py-2 text-sm font-medium text-[var(--ink)]">
            Board
          </span>
        </div>
        <main className={sprintBoardMainClass}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-semibold tracking-tight text-[var(--ink)]">Sprint board</h1>
              <p className="text-sm text-[var(--muted)]">{active.length} active sprints</p>
            </div>
            <NewSprintButton workspaceSlug="demo" />
          </div>
          <SprintGroupFilterBar groups={DEMO_GROUPS} current={group} onSelect={setGroup} />
          <SprintBoard
            workspaceSlug="demo"
            stages={STAGES}
            lanes={lanes}
            sprints={SPRINTS}
            assigneesById={PEOPLE}
            epics={EPICS}
            groups={DEMO_GROUPS}
            candidates={[]}
            candidatesCapped={false}
            canEdit
            commitMove={async (move: BoardMove) => {
              setTickets((current) => applyBoardMove(current, move));
            }}
          />
          <OtherSprintsDisclosure
            workspaceSlug="demo"
            sprints={SPRINTS.filter((sprint) => sprint.status !== "active")}
            canEdit={false}
          />
        </main>
      </div>
    </div>
  );
}
