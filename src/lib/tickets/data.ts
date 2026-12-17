import { cache } from "react";
import { groupReactions } from "@/lib/comments/thread";
import { createClient } from "@/lib/supabase/server";
import { listSprintRecords } from "@/lib/board/data";
import { loadSprintGroupIdsByTicket } from "@/lib/sprint-groups/data";
import { loadAssigneeIdsByTicket } from "@/lib/tickets/assignees";
import { loadTagIdsByTicket, toTagOption } from "@/lib/tickets/tags";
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

/** Ticket columns only — assignees/tags are loaded separately so a missing junction cannot blank the backlog. */
const TICKET_COLUMNS =
  "id, number, title, description, ticket_type, priority, size, points, stage_id, sprint_id, epic_id, reporter_id, position, archived_at, created_at, updated_at";

const TICKET_COLUMNS_WITH_INTAKE = `${TICKET_COLUMNS}, source, reviewed_at, request_count, submitter_name, submitter_email`;

type TicketQueryRow = Omit<BacklogTicket, "tag_ids" | "assignee_ids" | "sprint_group_ids">;

function toBacklogTicketBase(row: TicketQueryRow): BacklogTicket {
  return {
    ...row,
    tag_ids: [],
    assignee_ids: [],
    sprint_group_ids: [],
  };
}

export type TicketListResult = {
  tickets: BacklogTicket[];
  truncated: boolean;
  /** True when assignee chips could not be loaded (missing table / schema cache). */
  assigneesUnavailable: boolean;
  /** True when tag chips could not be loaded (missing table / schema cache). */
  tagsUnavailable: boolean;
  /** True when sprint groups could not be loaded (missing table / schema cache). */
  groupsUnavailable: boolean;
};

async function withAssigneesAndTags(tickets: BacklogTicket[]): Promise<TicketListResult> {
  const supabase = await createClient();
  const ids = tickets.map((t) => t.id);
  const [assignees, tags, groups] = await Promise.all([
    loadAssigneeIdsByTicket(supabase, ids),
    loadTagIdsByTicket(supabase, ids),
    loadSprintGroupIdsByTicket(supabase, ids),
  ]);
  return {
    tickets: tickets.map((t) => ({
      ...t,
      assignee_ids: assignees.byTicketId.get(t.id) ?? [],
      tag_ids: tags.byTicketId.get(t.id) ?? [],
      sprint_group_ids: groups.byTicketId.get(t.id) ?? [],
    })),
    truncated: false,
    assigneesUnavailable: assignees.unavailable,
    tagsUnavailable: tags.unavailable,
    groupsUnavailable: groups.unavailable,
  };
}

/** Every non-archived sprint, newest first (callers decide which are assignable). */
export const listSprints = cache(async function listSprints(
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
});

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
): Promise<TicketListResult> {
  // Scope "any" / "in_sprint" to backlog + planned only so active board tickets do not
  // crowd out the 300-row limit.
  if (filters.sprint === "any" || filters.sprint === "in_sprint") {
    const scoped: TicketFilters = { ...filters, archived: false, sprint: "any" };
    const { tickets, truncated, assigneesUnavailable, tagsUnavailable, groupsUnavailable } =
      await listTickets(workspaceId, scoped);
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
      assigneesUnavailable,
      tagsUnavailable,
      groupsUnavailable,
    };
  }
  return listTickets(workspaceId, { ...filters, archived: false });
}

/** Every epic, open ones first (A to Z), then archived ones. Pickers hide the archived ones. */
export const listEpicOptions = cache(async function listEpicOptions(workspaceId: string): Promise<EpicOption[]> {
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
});

export type WorkspaceTagsResult = {
  tags: TagOption[];
  unavailable: boolean;
};

export const listWorkspaceTags = cache(async function listWorkspaceTags(
  workspaceId: string,
): Promise<WorkspaceTagsResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tags")
    .select("id, name, color")
    .eq("workspace_id", workspaceId)
    .is("archived_at", null)
    .order("name");
  if (error) return { tags: [], unavailable: true };
  return {
    tags: (data ?? []).map((row) =>
      toTagOption(row as { id: string; name: string; color: string | null }),
    ),
    unavailable: false,
  };
});

