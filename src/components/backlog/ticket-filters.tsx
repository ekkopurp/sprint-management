import Link from "next/link";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { memberLabel } from "@/lib/format";
import { SORT_OPTIONS, type TicketFilters } from "@/lib/tickets/filters";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  TICKET_SIZES,
  TICKET_TYPES,
  TICKET_TYPE_LABELS,
  sizeLabel,
} from "@/lib/tickets/options";
import { epicOptionLabel } from "@/lib/epics/rules";
import type { EpicOption, MemberRow, SprintOption, TagOption } from "@/types/app";

const labelClass = "text-xs font-medium text-[var(--muted)]";

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
      {children}
    </div>
  );
}

/** Plain GET form: filters live in the address bar, so they can be bookmarked and shared. */
export function TicketFiltersForm({
  basePath,
  filters,
  members,
  sprints,
  epics,
  tags,
}: {
  basePath: string;
  filters: TicketFilters;
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags: TagOption[];
}) {
  return (
    <form method="get" action={basePath} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Search" htmlFor="f-q">
          <input
            id="f-q"
            name="q"
            defaultValue={filters.q}
            placeholder="Title, description or #number"
            className={inputClass}
          />
        </Field>
        <Field label="Type" htmlFor="f-type">
          <select id="f-type" name="type" defaultValue={filters.type ?? ""} className={inputClass}>
            <option value="">Any type</option>
            {TICKET_TYPES.map((type) => (
              <option key={type} value={type}>
                {TICKET_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority" htmlFor="f-priority">
          <select
            id="f-priority"
            name="priority"
            defaultValue={filters.priority ?? ""}
            className={inputClass}
          >
            <option value="">Any priority</option>
            {TICKET_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {TICKET_PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Size" htmlFor="f-size">
          <select id="f-size" name="size" defaultValue={filters.size ?? ""} className={inputClass}>
            <option value="">Any size</option>
            <option value="none">Not estimated</option>
            {TICKET_SIZES.map((size) => (
              <option key={size} value={size}>
                {sizeLabel(size)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Assignee" htmlFor="f-assignee">
          <select
            id="f-assignee"
            name="assignee"
            defaultValue={filters.assignee === "any" ? "" : filters.assignee}
            className={inputClass}
          >
            <option value="">Anyone</option>
            <option value="unassigned">Unassigned</option>
            {members.map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {memberLabel(member)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sprint" htmlFor="f-sprint">
          <select
            id="f-sprint"
            name="sprint"
            defaultValue={filters.sprint === "any" ? "" : filters.sprint}
            className={inputClass}
          >
            <option value="">Anywhere</option>
            <option value="backlog">Backlog only (no sprint)</option>
            <option value="in_sprint">In any sprint</option>
            {sprints.map((sprint) => (
              <option key={sprint.id} value={sprint.id}>
                {sprint.name} ({sprint.status})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Epic" htmlFor="f-epic">
          <select
            id="f-epic"
            name="epic"
            defaultValue={filters.epic === "any" ? "" : filters.epic}
            className={inputClass}
          >
            <option value="">Any epic</option>
            <option value="none">No epic</option>
            {epics.map((epic) => (
              <option key={epic.id} value={epic.id}>
                {epicOptionLabel(epic)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tag" htmlFor="f-tag">
          <select id="f-tag" name="tag" defaultValue={filters.tag ?? ""} className={inputClass}>
            <option value="">Any tag</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                #{tag.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {filters.group !== "any" ? (
        <input type="hidden" name="group" value={filters.group} />
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Sort by" htmlFor="f-sort">
          <select id="f-sort" name="sort" defaultValue={filters.sort} className={inputClass}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2 pb-2 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            name="archived"
            value="1"
            defaultChecked={filters.archived}
            className="h-4 w-4"
          />
          Show archived tickets only
        </label>
        <div className="flex gap-2">
          <button type="submit" className={primaryButtonClass}>
            Apply
          </button>
          <Link href={basePath} className={secondaryButtonClass}>
            Clear
          </Link>
        </div>
      </div>
    </form>
  );
}
