"use client";

import { useEffect, useId, useRef, useState } from "react";
import { inputClass } from "@/components/ui/styles";
import type { SprintGroupOption } from "@/types/app";

/** Dropdown checklist. Several groups can be selected. Admins create the names in Settings. */
export function SprintGroupPicker({
  groups,
  selectedIds = [],
  unavailable = false,
}: {
  groups: SprintGroupOption[];
  selectedIds?: string[];
  unavailable?: boolean;
}) {
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>(selectedIds);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (unavailable) {
    return (
      <p className="text-sm text-[var(--muted)]">
        Sprint groups could not be loaded, so this ticket’s groups were left unchanged.
      </p>
    );
  }

  const byId = new Map(groups.map((group) => [group.id, group]));
  const selectable = groups.filter((group) => !group.archived || selected.includes(group.id));
  const summary = selected
    .map((id) => byId.get(id)?.name)
    .filter((name): name is string => Boolean(name));

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  return (
    <div ref={rootRef} className="relative">
      <input type="hidden" name="sprint_groups_mode" value="picker" />
      {selected.map((id) => (
        <input key={id} type="hidden" name="sprint_group_ids" value={id} />
      ))}
      <button
        type="button"
        id={`${baseId}-button`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${baseId}-list`}
        className={`${inputClass} flex w-full items-center justify-between gap-2 text-left`}
        onClick={() => setOpen((value) => !value)}
        disabled={selectable.length === 0}
      >
        <span className={summary.length ? "text-[var(--ink)]" : "text-[var(--muted)]"}>
          {summary.length
            ? summary.join(", ")
            : selectable.length
              ? "No sprint group"
              : "No sprint groups yet"}
        </span>
        <span aria-hidden className="text-[var(--muted)]">
          {open ? "▴" : "▾"}
        </span>
      </button>
      {open && selectable.length ? (
        <ul
          id={`${baseId}-list`}
          role="listbox"
          aria-multiselectable="true"
          aria-labelledby={`${baseId}-button`}
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-[var(--border)] bg-white py-1 shadow-lg"
        >
          {selectable.map((group) => {
            const checked = selected.includes(group.id);
            return (
              <li key={group.id} role="option" aria-selected={checked}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-[var(--ink)] hover:bg-[var(--surface-2)]">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(group.id)}
                  />
                  <span>
                    {group.name}
                    {group.archived ? (
                      <span className="ml-1 text-xs text-[var(--muted)]">(archived)</span>
                    ) : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}
      {selectable.length === 0 ? (
        <p className="mt-1 text-xs text-[var(--muted)]">
          An admin can add sprint groups in Settings → Sprint Groups.
        </p>
      ) : null}
    </div>
  );
}

export function SprintGroupChips({
  groups,
  ids,
}: {
  groups: SprintGroupOption[];
  ids: readonly string[];
}) {
  const byId = new Map(groups.map((group) => [group.id, group]));
  const names = ids.map((id) => byId.get(id)?.name).filter((name): name is string => Boolean(name));
  if (!names.length) return null;
  return (
    <>
      {names.map((name) => (
        <span
          key={name}
          className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs font-medium text-[var(--ink)]"
        >
          {name}
        </span>
      ))}
    </>
  );
}
