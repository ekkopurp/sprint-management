"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AvatarChip } from "@/components/ui/avatar-chip";
import { inputClass } from "@/components/ui/styles";
import { assigneeDisplayName } from "@/lib/format";
import { matchingAssignees } from "@/lib/tickets/assignee-picker";
import type { MemberRow } from "@/types/app";

export function AssigneePicker({
  members,
  selectedIds = [],
  labelledBy,
}: {
  members: MemberRow[];
  selectedIds?: string[];
  labelledBy?: string;
}) {
  const listId = useId();
  const [selected, setSelected] = useState(selectedIds);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const byId = useMemo(() => new Map(members.map((member) => [member.user_id, member])), [members]);
  const chosen = selected
    .map((id) => byId.get(id))
    .filter((member): member is MemberRow => Boolean(member));
  const matches = matchingAssignees(members, selected, query);
  const highlighted = matches.length === 0 ? 0 : Math.min(activeIndex, matches.length - 1);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function add(member: MemberRow) {
    setSelected((current) => (current.includes(member.user_id) ? current : [...current, member.user_id]));
    setQuery("");
    setOpen(true);
  }

  function remove(userId: string) {
    setSelected((current) => current.filter((id) => id !== userId));
  }

  return (
    <div ref={rootRef} className="flex flex-col gap-2">
      {selected.map((id) => (
        <input key={id} type="hidden" name="assignee_ids" value={id} />
      ))}

      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-[var(--border)] bg-white px-2 py-1.5">
        {chosen.length === 0 ? (
          <span className="px-1 text-sm text-[var(--muted)]">No one assigned</span>
        ) : (
          chosen.map((member) => {
            const name = assigneeDisplayName(member);
            return (
              <span
                key={member.user_id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] py-0.5 pl-0.5 pr-1 text-sm text-[var(--ink)]"
              >
                <AvatarChip person={member} />
                <span>{name}</span>
                <button
                  type="button"
                  className="rounded-full px-1 text-base leading-none text-[var(--muted)] hover:text-[var(--ink)]"
                  aria-label={`Remove ${name}`}
                  onClick={() => remove(member.user_id)}
                >
                  ×
                </button>
              </span>
            );
          })
        )}
      </div>

      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-labelledby={labelledBy}
          value={query}
          placeholder="Enter a name"
          className={inputClass}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) => Math.min(index + 1, Math.max(matches.length - 1, 0)));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && open && matches[highlighted]) {
              event.preventDefault();
              add(matches[highlighted]);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {open ? (
          <ul
            id={listId}
            role="listbox"
            aria-labelledby={labelledBy}
            className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-md border border-[var(--border)] bg-white py-1 shadow-md"
          >
            {members.length === 0 ? (
              <li className="px-3 py-2 text-sm text-[var(--muted)]">No members yet.</li>
            ) : matches.length === 0 ? (
              <li className="px-3 py-2 text-sm text-[var(--muted)]">No matching people.</li>
            ) : (
              matches.map((member, index) => {
                const name = assigneeDisplayName(member);
                const active = index === highlighted;
                return (
                  <li key={member.user_id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--ink)] ${
                        active ? "bg-[var(--surface-2)]" : "hover:bg-[var(--surface)]"
                      }`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => add(member)}
                    >
                      <AvatarChip person={member} />
                      <span>{name}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
