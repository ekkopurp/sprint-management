import type { SupabaseClient } from "@supabase/supabase-js";

/** Shown when the junction table is missing or PostgREST schema cache is stale. */
export const ASSIGNEES_UNAVAILABLE_NOTICE =
  "Assignee chips are unavailable until you apply supabase/migrations/20261206120000_ticket_assignees.sql in the Supabase SQL Editor, then run: NOTIFY pgrst, 'reload schema'; Tickets still appear in the backlog with or without assignees.";

export const ASSIGNEES_SAVE_WARNING =
  "Assignees could not be saved (table public.ticket_assignees missing or schema cache stale). The ticket was saved and still appears in the backlog. Apply supabase/migrations/20261206120000_ticket_assignees.sql, then run: NOTIFY pgrst, 'reload schema';";

export function isTicketAssigneesUnavailableError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("ticket_assignees") &&
    (lower.includes("schema cache") ||
      lower.includes("does not exist") ||
      lower.includes("could not find the table") ||
      lower.includes("relation") ||
      lower.includes("not find"))
  );
}

type AssigneeRow = { ticket_id: string; user_id: string };

/**
 * Loads assignees for the given tickets without embedding the junction in the
 * tickets select. If the table is missing or the query fails, returns empty
 * assignee lists and `unavailable: true` so the backlog can still render.
 */
export async function loadAssigneeIdsByTicket(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- shared across typed and loosely typed clients
  supabase: SupabaseClient<any>,
  ticketIds: readonly string[],
): Promise<{ byTicketId: Map<string, string[]>; unavailable: boolean }> {
  const byTicketId = new Map<string, string[]>();
  if (!ticketIds.length) return { byTicketId, unavailable: false };

  const { data, error } = await supabase
    .from("ticket_assignees")
    .select("ticket_id, user_id")
    .in("ticket_id", [...ticketIds]);

  if (error) {
    return { byTicketId, unavailable: true };
  }

  for (const row of (data ?? []) as AssigneeRow[]) {
    const list = byTicketId.get(row.ticket_id) ?? [];
    list.push(row.user_id);
    byTicketId.set(row.ticket_id, list);
  }
  return { byTicketId, unavailable: false };
}
