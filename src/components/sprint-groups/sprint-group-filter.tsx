import Link from "next/link";
import type { SprintGroupFilter } from "@/lib/sprint-groups/rules";
import type { SprintGroupOption } from "@/types/app";

/**
 * Always-visible one-tap filter. One group at a time, plus All and No group.
 * A ticket in two groups appears under each of those buttons.
 */
export function SprintGroupFilterBar({
  groups,
  current,
  hrefFor,
  onSelect,
}: {
  groups: SprintGroupOption[];
  current: SprintGroupFilter;
  hrefFor?: (group: SprintGroupFilter) => string;
  /** In-memory previews (the public fixture) use this instead of a link. */
  onSelect?: (group: SprintGroupFilter) => void;
}) {
  const open = groups.filter((group) => !group.archived);
  if (open.length === 0 && current === "any") return null;

  const choices: { value: SprintGroupFilter; label: string }[] = [
    { value: "any", label: "All" },
    ...open.map((group) => ({ value: group.id, label: group.name })),
    { value: "none", label: "No group" },
  ];
  const known = new Set(choices.map((choice) => choice.value));
  if (!known.has(current)) {
    const named = groups.find((group) => group.id === current);
    choices.splice(choices.length - 1, 0, {
      value: current,
      label: named ? named.name : "Selected group",
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span id="sprint-group-filter-label" className="text-xs font-medium text-[var(--muted)]">
        Sprint group
      </span>
      <div
        role="group"
        aria-labelledby="sprint-group-filter-label"
        className="flex flex-wrap gap-1.5"
      >
        {choices.map((choice) => {
          const active = current === choice.value;
          const className = `rounded-full px-3 py-1 text-sm ${
            active
              ? "bg-[var(--accent)] font-medium text-white"
              : "border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--surface-2)]"
          }`;
          if (onSelect) {
            return (
              <button
                key={choice.value}
                type="button"
                aria-pressed={active}
                className={className}
                onClick={() => onSelect(choice.value)}
              >
                {choice.label}
              </button>
            );
          }
          return (
            <Link
              key={choice.value}
              href={hrefFor ? hrefFor(choice.value) : "#"}
              aria-current={active ? "true" : undefined}
              className={className}
            >
              {choice.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
