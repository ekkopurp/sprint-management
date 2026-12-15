import { isUuid } from "@/lib/tickets/options";

/** Board assignee filter from `?assignee=`. Null means every card. */
export function parseBoardAssigneeFilter(
  raw: string | string[] | undefined,
): string | null {
  const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  return isUuid(value) ? value : null;
}

export function filterByAssignee<T extends { assignee_ids: string[] }>(
  tickets: readonly T[],
  assigneeId: string | null,
): T[] {
  if (!assigneeId) return [...tickets];
  return tickets.filter((ticket) => ticket.assignee_ids.includes(assigneeId));
}

/** Query string that keeps the board's epic, assignee, and sprint-group filters together. */
export function boardFilterQuery(input: {
  epic?: string | null;
  assignee?: string | null;
  /** "none", a group id, or omitted / "any" for every card. */
  group?: string | null;
}): string {
  const params = new URLSearchParams();
  if (input.epic && input.epic !== "any") params.set("epic", input.epic);
  if (input.assignee) params.set("assignee", input.assignee);
  if (input.group && input.group !== "any") params.set("group", input.group);
  const query = params.toString();
  return query ? `?${query}` : "";
}
