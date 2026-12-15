import { assigneeDisplayName } from "@/lib/format";
import type { MemberRow } from "@/types/app";

/** People still available to assign, filtered by the typed name (or email). */
export function matchingAssignees(
  members: readonly MemberRow[],
  selectedIds: readonly string[],
  query: string,
): MemberRow[] {
  const selected = new Set(selectedIds);
  const needle = query.trim().toLowerCase();
  return members.filter((member) => {
    if (selected.has(member.user_id)) return false;
    if (!needle) return true;
    const name = assigneeDisplayName(member).toLowerCase();
    return name.includes(needle) || member.email.toLowerCase().includes(needle);
  });
}
