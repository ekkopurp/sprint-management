"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { AddToSprintButton } from "@/components/board/add-to-sprint-button";
import { CompleteSprintPanel } from "@/components/board/complete-sprint-panel";
import { SprintForm } from "@/components/board/sprint-form";
import { StartSprintButton } from "@/components/board/start-sprint-button";
import { PriorityBadge, SizeBadge, TypeBadge } from "@/components/backlog/badges";
import { SprintGroupChips } from "@/components/sprint-groups/sprint-group-picker";
import { ModalShell } from "@/components/ui/modal-shell";
import type { BacklogCandidate, SprintGroupOption, SprintRecord } from "@/types/app";
import type { SprintStatus } from "@/types/database";

const ctaClass =
  "inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[var(--border)] bg-white px-2.5 text-xs font-medium leading-none text-[var(--ink)] hover:bg-[var(--surface-2)]";

const iconCtaClass =
  "flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-white text-lg font-medium leading-none text-[var(--ink)] hover:bg-[var(--surface-2)]";

type ModalName = "edit" | "complete" | "add";

/**
 * Compact header actions for one sprint. Edit, complete, start, and add-tickets
 * open in dialogs so the kanban stays on screen.
 */
export function SprintHeaderActions({
  workspaceSlug,
  sprint,
  canEdit,
  canMoveSprint,
  unfinished,
  otherSprints,
  groups = [],
  candidates,
  candidatesCapped,
}: {
  workspaceSlug: string;
  sprint: SprintRecord;
  canEdit: boolean;
  canMoveSprint: boolean;
  groups?: SprintGroupOption[];
  unfinished: { id: string; number: number; title: string }[];
  otherSprints: { id: string; name: string; status: SprintStatus }[];
  candidates: BacklogCandidate[];
  candidatesCapped: boolean;
}) {
  const [modal, setModal] = useState<ModalName | null>(null);
  const close = useCallback(() => setModal(null), []);

  const canEditDetails = canEdit && sprint.status !== "completed";
  const canComplete = canEdit && sprint.status === "active";
  const canStart = canEdit && sprint.status === "planned";

  if (!canEditDetails && !canComplete && !canStart && !canMoveSprint) return null;

  return (
    <div className="flex shrink-0 items-center gap-1">
      {canMoveSprint ? (
        <button
          type="button"
          className={iconCtaClass}
          aria-haspopup="dialog"
          aria-label={`Add tickets to ${sprint.name}`}
          title="Add tickets"
          onClick={() => setModal("add")}
        >
          +
        </button>
      ) : null}
      {canEditDetails ? (
        <button
          type="button"
          className={ctaClass}
          aria-haspopup="dialog"
          aria-label={`Edit ${sprint.name}`}
          title="Edit sprint"
          onClick={() => setModal("edit")}
        >
          <PencilIcon />
          Edit
        </button>
      ) : null}
      {canStart ? (
        <StartSprintButton
          workspaceSlug={workspaceSlug}
          sprintId={sprint.id}
          label="Start"
          variant="secondary"
          density="compact"
        />
      ) : null}
      {canComplete ? (
        <button
          type="button"
          className={ctaClass}
          aria-haspopup="dialog"
          aria-label={`Complete ${sprint.name}`}
          title="Complete sprint"
          onClick={() => setModal("complete")}
        >
          <CheckIcon />
          Complete
        </button>
      ) : null}

      <ModalShell open={modal === "edit"} title={`Edit ${sprint.name}`} onClose={close}>
        {modal === "edit" ? (
          <SprintForm mode="edit" workspaceSlug={workspaceSlug} sprint={sprint} onSaved={close} />
        ) : null}
      </ModalShell>

      <ModalShell open={modal === "complete"} title={`Complete ${sprint.name}`} onClose={close}>
        {modal === "complete" ? (
          <CompleteSprintPanel
            workspaceSlug={workspaceSlug}
            sprintId={sprint.id}
            sprintName={sprint.name}
            unfinished={unfinished}
            otherSprints={otherSprints}
            onCompleted={close}
          />
        ) : null}
      </ModalShell>

      <ModalShell open={modal === "add"} title={`Add tickets to ${sprint.name}`} onClose={close}>
        {modal === "add" ? (
          <AddTicketsList
            workspaceSlug={workspaceSlug}
            sprintId={sprint.id}
            groups={groups}
            candidates={candidates}
            candidatesCapped={candidatesCapped}
          />
        ) : null}
      </ModalShell>
    </div>
  );
}

/** Toolbar control: same height as the header CTAs, opens the create-sprint form. */
export function NewSprintButton({ workspaceSlug }: { workspaceSlug: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        className={ctaClass}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        New sprint
      </button>
      <ModalShell open={open} title="New sprint" onClose={close}>
        {open ? (
          <SprintForm mode="create" workspaceSlug={workspaceSlug} onSaved={close} />
        ) : null}
      </ModalShell>
    </>
  );
}

function AddTicketsList({
  workspaceSlug,
  sprintId,
  groups,
  candidates,
  candidatesCapped,
}: {
  workspaceSlug: string;
  sprintId: string;
  groups: SprintGroupOption[];
  candidates: BacklogCandidate[];
  candidatesCapped: boolean;
}) {
  if (candidates.length === 0) {
    return (
      <p className="text-sm text-[var(--muted)]">
        No tickets are waiting in the backlog.{" "}
        <Link href={`/w/${workspaceSlug}/backlog`} className="underline">
          Open the backlog
        </Link>{" "}
        to create some.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-[var(--muted)]">
        {candidates.length}
        {candidatesCapped ? "+" : ""} waiting in the backlog.
      </p>
      <ul className="divide-y divide-[var(--border)]">
        {candidates.map((ticket) => (
          <li key={ticket.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm text-[var(--ink)]">
                <span className="mr-1 text-xs text-[var(--muted)]">#{ticket.number}</span>
                {ticket.title}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <TypeBadge type={ticket.ticket_type} />
                <PriorityBadge priority={ticket.priority} />
                <SizeBadge size={ticket.size} />
                <SprintGroupChips groups={groups} ids={ticket.sprint_group_ids} />
              </div>
            </div>
            <AddToSprintButton
              workspaceSlug={workspaceSlug}
              ticketId={ticket.id}
              ticketNumber={ticket.number}
              sprintId={sprintId}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 20h9" strokeLinecap="round" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
