import { TICKET_SIZE_POINTS, type TicketSize } from "@/lib/points";
import type { TicketPriority, TicketType } from "@/types/database";

export const TICKET_TYPES: readonly TicketType[] = [
  "story",
  "bug",
  "task",
  "spike",
  "integration",
];

export const TICKET_TYPE_LABELS: Record<TicketType, string> = {
  story: "Story",
  bug: "Bug",
  task: "Task",
  spike: "Spike",
  integration: "Integration",
};

export const TICKET_PRIORITIES: readonly TicketPriority[] = [
  "high",
  "medium",
  "low",
];

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const TICKET_SIZES: readonly TicketSize[] = ["xs", "s", "m", "l", "xl"];

export function sizeLabel(size: TicketSize | null | undefined): string {
  if (!size) return "Not estimated";
  return `${size.toUpperCase()} (${TICKET_SIZE_POINTS[size]} pts)`;
}

export function isTicketType(value: unknown): value is TicketType {
  return (
    typeof value === "string" && (TICKET_TYPES as readonly string[]).includes(value)
  );
}

export function isTicketPriority(value: unknown): value is TicketPriority {
  return (
    typeof value === "string" &&
    (TICKET_PRIORITIES as readonly string[]).includes(value)
  );
}

export function isTicketSize(value: unknown): value is TicketSize {
  return (
    typeof value === "string" && (TICKET_SIZES as readonly string[]).includes(value)
  );
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
