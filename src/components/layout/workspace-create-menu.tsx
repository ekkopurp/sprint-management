"use client";

import { useEffect, useRef, useState } from "react";
import { SprintCreateForm } from "@/components/backlog/sprint-create-form";
import { TicketForm } from "@/components/backlog/ticket-form";
import { EpicForm } from "@/components/epics/epic-form";
import { ModalShell } from "@/components/ui/modal-shell";
import { InviteForm } from "@/components/workspace/invite-form";
import type { EpicOption, MemberRow, SprintGroupOption, SprintOption, TagOption } from "@/types/app";

export type WorkspaceCreateProps = {
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags: TagOption[];
  tagsUnavailable?: boolean;
  sprintGroups: SprintGroupOption[];
  sprintGroupsUnavailable?: boolean;
};

/**
 * "+" control on the workspace tab row.
 * Tickets, sprints, and epics: Admin / Edit. Workspace users: Admin only (invite link).
 * Hidden when `canCreate` is false (View role or archived workspace).
 */
export function WorkspaceCreateMenu({
  workspaceSlug,
  canCreate,
  canInvite = false,
  createProps,
}: {
  workspaceSlug: string;
  canCreate: boolean;
  canInvite?: boolean;
  createProps: WorkspaceCreateProps;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<"ticket" | "sprint" | "epic" | "user" | null>(null);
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
          className="absolute right-0 top-full z-40 mt-1 min-w-[13rem] rounded-md border border-[var(--border)] bg-white py-1 shadow-lg"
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
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="block w-full px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--surface-2)]"
              onClick={() => {
                setMenuOpen(false);
                setModal("epic");
              }}
            >
              Create epic
            </button>
          </li>
          {canInvite ? (
            <li role="none">
              <button
                type="button"
                role="menuitem"
                className="block w-full whitespace-nowrap px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--surface-2)]"
                onClick={() => {
                  setMenuOpen(false);
                  setModal("user");
                }}
              >
                Add workspace user
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}

      <ModalShell
        open={modal === "ticket"}
        title="Create ticket"
        onClose={() => setModal(null)}
        size="screen"
      >
        <TicketForm
          mode="create"
          variant="modal"
          formIdPrefix="modal-ticket"
          fillHeight
          showImageRail
          descriptionPresentation="editor"
          workspaceSlug={workspaceSlug}
          members={createProps.members}
          sprints={createProps.sprints}
          epics={createProps.epics}
          tags={createProps.tags}
          tagsUnavailable={createProps.tagsUnavailable}
          sprintGroups={createProps.sprintGroups}
          sprintGroupsUnavailable={createProps.sprintGroupsUnavailable}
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

      <ModalShell
        open={modal === "epic"}
        title="Create epic"
        onClose={() => setModal(null)}
      >
        <EpicForm
          mode="create"
          variant="modal"
          formIdPrefix="modal-epic"
          workspaceSlug={workspaceSlug}
          members={createProps.members}
          onRequestClose={() => setModal(null)}
        />
      </ModalShell>

      <ModalShell
        open={modal === "user"}
        title="Add workspace user"
        onClose={() => setModal(null)}
      >
        <p className="mb-4 text-sm text-[var(--muted)]">
          Email sending is not set up yet, so you get a link to copy and send yourself
          (chat, email, etc.). The person signs in or creates an account with that same
          email, then joins automatically.
        </p>
        <InviteForm workspaceSlug={workspaceSlug} formIdPrefix="modal-invite" />
      </ModalShell>
    </div>
  );
}
