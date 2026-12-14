"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { dangerButtonClass, inputClass } from "@/components/ui/styles";
import { deleteWorkspaceAction } from "@/lib/actions/workspace-actions";

export function DeleteWorkspaceForm({
  workspaceSlug,
  workspaceName,
  returnTo = "/home",
}: {
  workspaceSlug: string;
  workspaceName: string;
  returnTo?: "/home" | "/admin/workspaces";
}) {
  const [state, action, pending] = useActionState(deleteWorkspaceAction, null);

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (
          !window.confirm(
            `Delete "${workspaceName}" permanently? Tickets, sprints, epics, and memberships in this workspace will be removed.`,
          )
        ) {
          e.preventDefault();
        }
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="return_to" value={returnTo} />
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`confirm-delete-${workspaceSlug}`}
          className="text-sm font-medium text-[var(--ink)]"
        >
          Type {workspaceName} to confirm
        </label>
        <input
          id={`confirm-delete-${workspaceSlug}`}
          name="confirm_name"
          type="text"
          required
          autoComplete="off"
          className={inputClass}
        />
      </div>
      <FormMessage state={state} />
      <div>
        <button type="submit" disabled={pending} className={dangerButtonClass}>
          {pending ? "Deleting…" : "Delete workspace"}
        </button>
      </div>
    </form>
  );
}
