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
  density = "default",
}: {
  workspaceSlug: string;
  sprintId: string;
  /** Button text while idle (pending still shows “Starting…”). */
  label?: string;
  variant?: "primary" | "secondary";
  /** `compact` matches the header CTA buttons (same height as the + control). */
  density?: "default" | "compact";
}) {
  const [state, action, pending] = useActionState(startSprintAction, null);
  const buttonClass = variant === "secondary" ? secondaryButtonClass : primaryButtonClass;
  const compact = density === "compact";
  return (
    <form action={action} className={compact ? "inline-flex flex-col items-end gap-1" : "flex flex-col gap-2"}>
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="sprint_id" value={sprintId} />
      <button
        type="submit"
        disabled={pending}
        className={
          compact ? `${buttonClass} h-8 px-2.5 py-0 text-xs leading-none` : `${buttonClass} px-2.5 py-1.5`
        }
      >
        {pending ? "Starting…" : label}
      </button>
      {state?.error ? (
        compact ? (
          <p role="alert" className="max-w-[14rem] text-right text-xs text-red-700">
            {state.error}
          </p>
        ) : (
          <FormMessage state={state} />
        )
      ) : null}
    </form>
  );
}
