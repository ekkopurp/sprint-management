"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { renameWorkspaceAction } from "@/lib/actions/workspace-actions";

export function RenameWorkspaceForm({
  workspaceSlug,
  name,
  canEdit,
}: {
  workspaceSlug: string;
  name: string;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(renameWorkspaceAction, null);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="ws-name" className="text-sm font-medium text-[var(--ink)]">
          Workspace name
        </label>
        <input
          id="ws-name"
          name="name"
          defaultValue={name}
          required
          minLength={2}
          maxLength={60}
          disabled={!canEdit}
          className={inputClass}
        />
        {!canEdit ? (
          <p className="text-xs text-[var(--muted)]">Only admins can rename the workspace.</p>
        ) : null}
      </div>
      <FormMessage state={state} />
      {canEdit ? (
        <div>
          <button type="submit" disabled={pending} className={primaryButtonClass}>
            {pending ? "Saving…" : "Save name"}
          </button>
        </div>
      ) : null}
    </form>
  );
}
