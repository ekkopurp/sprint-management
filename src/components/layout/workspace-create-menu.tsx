"use client";

import { useEffect, useRef, useState } from "react";
import { SprintCreateForm } from "@/components/backlog/sprint-create-form";
import { TicketForm } from "@/components/backlog/ticket-form";
import { ModalShell } from "@/components/ui/modal-shell";
import type { EpicOption, MemberRow, SprintOption, TagOption } from "@/types/app";

export type WorkspaceCreateProps = {
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags: TagOption[];
  tagsUnavailable?: boolean;
};

/**
 * "+" control on the workspace tab row: Create ticket / Create sprint modals.
 * Hidden when `canCreate` is false (View role or archived workspace).
 */
export function WorkspaceCreateMenu({
  workspaceSlug,
  canCreate,
  createProps,
}: {
  workspaceSlug: string;
  canCreate: boolean;
  createProps: WorkspaceCreateProps;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<"ticket" | "sprint" | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  if (!canCreate) return null;

  return (
    <div ref={rootRef} className="relative ml-auto flex items-center">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label="Create"
        title="Create"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-white text-lg font-medium leading-none text-[var(--ink)] hover:bg-[var(--surface-2)]"
        onClick={() => setMenuOpen((open) => !open)}
      >
        +
      </button>
      {menuOpen ? (
        <ul
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 min-w-[11rem] rounded-md border border-[var(--border)] bg-white py-1 shadow-lg"
        >
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--surface-2)]"
              onClick={() => {
                setMenuOpen(false);
                setModal("ticket");
              }}
            >
              Create ticket
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--surface-2)]"
              onClick={() => {
                setMenuOpen(false);
                setModal("sprint");
              }}
            >
              Create sprint
            </button>
          </li>
        </ul>
      ) : null}

      <ModalShell
        open={modal === "ticket"}
        title="Create ticket"
        onClose={() => setModal(null)}
      >
        <TicketForm
          mode="create"
          variant="modal"
          formIdPrefix="modal-ticket"
          workspaceSlug={workspaceSlug}
          members={createProps.members}
          sprints={createProps.sprints}
          epics={createProps.epics}
          tags={createProps.tags}
          tagsUnavailable={createProps.tagsUnavailable}
          onRequestClose={() => setModal(null)}
        />
      </ModalShell>

      <ModalShell
        open={modal === "sprint"}
        title="Create upcoming sprint"
        onClose={() => setModal(null)}
      >
        <SprintCreateForm
          variant="modal"
          formIdPrefix="modal-sprint"
          workspaceSlug={workspaceSlug}
          onRequestClose={() => setModal(null)}
        />
      </ModalShell>
    </div>
  );
}
