import { createClient } from "@/lib/supabase/server";
import { loadSprintGroupIdsByTicket } from "@/lib/sprint-groups/data";
import { loadAssigneeIdsByTicket } from "@/lib/tickets/assignees";
import type {
  BacklogCandidate,
  BoardTicket,
  SprintRecord,
  SprintTotals,
  StageRow,
} from "@/types/app";

export const BOARD_TICKET_LIMIT = 500;
export const BACKLOG_CANDIDATE_LIMIT = 100;

const SPRINT_COLUMNS = "id, name, goal, status, starts_on, ends_on, created_at";
/** No assignee embed — loaded separately so a missing junction cannot blank the board. */
const BOARD_COLUMNS =
  "id, number, title, ticket_type, priority, size, points, stage_id, sprint_id, epic_id";
const BOARD_COLUMNS_WITH_INTAKE = `${BOARD_COLUMNS}, source, reviewed_at`;

/** Every non-archived sprint: active first, then planned, then completed (newest first). */
export async function listSprintRecords(workspaceId: string): Promise<SprintRecord[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sprints")
    .select(SPRINT_COLUMNS)
    .eq("workspace_id", workspaceId)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  const rank = { active: 0, planned: 1, completed: 2 } as const;
  return ((data ?? []) as SprintRecord[]).sort((a, b) => rank[a.status] - rank[b.status]);
}

export async function getSprintRecord(
  workspaceId: string,
  sprintId: string,
): Promise<SprintRecord | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sprints")
    .select(SPRINT_COLUMNS)
    .eq("workspace_id", workspaceId)
    .eq("id", sprintId)
    .is("archived_at", null)
    .maybeSingle();
  return (data as SprintRecord | null) ?? null;
}

/** Open (not archived) tickets of one sprint in board order: position, then ticket number. */
export async function listBoardTickets(
  workspaceId: string,
  sprintId: string,
): Promise<{ tickets: BoardTicket[]; truncated: boolean; assigneesUnavailable: boolean }> {
  const supabase = await createClient();
  const primary = await supabase
    .from("tickets")
    .select(BOARD_COLUMNS_WITH_INTAKE)
    .eq("workspace_id", workspaceId)
    .eq("sprint_id", sprintId)
    .is("archived_at", null)
    .order("position", { ascending: true })
    .order("number", { ascending: true })
    .limit(BOARD_TICKET_LIMIT + 1);
  const data = primary.error
    ? (
        await supabase
          .from("tickets")
          .select(BOARD_COLUMNS)
          .eq("workspace_id", workspaceId)
          .eq("sprint_id", sprintId)
          .is("archived_at", null)
          .order("position", { ascending: true })
          .order("number", { ascending: true })
          .limit(BOARD_TICKET_LIMIT + 1)
      ).data
    : primary.data;
  const rows = ((data ?? []) as Omit<BoardTicket, "assignee_ids" | "sprint_group_ids">[]).slice(
    0,
    BOARD_TICKET_LIMIT,
  );
  const ids = rows.map((r) => r.id);
  const [{ byTicketId, unavailable }, groups] = await Promise.all([
    loadAssigneeIdsByTicket(supabase, ids),
    loadSprintGroupIdsByTicket(supabase, ids),
  ]);
  return {
    tickets: rows.map((row) => ({
      ...row,
      assignee_ids: byTicketId.get(row.id) ?? [],
      sprint_group_ids: groups.byTicketId.get(row.id) ?? [],
    })),
    truncated: (data ?? []).length > BOARD_TICKET_LIMIT,
    assigneesUnavailable: unavailable,
  };
}

/** Open tickets that are not in any sprint, newest first: what can be pulled onto a board. */
export async function listBacklogCandidates(
  workspaceId: string,
): Promise<BacklogCandidate[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select("id, number, title, ticket_type, priority, size")
    .eq("workspace_id", workspaceId)
    .is("sprint_id", null)
    .is("archived_at", null)
    .order("number", { ascending: false })
    .limit(BACKLOG_CANDIDATE_LIMIT);
  const rows = (data ?? []) as Omit<BacklogCandidate, "sprint_group_ids">[];
  const groups = await loadSprintGroupIdsByTicket(
    supabase,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    ...row,
    sprint_group_ids: groups.byTicketId.get(row.id) ?? [],
  }));
}

/** Ticket and point totals for every sprint, keyed by sprint id (one query). */
export async function sprintTotals(
  workspaceId: string,
  stages: readonly StageRow[],
): Promise<Map<string, SprintTotals>> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select("sprint_id, points, stage_id")
    .eq("workspace_id", workspaceId)
    .not("sprint_id", "is", null)
    .is("archived_at", null)
    .limit(1000);

  const doneStages = new Set(stages.filter((s) => s.is_done).map((s) => s.id));
  const totals = new Map<string, SprintTotals>();
  for (const row of (data ?? []) as {
    sprint_id: string;
    points: number | null;
    stage_id: string;
  }[]) {
    const entry = totals.get(row.sprint_id) ?? {
      tickets: 0,
      points: 0,
      doneTickets: 0,
      donePoints: 0,
    };
    entry.tickets += 1;
    entry.points += row.points ?? 0;
    if (doneStages.has(row.stage_id)) {
      entry.doneTickets += 1;
      entry.donePoints += row.points ?? 0;
    }
    totals.set(row.sprint_id, entry);
  }
  return totals;
}

/** Number of tickets (archived included) in each stage: a stage with tickets cannot be deleted. */
export async function ticketCountsByStage(
  stages: readonly StageRow[],
): Promise<Map<string, number>> {
  const supabase = await createClient();
  const counts = await Promise.all(
    stages.map(async (stage) => {
      const { count } = await supabase
        .from("tickets")
        .select("id", { count: "exact", head: true })
        .eq("stage_id", stage.id);
      return [stage.id, count ?? 0] as const;
    }),
  );
  return new Map(counts);
}
