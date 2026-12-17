import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isSprintGroupsUnavailableError } from "@/lib/sprint-groups/rules";
import type { SprintGroupOption } from "@/types/app";

type GroupRow = {
  id: string;
  name: string;
  archived_at: string | null;
};

export type SprintGroupListResult = {
  groups: SprintGroupOption[];
  unavailable: boolean;
};

function toOption(row: GroupRow): SprintGroupOption {
  return {
    id: row.id,
    name: row.name,
    archived: row.archived_at !== null,
  };
}

/** Open groups first (A–Z), then archived groups (A–Z). */
export function sortSprintGroups(groups: readonly SprintGroupOption[]): SprintGroupOption[] {
  return [...groups].sort((a, b) => {
    if (a.archived !== b.archived) return a.archived ? 1 : -1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

export const listWorkspaceSprintGroups = cache(async function listWorkspaceSprintGroups(
  workspaceId: string,
): Promise<SprintGroupListResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sprint_groups")
    .select("id, name, archived_at")
    .eq("workspace_id", workspaceId);
  if (error) {
    return { groups: [], unavailable: isSprintGroupsUnavailableError(error.message) || true };
  }
  return {
    groups: sortSprintGroups(((data ?? []) as GroupRow[]).map(toOption)),
    unavailable: false,
  };
});

type LinkRow = { ticket_id: string; sprint_group_id: string };

/**
 * Loads sprint group ids for tickets without embedding the junction in the tickets select.
 * Missing table / schema cache → empty maps + unavailable: true.
 */
export async function loadSprintGroupIdsByTicket(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- shared across typed and loosely typed clients
  supabase: SupabaseClient<any>,
  ticketIds: readonly string[],
): Promise<{ byTicketId: Map<string, string[]>; unavailable: boolean }> {
  const byTicketId = new Map<string, string[]>();
  if (!ticketIds.length) return { byTicketId, unavailable: false };

  const { data, error } = await supabase
    .from("ticket_sprint_groups")
    .select("ticket_id, sprint_group_id")
    .in("ticket_id", [...ticketIds]);

  if (error) return { byTicketId, unavailable: true };

  for (const row of (data ?? []) as LinkRow[]) {
    const list = byTicketId.get(row.ticket_id) ?? [];
    list.push(row.sprint_group_id);
    byTicketId.set(row.ticket_id, list);
  }
  return { byTicketId, unavailable: false };
}
