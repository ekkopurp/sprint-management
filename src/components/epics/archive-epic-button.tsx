"use client";

import { useActionState } from "react";
import { secondaryButtonClass } from "@/components/ui/styles";
import { archiveEpicAction, restoreEpicAction } from "@/lib/actions/epic-actions";

export function ArchiveEpicButton({
  workspaceSlug,
  epicId,
  archived,
}: {
  workspaceSlug: string;
  epicId: string;
  archived: boolean;
}) {
  const [state, action, pending] = useActionState(
    archived ? restoreEpicAction : archiveEpicAction,
    null,
  );

  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="epic_id" value={epicId} />
      <button
        type="submit"
        disabled={pending}
        className={`${secondaryButtonClass} px-2 py-1 text-xs`}
      >
        {pending ? "…" : archived ? "Restore epic" : "Archive epic"}
      </button>
      {state?.error ? (
        <p role="alert" className="max-w-[14rem] text-xs text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
