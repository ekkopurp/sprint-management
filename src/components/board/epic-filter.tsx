import Link from "next/link";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import type { BoardEpicFilter } from "@/lib/board/epic-filter";
import { epicOptionLabel } from "@/lib/epics/rules";
import type { EpicOption } from "@/types/app";

/** Plain GET form: the chosen epic goes in the URL (`?epic=`), so a filtered board can be bookmarked. */
export function BoardEpicFilterForm({
  basePath,
  epics,
  current,
  compact = false,
}: {
  basePath: string;
  epics: EpicOption[];
  current: BoardEpicFilter;
  /** One short row for the board toolbar. */
  compact?: boolean;
}) {
  return (
    <form
      method="get"
      action={basePath}
      aria-label="Filter board by epic"
      className={compact ? "flex flex-wrap items-center gap-2" : "flex flex-wrap items-end gap-2"}
    >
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
        <Link href={basePath} className="text-sm underline">
          Clear
        </Link>
      ) : null}
    </form>
  );
}
