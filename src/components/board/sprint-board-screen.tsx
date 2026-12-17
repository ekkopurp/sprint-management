import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sprintBoardMainClass } from "@/components/board/board-frame";
import { BoardEpicFilterForm } from "@/components/board/epic-filter";
import { OtherSprintsDisclosure } from "@/components/board/other-sprints";
import { SprintBoard, type SprintLane } from "@/components/board/sprint-board";
import { SprintGroupFilterBar } from "@/components/sprint-groups/sprint-group-filter";
import { NewSprintButton } from "@/components/board/sprint-header-actions";
import { unfinishedTickets } from "@/lib/board/columns";
import {
  BACKLOG_CANDIDATE_LIMIT,
  BOARD_TICKET_LIMIT,
  listBacklogCandidates,
  listBoardTicketsForSprints,
  listSprintRecords,
} from "@/lib/board/data";
import {
  boardFilterQuery,
  filterByAssignee,
  parseBoardAssigneeFilter,
} from "@/lib/board/assignee-filter";
import { filterByEpic, parseBoardEpicFilter } from "@/lib/board/epic-filter";
import { listWorkspaceSprintGroups } from "@/lib/sprint-groups/data";
import { filterBySprintGroup, parseSprintGroupFilter } from "@/lib/sprint-groups/rules";
import { memberLabel } from "@/lib/format";
import { canEditTickets } from "@/lib/rbac";
import { listEpicOptions } from "@/lib/tickets/data";
import { isUuid } from "@/lib/tickets/options";
import {
  getWorkspaceAccess,
  listWorkspaceMembers,
  listWorkspaceStages,
} from "@/lib/workspaces/data";
import type { BoardEpic, SprintRecord } from "@/types/app";

