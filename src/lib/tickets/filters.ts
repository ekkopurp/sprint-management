import type { TicketSize } from "@/lib/points";
import type { TicketPriority, TicketType } from "@/types/database";
import {
  isTicketPriority,
  isTicketSize,
  isTicketType,
  isUuid,
} from "@/lib/tickets/options";

export const SORT_OPTIONS = [
  { value: "manual", label: "Manual order (drag)" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "updated", label: "Recently updated" },
  { value: "priority", label: "Priority (high first)" },
  { value: "size_desc", label: "Size (largest first)" },
  { value: "size_asc", label: "Size (smallest first)" },
  { value: "title", label: "Title (A–Z)" },
] as const;

export type TicketSort = (typeof SORT_OPTIONS)[number]["value"];

/** "any" = every ticket, "backlog" = not in a sprint, otherwise a sprint id. */
export type SprintFilter = "any" | "backlog" | "in_sprint" | string;
export type AssigneeFilter = "any" | "unassigned" | string;
export type EpicFilter = "any" | "none" | string;

export type TicketFilters = {
  q: string;
  type: TicketType | null;
  priority: TicketPriority | null;
  size: TicketSize | "none" | null;
  assignee: AssigneeFilter;
  tag: string | null;
  epic: EpicFilter;
  sprint: SprintFilter;
  archived: boolean;
  sort: TicketSort;
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/**
 * Characters that have a meaning inside a PostgREST `or(...)` filter or an ILIKE pattern.
 * Dropping them keeps free-text search safe and predictable.
 */
export function sanitizeSearch(raw: string): string {
  return raw
    .replace(/[,()%*_\\"'`:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

export function parseTicketFilters(params: RawSearchParams): TicketFilters {
  const type = first(params.type);
  const priority = first(params.priority);
  const size = first(params.size);
  const assignee = first(params.assignee);
  const tag = first(params.tag);
  const epic = first(params.epic);
  const sprint = first(params.sprint);
  const sort = first(params.sort);

  return {
    q: sanitizeSearch(first(params.q)),
    type: isTicketType(type) ? type : null,
    priority: isTicketPriority(priority) ? priority : null,
    size: size === "none" ? "none" : isTicketSize(size) ? size : null,
    assignee:
      assignee === "unassigned" ? "unassigned" : isUuid(assignee) ? assignee : "any",
    tag: isUuid(tag) ? tag : null,
    epic: epic === "none" ? "none" : isUuid(epic) ? epic : "any",
    sprint:
      sprint === "backlog" || sprint === "in_sprint"
        ? sprint
        : isUuid(sprint)
          ? sprint
          : "any",
    archived: first(params.archived) === "1",
    sort: SORT_OPTIONS.some((o) => o.value === sort) ? (sort as TicketSort) : "manual",
  };
}

export function hasActiveFilters(filters: TicketFilters): boolean {
  return Boolean(
    filters.q ||
      filters.type ||
      filters.priority ||
      filters.size ||
      filters.assignee !== "any" ||
      filters.tag ||
      filters.epic !== "any" ||
      filters.sprint !== "any" ||
      filters.archived,
  );
}