export async function listTickets(
  workspaceId: string,
  filters: TicketFilters,
): Promise<TicketListResult> {
  const supabase = await createClient();

  let tagTicketIds: string[] | null = null;
  let tagFilterUnavailable = false;
  if (filters.tag) {
    const { data, error } = await supabase
      .from("ticket_tags")
      .select("ticket_id")
      .eq("tag_id", filters.tag);
    if (error) {
      tagFilterUnavailable = true;
    } else {
      tagTicketIds = (data ?? []).map((row) => row.ticket_id as string);
      if (tagTicketIds.length === 0) {
        return {
          tickets: [],
          truncated: false,
          assigneesUnavailable: false,
          tagsUnavailable: false,
          groupsUnavailable: false,
        };
      }
    }
  }

  let groupTicketIds: string[] | null = null;
  let groupExcludedIds: string[] | null = null;
  let groupFilterUnavailable = false;
  if (filters.group !== "any") {
    const groupQuery = supabase.from("ticket_sprint_groups").select("ticket_id");
    const { data, error } =
      filters.group === "none" ? await groupQuery : await groupQuery.eq("sprint_group_id", filters.group);
    if (error) {
      groupFilterUnavailable = true;
    } else if (filters.group === "none") {
      groupExcludedIds = [...new Set((data ?? []).map((row) => row.ticket_id as string))];
    } else {
      groupTicketIds = (data ?? []).map((row) => row.ticket_id as string);
      if (groupTicketIds.length === 0) {
        return {
          tickets: [],
          truncated: false,
          assigneesUnavailable: false,
          tagsUnavailable: tagFilterUnavailable,
          groupsUnavailable: false,
        };
      }
    }
  }

  let assigneeFilterUnavailable = false;
  /** Ticket ids that currently have at least one assignee (for the "unassigned" filter). */
  let assignedTicketIds: string[] | null = null;
  /** Narrow to these ticket ids when filtering by a specific member. */
  let onlyTicketIds: string[] | null = null;

  if (filters.assignee === "unassigned") {
    const { data: assigned, error } = await supabase
      .from("ticket_assignees")
      .select("ticket_id");
    if (error) {
      // Table missing: show every ticket (chips unavailable; all look unassigned).
      assigneeFilterUnavailable = true;
    } else {
      assignedTicketIds = [
        ...new Set((assigned ?? []).map((row) => row.ticket_id as string)),
      ];
    }
  } else if (filters.assignee !== "any") {
    const { data: assigned, error } = await supabase
      .from("ticket_assignees")
      .select("ticket_id")
      .eq("user_id", filters.assignee);
    if (error) {
      assigneeFilterUnavailable = true;
    } else {
      onlyTicketIds = (assigned ?? []).map((row) => row.ticket_id as string);
      if (onlyTicketIds.length === 0) {
        return {
          tickets: [],
          truncated: false,
          assigneesUnavailable: false,
          tagsUnavailable: tagFilterUnavailable,
          groupsUnavailable: groupFilterUnavailable,
        };
      }
    }
  }

  let query = supabase
    .from("tickets")
    .select(TICKET_COLUMNS_WITH_INTAKE)
    .eq("workspace_id", workspaceId);

  query = filters.archived
    ? query.not("archived_at", "is", null)
    : query.is("archived_at", null);

  if (filters.type) query = query.eq("ticket_type", filters.type);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.size === "none") query = query.is("size", null);
  else if (filters.size) query = query.eq("size", filters.size);

  if (onlyTicketIds) query = query.in("id", onlyTicketIds);

  if (filters.epic === "none") query = query.is("epic_id", null);
  else if (filters.epic !== "any") query = query.eq("epic_id", filters.epic);

  if (filters.sprint === "backlog") query = query.is("sprint_id", null);
  else if (filters.sprint === "in_sprint") query = query.not("sprint_id", "is", null);
  else if (filters.sprint !== "any") query = query.eq("sprint_id", filters.sprint);

  if (tagTicketIds) query = query.in("id", tagTicketIds);
  if (groupTicketIds) query = query.in("id", groupTicketIds);
  if (groupExcludedIds?.length) {
    query = query.not("id", "in", `(${groupExcludedIds.join(",")})`);
  }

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

  const primary = await query.limit(TICKET_LIST_LIMIT + 1);
  let data: unknown = primary.data;
  const error = primary.error;
  if (error) {
    let fallback = supabase
      .from("tickets")
      .select(TICKET_COLUMNS)
      .eq("workspace_id", workspaceId);
    fallback = filters.archived
      ? fallback.not("archived_at", "is", null)
      : fallback.is("archived_at", null);
    if (filters.type) fallback = fallback.eq("ticket_type", filters.type);
    if (filters.priority) fallback = fallback.eq("priority", filters.priority);
    if (filters.size === "none") fallback = fallback.is("size", null);
    else if (filters.size) fallback = fallback.eq("size", filters.size);
    if (onlyTicketIds) fallback = fallback.in("id", onlyTicketIds);
    if (filters.epic === "none") fallback = fallback.is("epic_id", null);
    else if (filters.epic !== "any") fallback = fallback.eq("epic_id", filters.epic);
    if (filters.sprint === "backlog") fallback = fallback.is("sprint_id", null);
    else if (filters.sprint === "in_sprint") fallback = fallback.not("sprint_id", "is", null);
    else if (filters.sprint !== "any") fallback = fallback.eq("sprint_id", filters.sprint);
    if (tagTicketIds) fallback = fallback.in("id", tagTicketIds);
    if (groupTicketIds) fallback = fallback.in("id", groupTicketIds);
    if (groupExcludedIds?.length) {
      fallback = fallback.not("id", "in", `(${groupExcludedIds.join(",")})`);
    }
    if (filters.q) {
      const asNumber = /^#?(\d{1,9})$/.exec(filters.q);
      const clauses = [`title.ilike.%${filters.q}%`, `description.ilike.%${filters.q}%`];
      if (asNumber) clauses.push(`number.eq.${asNumber[1]}`);
      fallback = fallback.or(clauses.join(","));
    }
    const again = await fallback.order("number", { ascending: false }).limit(TICKET_LIST_LIMIT + 1);
    data = again.data;
  }
  let tickets = ((data ?? []) as unknown as TicketQueryRow[]).map(toBacklogTicketBase);

  // Unassigned filter: drop tickets that have any assignee row (when table exists).
  if (filters.assignee === "unassigned" && assignedTicketIds?.length) {
    const assigned = new Set(assignedTicketIds);
    tickets = tickets.filter((t) => !assigned.has(t.id));
  }

  const truncated = tickets.length > TICKET_LIST_LIMIT;
  const page = tickets.slice(0, TICKET_LIST_LIMIT);
  const attached = await withAssigneesAndTags(page);
  return {
    tickets: attached.tickets,
    truncated,
    assigneesUnavailable: attached.assigneesUnavailable || assigneeFilterUnavailable,
    tagsUnavailable: attached.tagsUnavailable || tagFilterUnavailable,
    groupsUnavailable: attached.groupsUnavailable || groupFilterUnavailable,
  };
}

