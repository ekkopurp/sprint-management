import type { MemberRow } from "@/types/app";

export function memberLabel(
  member: Pick<MemberRow, "display_name" | "email">,
): string {
  return member.display_name || member.email;
}

/** Calendar range for a sprint header, e.g. "12/10/26 - 12/23/26". */
export function formatSprintRange(start: string | null, end: string | null): string {
  const a = start ? shortCalendarDate(start) : null;
  const b = end ? shortCalendarDate(end) : null;
  if (a && b) return `${a} - ${b}`;
  if (a) return `Starts ${a}`;
  if (b) return `Ends ${b}`;
  return "No dates";
}

function shortCalendarDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  return `${match[2]}/${match[3]}/${match[1].slice(2)}`;
}

/** Server-rendered timestamps use UTC so they read the same for everyone. */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  })} UTC`;
}
