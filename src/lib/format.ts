import type { MemberRow } from "@/types/app";

export function memberLabel(
  member: Pick<MemberRow, "display_name" | "email">,
): string {
  return member.display_name || member.email;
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
