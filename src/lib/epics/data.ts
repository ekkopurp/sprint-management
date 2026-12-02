import { toEpicTotals, type EpicProgressRow } from "@/lib/epics/rules";
import { createClient } from "@/lib/supabase/server";
import type { BacklogCandidate, EpicRecord, EpicTicket, EpicTotals } from "@/types/app";

export const EPIC_TICKET_LIMIT = 500;
export const ATTACHABLE_TICKET_LIMIT = 100;

const EPIC_COLUMNS =
  "id, title, description, owner_id, target_date, color, archived_at, created_at";

/** Open epics (default) or archived epics, newest first. */
export async function listEpicRecords(
  workspaceId: string,
  archived: boolean,
): Promise<EpicRecord[]> {
  const supabase = await createClient();
  let query = supabase
    .from("epics")
    .select(EPIC_COLUMNS)
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  const { data } = await query;
  return (data ?? []) as EpicRecord[];
}

export async function getEpicRecord(
  workspaceId: string,
  epicId: string,
): Promise<EpicRecord | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("epics")
    .select(EPIC_COLUMNS)
    .eq("workspace_id", workspaceId)
    .eq("id", epicId)
    .maybeSingle();
  return (data as EpicRecord | null) ?? null;
}

/** Number of open vs archived epics (for the tabs on the epics page). */
export async function countEpics(
  workspaceId: string,
): Promise<{ open: number; archived: number }> {
  const supabase = await createClient();
  const [open, archived] = await Promise.all([
    supabase
      .from("epics")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .is("archived_at", null),
    supabase
      .from("epics")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .not("archived_at", "is", null),
  ]);
  return { open: open.count ?? 0, archived: archived.count ?? 0 };
}

/**
 * Progress for every epic of the workspace (or just `epicId`), keyed by epic id. The database
 * does the counting (all sprints and the backlog, archived tickets left out, "done" = a stage
 * marked finished).
 */
export async function epicTotals(
  workspaceId: string,
  epicId?: string,
): Promise<Map<string, EpicTotals>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("epic_progress", {
    p_workspace_id: workspaceId,
    ...(epicId ? { p_epic_id: epicId } : {}),
  });
  const totals = new Map<string, EpicTotals>();
  for (const row of (data ?? []) as EpicProgressRow[]) {
    totals.set(row.epic_id, toEpicTotals(row));
  }
  return totals;
}

type EpicTicketQueryRow = Omit<EpicTicket, "assignee_ids"> & {
  ticket_assignees: { user_id: string }[] | null;
};

function toEpicTicket(row: EpicTicketQueryRow): EpicTicket {
  const { ticket_assignees, ...rest } = row;
  return {
    ...rest,
    assignee_ids: (ticket_assignees ?? []).map((a) => a.user_id),
  };
}

/** Open (not archived) tickets of one epic, by ticket number. */
export async function listEpicTickets(
  workspaceId: string,
  epicId: string,
): Promise<{ tickets: EpicTicket[]; truncated: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select(
      "id, number, title, ticket_type, priority, size, points, stage_id, sprint_id, ticket_assignees(user_id)",
    )
    .eq("workspace_id", workspaceId)
    .eq("epic_id", epicId)
    .is("archived_at", null)
    .order("number", { ascending: true })
    .limit(EPIC_TICKET_LIMIT + 1);
  const rows = (data ?? []) as unknown as EpicTicketQueryRow[];
  return {
    tickets: rows.slice(0, EPIC_TICKET_LIMIT).map(toEpicTicket),
    truncated: rows.length > EPIC_TICKET_LIMIT,
  };
}

/** Open tickets that have no epic yet, newest first: what can be pulled into an epic. */
export async function listTicketsWithoutEpic(workspaceId: string): Promise<BacklogCandidate[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select("id, number, title, ticket_type, priority, size")
    .eq("workspace_id", workspaceId)
    .is("epic_id", null)
    .is("archived_at", null)
    .order("number", { ascending: false })
    .limit(ATTACHABLE_TICKET_LIMIT);
  return (data ?? []) as BacklogCandidate[];
}
