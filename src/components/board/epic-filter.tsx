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
}: {
  basePath: string;
  epics: EpicOption[];
  current: BoardEpicFilter;
}) {
  return (
    <form
      method="get"
      action={basePath}
      aria-label="Filter board by epic"
      className="flex flex-wrap items-end gap-2"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="board-epic" className="text-xs font-medium text-[var(--muted)]">
          Epic
        </label>
        <select
          id="board-epic"
          name="epic"
          defaultValue={current === "any" ? "" : current}
          className={inputClass}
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
      <button type="submit" className={secondaryButtonClass}>
        Filter
      </button>
      {current !== "any" ? (
        <Link href={basePath} className="py-2 text-sm underline">
          Clear filter
        </Link>
      ) : null}
    </form>
  );
}
