import { createClient } from "@/lib/supabase/server";
import { listSprintRecords } from "@/lib/board/data";
import type { TicketFilters } from "@/lib/tickets/filters";
import type {
  BacklogTicket,
  CommentRow,
  EpicOption,
  SprintOption,
  SprintRecord,
  TagOption,
} from "@/types/app";

export const TICKET_LIST_LIMIT = 300;

const TICKET_COLUMNS =
  "id, number, title, description, ticket_type, priority, size, points, stage_id, sprint_id, epic_id, reporter_id, position, archived_at, created_at, updated_at, ticket_tags(tag_id), ticket_assignees(user_id)";

type TicketQueryRow = Omit<BacklogTicket, "tag_ids" | "assignee_ids"> & {
  ticket_tags: { tag_id: string }[] | null;
  ticket_assignees: { user_id: string }[] | null;
};

function toBacklogTicket(row: TicketQueryRow): BacklogTicket {
  const { ticket_tags, ticket_assignees, ...rest } = row;
  return {
    ...rest,
    tag_ids: (ticket_tags ?? []).map((t) => t.tag_id),
    assignee_ids: (ticket_assignees ?? []).map((a) => a.user_id),
  };
}

/** Every non-archived sprint, newest first (callers decide which are assignable). */
export async function listSprints(
  workspaceId: string,
): Promise<SprintOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sprints")
    .select("id, name, status")
    .eq("workspace_id", workspaceId)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  return (data ?? []) as SprintOption[];
}

/**
 * Upcoming (planned) sprints for the Backlog split view: newest created at the top.
 * Empty sprints are included so they stay visible as drop targets.
 */
export async function listPlannedSprints(
  workspaceId: string,
): Promise<SprintRecord[]> {
  const all = await listSprintRecords(workspaceId);
  return all
    .filter((s) => s.status === "planned")
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
}

/**
 * Open tickets that belong on the Backlog split view: general backlog (no sprint)
 * plus tickets already in a planned sprint. Active/completed sprint tickets live on Board.
 */
export async function listPlanningTickets(
  workspaceId: string,
  filters: TicketFilters,
  plannedSprintIds: readonly string[],
): Promise<{ tickets: BacklogTicket[]; truncated: boolean }> {
  // Scope "any" / "in_sprint" to backlog + planned only so active board tickets do not
  // crowd out the 300-row limit.
  if (filters.sprint === "any" || filters.sprint === "in_sprint") {
    const scoped: TicketFilters = { ...filters, archived: false, sprint: "any" };
    const { tickets, truncated } = await listTickets(workspaceId, scoped);
    const planned = new Set(plannedSprintIds);
    const visible = tickets.filter(
      (t) =>
        t.sprint_id === null ||
        (t.sprint_id !== null && planned.has(t.sprint_id)),
    );
    return {
      tickets:
        filters.sprint === "in_sprint"
          ? visible.filter((t) => t.sprint_id !== null)
          : visible,
      truncated,
    };
  }
  return listTickets(workspaceId, { ...filters, archived: false });
}

/** Every epic, open ones first (A to Z), then archived ones. Pickers hide the archived ones. */
export async function listEpicOptions(workspaceId: string): Promise<EpicOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("epics")
    .select("id, title, color, archived_at")
    .eq("workspace_id", workspaceId)
    .order("title");
  const rows = (data ?? []) as {
    id: string;
    title: string;
    color: string | null;
    archived_at: string | null;
  }[];
  const options = rows.map((row) => ({
    id: row.id,
    title: row.title,
    color: row.color,
    archived: row.archived_at !== null,
  }));
  return [...options.filter((e) => !e.archived), ...options.filter((e) => e.archived)];
}

export async function listWorkspaceTags(workspaceId: string): Promise<TagOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tags")
    .select("id, name")
    .eq("workspace_id", workspaceId)
    .is("archived_at", null)
    .order("name");
  return (data ?? []) as TagOption[];
}

