"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { startSprintAction } from "@/lib/actions/sprint-actions";

export function StartSprintButton({
  workspaceSlug,
  sprintId,
  label = "Start sprint",
  variant = "primary",
}: {
  workspaceSlug: string;
  sprintId: string;
  /** Button text while idle (pending still shows “Starting…”). */
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const [state, action, pending] = useActionState(startSprintAction, null);
  const buttonClass = variant === "secondary" ? secondaryButtonClass : primaryButtonClass;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="sprint_id" value={sprintId} />
      <div>
        <button type="submit" disabled={pending} className={`${buttonClass} px-2.5 py-1.5`}>
          {pending ? "Starting…" : label}
        </button>
      </div>
      {state?.error ? <FormMessage state={state} /> : null}
    </form>
  );
}
