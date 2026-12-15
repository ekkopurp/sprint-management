import Link from "next/link";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import { boardFilterQuery } from "@/lib/board/assignee-filter";
import type { BoardEpicFilter } from "@/lib/board/epic-filter";
import { epicOptionLabel } from "@/lib/epics/rules";
import type { EpicOption } from "@/types/app";

/** Plain GET form: the chosen epic goes in the URL (`?epic=`), so a filtered board can be bookmarked. */
export function BoardEpicFilterForm({
  basePath,
  epics,
  current,
  assigneeId = null,
  group = null,
  compact = false,
}: {
  basePath: string;
  epics: EpicOption[];
  current: BoardEpicFilter;
  /** Keep an assignee filter in the URL when the epic filter changes. */
  assigneeId?: string | null;
  /** Keep the sprint-group filter in the URL when the epic filter changes. */
  group?: string | null;
  /** One short row for the board toolbar. */
  compact?: boolean;
}) {
  const clearHref = `${basePath}${boardFilterQuery({ epic: null, assignee: assigneeId, group })}`;

  return (
    <form
      method="get"
      action={basePath}
      aria-label="Filter board by epic"
      className={compact ? "flex flex-wrap items-center gap-2" : "flex flex-wrap items-end gap-2"}
    >
      {assigneeId ? <input type="hidden" name="assignee" value={assigneeId} /> : null}
      {group && group !== "any" ? <input type="hidden" name="group" value={group} /> : null}
      <div className={compact ? "contents" : "flex flex-col gap-1"}>
        <label
          htmlFor="board-epic"
          className={compact ? "sr-only" : "text-xs font-medium text-[var(--muted)]"}
        >
          Epic
        </label>
        <select
          id="board-epic"
          name="epic"
          defaultValue={current === "any" ? "" : current}
          className={compact ? `${inputClass} h-8 py-1` : inputClass}
        >
          <option value="">All epics</option>
          <option value="none">No epic</option>
          {epics.map((epic) => (
            <option key={epic.id} value={epic.id}>
              {epicOptionLabel(epic)}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        className={compact ? `${secondaryButtonClass} h-8 px-2.5 py-0 text-xs` : secondaryButtonClass}
      >
        Filter
      </button>
      {current !== "any" ? (
        <Link href={clearHref} className="text-sm underline">
          Clear
        </Link>
      ) : null}
    </form>
  );
}