export async function getTicketByNumber(
  workspaceId: string,
  ticketNumber: number,
): Promise<BacklogTicket | null> {
  const supabase = await createClient();
  const primary = await supabase
    .from("tickets")
    .select(TICKET_COLUMNS_WITH_INTAKE)
    .eq("workspace_id", workspaceId)
    .eq("number", ticketNumber)
    .maybeSingle();
  const data = primary.error
    ? (
        await supabase
          .from("tickets")
          .select(TICKET_COLUMNS)
          .eq("workspace_id", workspaceId)
          .eq("number", ticketNumber)
          .maybeSingle()
      ).data
    : primary.data;
  if (!data) return null;
  const base = toBacklogTicketBase(data as unknown as TicketQueryRow);
  const { tickets } = await withAssigneesAndTags([base]);
  return tickets[0] ?? base;
}

type CommentQueryRow = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  parent_id: string | null;
};

type ProfileLabel = { id: string; email: string; display_name: string | null };

type ReactionQueryRow = { comment_id: string; user_id: string; emoji: string };

/** Visible (not soft-deleted) comments, oldest first, including replies and reactions. */
export async function listTicketComments(
  ticketId: string,
  currentUserId = "",
): Promise<CommentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comments")
    .select("id, author_id, body, created_at, edited_at, parent_id")
    .eq("ticket_id", ticketId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error || !data) return [];
  const rows = data as unknown as CommentQueryRow[];
  if (!rows.length) return [];

  const commentIds = rows.map((row) => row.id);
  const { data: reactionData, error: reactionError } = await supabase
    .from("comment_reactions")
    .select("comment_id, user_id, emoji")
    .in("comment_id", commentIds);
  const reactionRows = reactionError ? [] : ((reactionData ?? []) as ReactionQueryRow[]);

  const profileIds = [
    ...new Set([
      ...rows.map((row) => row.author_id),
      ...reactionRows.map((reaction) => reaction.user_id),
    ]),
  ];
  const { data: profileData } = await supabase
    .from("profiles")
    .select("id, email, display_name")
    .in("id", profileIds);

  const labels = new Map(
    ((profileData ?? []) as ProfileLabel[]).map((profile) => [
      profile.id,
      profile.display_name || profile.email || "Unknown",
    ]),
  );
  const reactionsByComment = new Map<string, ReactionQueryRow[]>();
  for (const reaction of reactionRows) {
    const list = reactionsByComment.get(reaction.comment_id) ?? [];
    list.push(reaction);
    reactionsByComment.set(reaction.comment_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    author_id: row.author_id,
    author_label: labels.get(row.author_id) ?? "Unknown",
    body: row.body,
    created_at: row.created_at,
    edited_at: row.edited_at,
    parent_id: row.parent_id,
    reactions: groupReactions(reactionsByComment.get(row.id) ?? [], currentUserId, labels),
  }));
}