export async function SprintBoardScreen({
  workspaceSlug,
  sprintId,
  epicRaw,
  assigneeRaw,
  groupRaw,
}: {
  workspaceSlug: string;
  /** Set on /board/[sprintId]. Active sprints join the combined board. */
  sprintId?: string;
  epicRaw: string | string[] | undefined;
  assigneeRaw?: string | string[] | undefined;
  groupRaw?: string | string[] | undefined;
}) {
  const epicFilter = parseBoardEpicFilter(epicRaw);
  const assigneeFilter = parseBoardAssigneeFilter(assigneeRaw);
  const groupFilter = parseSprintGroupFilter(groupRaw);
  if (sprintId && !isUuid(sprintId)) notFound();

  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  const [stages, sprints, members, epicOptions, groupResult] = await Promise.all([
    listWorkspaceStages(workspace.id),
    listSprintRecords(workspace.id),
    listWorkspaceMembers(workspace.id),
    listEpicOptions(workspace.id),
    listWorkspaceSprintGroups(workspace.id),
  ]);
  const sprintGroups = groupResult.groups;

  const focus = sprintId ? (sprints.find((sprint) => sprint.id === sprintId) ?? null) : null;
  if (sprintId && !focus) notFound();
  if (focus?.status === "active") {
    const query = boardFilterQuery({
      epic: epicFilter,
      assignee: assigneeFilter,
      group: groupFilter,
    });
    redirect(`/w/${workspace.slug}/board${query}#sprint-${focus.id}`);
  }

  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const laneSprints = focus ? [focus] : sprints.filter((sprint) => sprint.status === "active");
  const needsBacklog = canEdit && laneSprints.some((sprint) => sprint.status !== "completed");

  const [ticketGroups, candidates] = await Promise.all([
    listBoardTicketsForSprints(
      workspace.id,
      laneSprints.map((sprint) => sprint.id),
    ),
    needsBacklog ? listBacklogCandidates(workspace.id) : Promise.resolve([]),
  ]);

  const lanes: SprintLane[] = laneSprints.map((sprint, index) => {
    const group = ticketGroups[index];
    return {
      sprint,
      tickets: filterBySprintGroup(
        filterByAssignee(filterByEpic(group.tickets, epicFilter), assigneeFilter),
        groupFilter,
      ),
      canChangeStage: canEdit && sprint.status === "active",
      canMoveSprint: canEdit && sprint.status !== "completed",
      unfinished: unfinishedTickets(stages, group.tickets).map((ticket) => ({
        id: ticket.id,
        number: ticket.number,
        title: ticket.title,
      })),
    };
  });

  const allTickets = ticketGroups.flatMap((group) => group.tickets);
  const epicsInView = new Set(allTickets.map((ticket) => ticket.epic_id).filter(Boolean));
  const filterEpics = epicOptions.filter(
    (epic) => !epic.archived || epicsInView.has(epic.id) || epic.id === epicFilter,
  );
  const epicsById: Record<string, BoardEpic> = Object.fromEntries(
    epicOptions.map((epic) => [
      epic.id,
      {
        id: epic.id,
        title: epic.title,
        color: epic.color ?? null,
        archived: Boolean(epic.archived),
      },
    ]),
  );
  const assigneesById = Object.fromEntries(
    members.map((member) => [
      member.user_id,
      {
        user_id: member.user_id,
        email: member.email,
        display_name: member.display_name,
        avatar_url: member.avatar_url,
      },
    ]),
  );

  const truncated = ticketGroups.some((group) => group.truncated);
  const shownCount = lanes.reduce((sum, lane) => sum + lane.tickets.length, 0);
  const basePath = focus ? `/w/${workspace.slug}/board/${focus.id}` : `/w/${workspace.slug}/board`;
  const others: SprintRecord[] = focus
    ? []
    : sprints.filter((sprint) => sprint.status === "planned" || sprint.status === "completed");
  const assigneeMember = assigneeFilter
    ? members.find((member) => member.user_id === assigneeFilter)
    : undefined;
  const assigneeLabel = assigneeMember ? memberLabel(assigneeMember) : "that person";

  const note = boardNote({
    canEdit,
    archived: Boolean(workspace.archived_at),
    focus,
    truncated,
    epicFilter,
    assigneeFilter,
    groupFilter,
    groupLabel:
      groupFilter === "none"
        ? "no sprint group"
        : (sprintGroups.find((group) => group.id === groupFilter)?.name ?? "that sprint group"),
    assigneeLabel,
    shownCount,
    totalCount: allTickets.length,
    epicsById,
  });

  return (
    <main className={sprintBoardMainClass}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold tracking-tight text-[var(--ink)]">Sprint board</h1>
          {focus ? (
            <Link
              href={`/w/${workspace.slug}/board${boardFilterQuery({ epic: epicFilter, assignee: assigneeFilter, group: groupFilter })}`}
              className="text-sm text-[var(--muted)] underline hover:text-[var(--ink)]"
            >
              All active sprints
            </Link>
          ) : (
            <p className="text-sm text-[var(--muted)]">
              {laneSprints.length} active {laneSprints.length === 1 ? "sprint" : "sprints"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BoardEpicFilterForm
            compact
            basePath={basePath}
            epics={filterEpics}
            current={epicFilter}
            assigneeId={assigneeFilter}
            group={groupFilter}
          />
          {assigneeFilter ? (
            <Link
              href={`${basePath}${boardFilterQuery({ epic: epicFilter, assignee: null, group: groupFilter })}`}
              className="text-sm underline"
            >
              Clear assignee
            </Link>
          ) : null}
          {canEdit ? <NewSprintButton workspaceSlug={workspace.slug} /> : null}
        </div>
      </div>

      <SprintGroupFilterBar
        groups={sprintGroups}
        current={groupFilter}
        hrefFor={(group) =>
          `${basePath}${boardFilterQuery({ epic: epicFilter, assignee: assigneeFilter, group })}`
        }
      />

      {note ? <p className="shrink-0 text-sm text-[var(--muted)]">{note}</p> : null}

      <SprintBoard
        workspaceSlug={workspace.slug}
        stages={stages}
        lanes={lanes}
        sprints={sprints}
        assigneesById={assigneesById}
        epics={epicsById}
        groups={sprintGroups}
        candidates={filterBySprintGroup(candidates, groupFilter)}
        candidatesCapped={candidates.length === BACKLOG_CANDIDATE_LIMIT}
        canEdit={canEdit}
      />

      <OtherSprintsDisclosure
        workspaceSlug={workspace.slug}
        sprints={others}
        canEdit={canEdit}
        defaultOpen={laneSprints.length === 0}
      />
    </main>
  );
}

function boardNote({
  canEdit,
  archived,
  focus,
  truncated,
  epicFilter,
  assigneeFilter,
  groupFilter,
  groupLabel,
  assigneeLabel,
  shownCount,
  totalCount,
  epicsById,
}: {
  canEdit: boolean;
  archived: boolean;
  focus: SprintRecord | null;
  truncated: boolean;
  epicFilter: string;
  assigneeFilter: string | null;
  groupFilter: string;
  groupLabel: string;
  assigneeLabel: string;
  shownCount: number;
  totalCount: number;
  epicsById: Record<string, BoardEpic>;
}): string | null {
  if (focus?.status === "completed") {
    return "This sprint is completed, so its board is read-only. Open a ticket to read or comment.";
  }
  if (!canEdit) {
    return archived
      ? "This workspace is archived, so the board is read-only."
      : "You have view access: you can read the board and comment on tickets, but not move cards.";
  }
  if (focus?.status === "planned") {
    return "This sprint has not started. Add tickets, then press Start to move them across the board.";
  }
  if (truncated) return `Showing the first ${BOARD_TICKET_LIMIT} tickets in a sprint.`;
  const parts: string[] = [];
  if (groupFilter !== "any") parts.push(groupLabel);
  if (epicFilter !== "any") {
    parts.push(epicFilter === "none" ? "no epic" : `“${epicsById[epicFilter]?.title ?? "that epic"}”`);
  }
  if (assigneeFilter) parts.push(`assigned to ${assigneeLabel}`);
  if (parts.length) {
    return `Showing ${shownCount} of ${totalCount} tickets: ${parts.join(" · ")}.`;
  }
  return null;
}
