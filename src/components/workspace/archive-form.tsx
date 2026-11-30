"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { dangerButtonClass, primaryButtonClass } from "@/components/ui/styles";
import {
  archiveWorkspaceAction,
  restoreWorkspaceAction,
} from "@/lib/actions/workspace-actions";

export function ArchiveWorkspaceForm({
  workspaceSlug,
  archived,
}: {
  workspaceSlug: string;
  archived: boolean;
}) {
  const [state, action, pending] = useActionState(
    archived ? restoreWorkspaceAction : archiveWorkspaceAction,
    null,
  );

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (
          !archived &&
          !window.confirm(
            "Archive this workspace? It disappears from the workspace switcher. You can restore it later.",
          )
        ) {
          e.preventDefault();
        }
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <FormMessage state={state} />
      <div>
        <button
          type="submit"
          disabled={pending}
          className={archived ? primaryButtonClass : dangerButtonClass}
        >
          {pending
            ? "Working…"
            : archived
              ? "Restore workspace"
              : "Archive workspace"}
        </button>
      </div>
    </form>
  );
}
