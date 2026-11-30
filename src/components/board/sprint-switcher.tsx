import Link from "next/link";
import type { SprintRecord } from "@/types/app";

/** Quick switch between the open sprints (active first), plus a link to the sprint list. */
export function SprintSwitcher({
  workspaceSlug,
  sprints,
  currentId,
}: {
  workspaceSlug: string;
  sprints: SprintRecord[];
  currentId: string;
}) {
  const choices = sprints.filter((s) => s.status === "active" || s.id === currentId);
  return (
    <nav aria-label="Switch sprint" className="flex flex-wrap items-center gap-2">
      {choices.map((sprint) => (
        <Link
          key={sprint.id}
          href={`/w/${workspaceSlug}/board/${sprint.id}`}
          aria-current={sprint.id === currentId ? "page" : undefined}
          className={`rounded-full border px-3 py-1 text-sm ${
            sprint.id === currentId
              ? "border-[var(--accent)] bg-[var(--accent)] text-white"
              : "border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[var(--surface-2)]"
          }`}
        >
          {sprint.name}
        </Link>
      ))}
      <Link
        href={`/w/${workspaceSlug}/board?all=1`}
        className="text-sm text-[var(--muted)] underline hover:text-[var(--ink)]"
      >
        All sprints
      </Link>
    </nav>
  );
}
