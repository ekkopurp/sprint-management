import Link from "next/link";

/** Small coloured label for an epic, linking to its page. */
export function EpicChip({
  workspaceSlug,
  epic,
}: {
  workspaceSlug: string;
  epic: { id: string; title: string; color?: string | null; archived?: boolean };
}) {
  return (
    <Link
      href={`/w/${workspaceSlug}/epics/${epic.id}`}
      draggable={false}
      title={epic.archived ? `${epic.title} (archived epic)` : `Epic: ${epic.title}`}
      className="inline-flex max-w-full items-center gap-1 rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-xs text-violet-900 hover:underline"
    >
      <span
        aria-hidden
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: epic.color || "#7c3aed" }}
      />
      <span className="truncate">{epic.archived ? `${epic.title} (archived)` : epic.title}</span>
    </Link>
  );
}
