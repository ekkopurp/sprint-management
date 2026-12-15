"use client";

import { startTransition, useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { dangerButtonClass, inputClass, secondaryButtonClass } from "@/components/ui/styles";
import {
  deleteSprintGroupAction,
  renameSprintGroupAction,
  setSprintGroupArchivedAction,
} from "@/lib/actions/sprint-group-actions";
import { SPRINT_GROUP_NAME_MAX } from "@/lib/sprint-groups/rules";
import type { SprintGroupOption } from "@/types/app";

export function SprintGroupRow({
  workspaceSlug,
  group,
  ticketCount,
  canManage,
}: {
  workspaceSlug: string;
  group: SprintGroupOption;
  ticketCount: number;
  canManage: boolean;
}) {
  const [saveState, saveAction, savePending] = useActionState(renameSprintGroupAction, null);
  const [archiveState, archiveAction, archivePending] = useActionState(
    setSprintGroupArchivedAction,
    null,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(deleteSprintGroupAction, null);
  const message = saveState ?? archiveState ?? deleteState;
  const countLabel = `${ticketCount} ${ticketCount === 1 ? "ticket" : "tickets"}`;

  if (!canManage) {
    return (
      <li className="flex items-center justify-between gap-3 py-3 text-sm">
        <span className="text-[var(--ink)]">
          {group.name}
          {group.archived ? <span className="ml-2 text-[var(--muted)]">Archived</span> : null}
        </span>
        <span className="text-xs text-[var(--muted)]">{countLabel}</span>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => saveAction(data));
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="workspace_slug" value={workspaceSlug} />
          <input type="hidden" name="group_id" value={group.id} />
          <input
            name="name"
            defaultValue={group.name}
            required
            maxLength={SPRINT_GROUP_NAME_MAX}
            aria-label={`Name of ${group.name}`}
            className={`${inputClass} w-56`}
          />
          <button type="submit" disabled={savePending} className={secondaryButtonClass}>
            {savePending ? "Saving…" : "Save"}
          </button>
        </form>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => archiveAction(data));
          }}
        >
          <input type="hidden" name="workspace_slug" value={workspaceSlug} />
          <input type="hidden" name="group_id" value={group.id} />
          <input type="hidden" name="archived" value={group.archived ? "0" : "1"} />
          <button type="submit" disabled={archivePending} className={secondaryButtonClass}>
            {archivePending ? "Saving…" : group.archived ? "Restore" : "Archive"}
          </button>
        </form>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => deleteAction(data));
          }}
        >
          <input type="hidden" name="workspace_slug" value={workspaceSlug} />
          <input type="hidden" name="group_id" value={group.id} />
          <button
            type="submit"
            disabled={deletePending || ticketCount > 0}
            className={dangerButtonClass}
            title={ticketCount > 0 ? "Archive this group while tickets still use it." : undefined}
          >
            {deletePending ? "Deleting…" : "Delete"}
          </button>
        </form>
        <span className="text-xs text-[var(--muted)]">
          {countLabel}
          {group.archived ? " · archived" : ""}
        </span>
      </div>
      <FormMessage state={message} />
    </li>
  );
}
