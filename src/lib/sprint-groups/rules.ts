import { isUuid } from "@/lib/tickets/options";

export const SPRINT_GROUP_NAME_MAX = 40;
export const MAX_SPRINT_GROUPS_PER_TICKET = 20;

/** "any" = every ticket, "none" = tickets with no group, otherwise a group id. */
export type SprintGroupFilter = "any" | "none" | string;

export function parseSprintGroupName(
  raw: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Give the sprint group a name." };
  if (name.length > SPRINT_GROUP_NAME_MAX) {
    return {
      ok: false,
      error: `Sprint group names can be at most ${SPRINT_GROUP_NAME_MAX} characters.`,
    };
  }
  return { ok: true, name };
}

export function parseSprintGroupFilter(
  raw: string | string[] | undefined,
): SprintGroupFilter {
  const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  if (value === "none") return "none";
  return isUuid(value) ? value : "any";
}

export function filterBySprintGroup<T extends { sprint_group_ids: readonly string[] }>(
  tickets: readonly T[],
  filter: SprintGroupFilter,
): T[] {
  if (filter === "any") return [...tickets];
  if (filter === "none") return tickets.filter((ticket) => ticket.sprint_group_ids.length === 0);
  return tickets.filter((ticket) => ticket.sprint_group_ids.includes(filter));
}

/**
 * Ticket form sends this only when the Sprint Group picker is on screen.
 * Missing mode means "leave the ticket's groups alone" (picker could not load).
 */
export function parseSprintGroupIds(
  get: (key: string) => string,
  getAll: (key: string) => string[],
): { ok: true; ids: string[] | null } | { ok: false; error: string } {
  if (get("sprint_groups_mode") !== "picker") return { ok: true, ids: null };

  const ids: string[] = [];
  const seen = new Set<string>();
  for (const raw of getAll("sprint_group_ids")) {
    const id = raw.trim();
    if (!id) continue;
    if (!isUuid(id)) return { ok: false, error: "Choose a sprint group from this workspace." };
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  if (ids.length > MAX_SPRINT_GROUPS_PER_TICKET) {
    return {
      ok: false,
      error: `A ticket can belong to at most ${MAX_SPRINT_GROUPS_PER_TICKET} sprint groups.`,
    };
  }
  return { ok: true, ids };
}

export function isSprintGroupsUnavailableError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("ticket_sprint_groups") ||
    lower.includes("sprint_groups") ||
    (lower.includes("schema cache") && lower.includes("sprint group"))
  );
}

export const SPRINT_GROUPS_UNAVAILABLE_NOTICE =
  "Sprint groups are unavailable until supabase/migrations/20261215160000_sprint_groups.sql is applied, then run: NOTIFY pgrst, 'reload schema'; Tickets still appear without the group filter.";

export const SPRINT_GROUPS_SAVE_WARNING =
  "Sprint groups could not be saved (table public.sprint_groups / ticket_sprint_groups missing or schema cache stale). The ticket was saved. Apply supabase/migrations/20261215160000_sprint_groups.sql, then run: NOTIFY pgrst, 'reload schema';";
