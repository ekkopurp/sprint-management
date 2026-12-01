"use client";

import { startTransition, useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { dangerButtonClass, inputClass, secondaryButtonClass } from "@/components/ui/styles";
import {
  deleteStageAction,
  moveStageAction,
  updateStageAction,
} from "@/lib/actions/stage-actions";
import { STAGE_NAME_MAX } from "@/lib/stages/rules";
import type { StageRow } from "@/types/app";

export function StageRowItem({
  workspaceSlug,
  stage,
  index,
  total,
  ticketCount,
  canManage,
}: {
  workspaceSlug: string;
  stage: StageRow;
  index: number;
  total: number;
  ticketCount: number;
  canManage: boolean;
}) {
  const [saveState, saveAction, savePending] = useActionState(updateStageAction, null);
  const [moveState, moveAction, movePending] = useActionState(moveStageAction, null);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteStageAction, null);

  if (!canManage) {
    return (
      <li className="flex items-center justify-between gap-3 py-3 text-sm">
        <span className="text-[var(--ink)]">
          {stage.position}. {stage.name}
          {stage.is_done ? <span className="ml-2 text-teal-700">✓ finished</span> : null}
        </span>
        <span className="text-xs text-[var(--muted)]">
          {ticketCount} {ticketCount === 1 ? "ticket" : "tickets"}
        </span>
      </li>
    );
  }

  const messages = saveState?.error
    ? saveState
    : moveState?.error
      ? moveState
      : deleteState?.error
        ? deleteState
        : (saveState ?? null);

  return (
    <li className="flex flex-col gap-2 py-3" data-stage-name={stage.name}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-6 text-sm text-[var(--muted)]">{index + 1}.</span>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => saveAction(data));
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="workspace_slug" value={workspaceSlug} />
          <input type="hidden" name="stage_id" value={stage.id} />
          <input
            name="name"
            defaultValue={stage.name}
            required
            maxLength={STAGE_NAME_MAX}
            aria-label={`Name of stage ${index + 1}`}
            className={`${inputClass} w-56`}
          />
          <label className="flex items-center gap-1.5 text-sm text-[var(--ink)]">
            <input type="checkbox" name="is_done" defaultChecked={stage.is_done} />
            Counts as finished
          </label>
          <button type="submit" disabled={savePending} className={secondaryButtonClass}>
            {savePending ? "Saving…" : "Save"}
          </button>
        </form>

        <div className="flex items-center gap-1">
          {(["up", "down"] as const).map((direction) => (
            <form key={direction} action={moveAction}>
              <input type="hidden" name="workspace_slug" value={workspaceSlug} />
              <input type="hidden" name="stage_id" value={stage.id} />
              <input type="hidden" name="direction" value={direction} />
              <button
                type="submit"
                disabled={
                  movePending || (direction === "up" ? index === 0 : index === total - 1)
                }
                aria-label={`Move ${stage.name} ${direction}`}
                className={`${secondaryButtonClass} px-2`}
              >
                {direction === "up" ? "↑" : "↓"}
              </button>
            </form>
          ))}
        </div>

        <form
          action={deleteAction}
          onSubmit={(event) => {
            if (!window.confirm(`Delete the stage "${stage.name}"?`)) event.preventDefault();
          }}
        >
          <input type="hidden" name="workspace_slug" value={workspaceSlug} />
          <input type="hidden" name="stage_id" value={stage.id} />
          <button
            type="submit"
            disabled={deletePending || ticketCount > 0}
            title={ticketCount > 0 ? "Move its tickets to another stage first" : undefined}
            className={dangerButtonClass}
          >
            Delete
          </button>
        </form>

        <span className="text-xs text-[var(--muted)]">
          {ticketCount} {ticketCount === 1 ? "ticket" : "tickets"}
        </span>
      </div>
      <FormMessage state={messages} />
    </li>
  );
}