export async function listTickets(
  workspaceId: string,
  filters: TicketFilters,
): Promise<{ tickets: BacklogTicket[]; truncated: boolean }> {
  const supabase = await createClient();

  let tagTicketIds: string[] | null = null;
  if (filters.tag) {
    const { data } = await supabase
      .from("ticket_tags")
      .select("ticket_id")
      .eq("tag_id", filters.tag);
    tagTicketIds = (data ?? []).map((row) => row.ticket_id as string);
    if (tagTicketIds.length === 0) return { tickets: [], truncated: false };
  }

  let query = supabase
    .from("tickets")
    .select(TICKET_COLUMNS)
    .eq("workspace_id", workspaceId);

  query = filters.archived
    ? query.not("archived_at", "is", null)
    : query.is("archived_at", null);

  if (filters.type) query = query.eq("ticket_type", filters.type);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.size === "none") query = query.is("size", null);
  else if (filters.size) query = query.eq("size", filters.size);

  if (filters.assignee === "unassigned") {
    const { data: withAssignees } = await supabase
      .from("tickets")
      .select("id, ticket_assignees!inner(user_id)")
      .eq("workspace_id", workspaceId);
    const assignedIds = (withAssignees ?? []).map((row) => row.id as string);
    if (assignedIds.length) query = query.not("id", "in", `(${assignedIds.join(",")})`);
  } else if (filters.assignee !== "any") {
    const { data: assigned } = await supabase
      .from("ticket_assignees")
      .select("ticket_id")
      .eq("user_id", filters.assignee);
    const ids = (assigned ?? []).map((row) => row.ticket_id as string);
    if (ids.length === 0) return { tickets: [], truncated: false };
    query = query.in("id", ids);
  }

  if (filters.epic === "none") query = query.is("epic_id", null);
  else if (filters.epic !== "any") query = query.eq("epic_id", filters.epic);

  if (filters.sprint === "backlog") query = query.is("sprint_id", null);
  else if (filters.sprint === "in_sprint") query = query.not("sprint_id", "is", null);
  else if (filters.sprint !== "any") query = query.eq("sprint_id", filters.sprint);

  if (tagTicketIds) query = query.in("id", tagTicketIds);

  if (filters.q) {
    const asNumber = /^#?(\d{1,9})$/.exec(filters.q);
    const clauses = [`title.ilike.%${filters.q}%`, `description.ilike.%${filters.q}%`];
    if (asNumber) clauses.push(`number.eq.${asNumber[1]}`);
    query = query.or(clauses.join(","));
  }

  switch (filters.sort) {
    case "manual":
      query = query
        .order("position", { ascending: true })
        .order("number", { ascending: true });
      break;
    case "oldest":
      query = query.order("number", { ascending: true });
      break;
    case "updated":
      query = query.order("updated_at", { ascending: false });
      break;
    case "priority":
      query = query
        .order("priority", { ascending: true })
        .order("number", { ascending: false });
      break;
    case "size_desc":
      query = query
        .order("size", { ascending: false, nullsFirst: false })
        .order("number", { ascending: false });
      break;
    case "size_asc":
      query = query
        .order("size", { ascending: true, nullsFirst: false })
        .order("number", { ascending: false });
      break;
    case "title":
      query = query.order("title", { ascending: true });
      break;
    default:
      query = query.order("number", { ascending: false });
  }

  const { data } = await query.limit(TICKET_LIST_LIMIT + 1);
  const rows = (data ?? []) as unknown as TicketQueryRow[];
  return {
    tickets: rows.slice(0, TICKET_LIST_LIMIT).map(toBacklogTicket),
    truncated: rows.length > TICKET_LIST_LIMIT,
  };
}

export async function getTicketByNumber(
  workspaceId: string,
  ticketNumber: number,
): Promise<BacklogTicket | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("tickets")
    .select(TICKET_COLUMNS)
    .eq("workspace_id", workspaceId)
    .eq("number", ticketNumber)
    .maybeSingle();
  return data ? toBacklogTicket(data as unknown as TicketQueryRow) : null;
}

type CommentQueryRow = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  profiles: { email: string; display_name: string | null } | null;
};

/** Visible (not soft-deleted) comments, oldest first. */
export async function listTicketComments(ticketId: string): Promise<CommentRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("comments")
    .select("id, author_id, body, created_at, profiles!comments_author_id_fkey(email, display_name)")
    .eq("ticket_id", ticketId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  return ((data ?? []) as unknown as CommentQueryRow[]).map((row) => ({
    id: row.id,
    author_id: row.author_id,
    author_label: row.profiles?.display_name || row.profiles?.email || "Unknown",
    body: row.body,
    created_at: row.created_at,
  }));
}
