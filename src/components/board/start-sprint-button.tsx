"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { primaryButtonClass } from "@/components/ui/styles";
import { startSprintAction } from "@/lib/actions/sprint-actions";

export function StartSprintButton({
  workspaceSlug,
  sprintId,
}: {
  workspaceSlug: string;
  sprintId: string;
}) {
  const [state, action, pending] = useActionState(startSprintAction, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="sprint_id" value={sprintId} />
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Starting…" : "Start sprint"}
        </button>
      </div>
      {state?.error ? <FormMessage state={state} /> : null}
    </form>
  );
}
