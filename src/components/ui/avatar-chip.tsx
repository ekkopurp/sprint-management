import { memberLabel } from "@/lib/format";
import type { MemberRow } from "@/types/app";

export type AvatarPerson = Pick<
  MemberRow,
  "user_id" | "display_name" | "email" | "avatar_url"
>;

export function personInitials(
  member: Pick<AvatarPerson, "display_name" | "email">,
): string {
  const label = memberLabel(member).trim();
  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  if (label.includes("@")) {
    return label.slice(0, 2).toUpperCase();
  }
  return label.slice(0, 2).toUpperCase() || "?";
}

/** Round chip: profile photo when set, otherwise initials. */
export function AvatarChip({
  person,
  size = "sm",
}: {
  person: AvatarPerson;
  size?: "sm" | "md";
}) {
  const label = memberLabel(person);
  const dim = size === "md" ? "h-10 w-10 text-sm" : "h-7 w-7 text-[11px]";
  const shared =
    `inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-2)] font-semibold uppercase tracking-wide text-[var(--ink)] shadow-sm ${dim}`;

  if (person.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatars may be local demo paths or any Supabase host
      <img
        src={person.avatar_url}
        alt={label}
        title={label}
        width={size === "md" ? 40 : 28}
        height={size === "md" ? 40 : 28}
        className={`${shared} object-cover p-0`}
      />
    );
  }

  return (
    <span title={label} className={shared}>
      {personInitials(person)}
    </span>
  );
}

export function AvatarChipList({
  people,
  emptyLabel = "Unassigned",
}: {
  people: readonly AvatarPerson[];
  emptyLabel?: string;
}) {
  if (!people.length) {
    return <span className="text-xs text-[var(--muted)]">{emptyLabel}</span>;
  }
  return (
    <ul className="flex flex-wrap items-center justify-end gap-1" aria-label="Assignees">
      {people.map((person) => (
        <li key={person.user_id}>
          <AvatarChip person={person} />
        </li>
      ))}
    </ul>
  );
}
