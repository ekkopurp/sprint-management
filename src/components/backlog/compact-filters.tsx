"use client";

import { useId, useState } from "react";
import { TicketFiltersForm } from "@/components/backlog/ticket-filters";
import { hasActiveFilters, type TicketFilters } from "@/lib/tickets/filters";
import type { EpicOption, MemberRow, SprintOption, TagOption } from "@/types/app";

/** Slim Filter and sort control — closed by default so the split view stays near the top. */
export function CompactFilters({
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
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const active = hasActiveFilters(filters);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-2)]"
          onClick={() => setOpen((v) => !v)}
        >
          Filter and sort
          <span className="text-[var(--muted)]" aria-hidden>
            {open ? "▴" : "▾"}
          </span>
        </button>
        {active ? (
          <span className="text-xs text-[var(--muted)]">Filters applied</span>
        ) : null}
      </div>
      {open ? (
        <div
          id={panelId}
          className="rounded-md border border-[var(--border)] bg-white p-3 shadow-sm"
        >
          <TicketFiltersForm
            basePath={basePath}
            filters={filters}
            members={members}
            sprints={sprints}
            epics={epics}
            tags={tags}
          />
        </div>
      ) : null}
    </div>
  );
}
