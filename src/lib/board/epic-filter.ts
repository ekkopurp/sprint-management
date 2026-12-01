import { isUuid } from "@/lib/tickets/options";

/** "any" = every card, "none" = cards without an epic, otherwise an epic id. */
export type BoardEpicFilter = "any" | "none" | string;

export function parseBoardEpicFilter(raw: string | string[] | undefined): BoardEpicFilter {
  const value = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  if (value === "none") return "none";
  return isUuid(value) ? value : "any";
}

export function filterByEpic<T extends { epic_id: string | null }>(
  tickets: readonly T[],
  filter: BoardEpicFilter,
): T[] {
  if (filter === "any") return [...tickets];
  if (filter === "none") return tickets.filter((t) => t.epic_id === null);
  return tickets.filter((t) => t.epic_id === filter);
}
