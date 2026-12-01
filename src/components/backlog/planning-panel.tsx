"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import { createSprintAction } from "@/lib/actions/ticket-actions";

function useResettingAction(
  action: (payload: FormData) => void,
  success: string | undefined,
) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (success) ref.current?.reset();
  }, [success]);
  return {
    ref,
    onSubmit: (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => action(data));
    },
  };
}

/** Quick way to create a sprint without leaving the backlog (the Board has the full form). */
export function PlanningPanel({ workspaceSlug }: { workspaceSlug: string }) {
  const [sprintState, sprintAction, sprintPending] = useActionState(createSprintAction, null);
  const sprintForm = useResettingAction(sprintAction, sprintState?.success);

  return (
    <div>
      <form {...sprintForm} className="flex flex-col gap-2">
        <input type="hidden" name="workspace_slug" value={workspaceSlug} />
        <label htmlFor="new-sprint-name" className="text-sm font-medium text-[var(--ink)]">
          New sprint
        </label>
        <div className="flex gap-2">
          <input
            id="new-sprint-name"
            name="name"
            required
            maxLength={80}
            placeholder="Sprint 1"
            className={`${inputClass} flex-1`}
          />
          <select
            name="status"
            aria-label="Sprint status"
            defaultValue="active"
            className={inputClass}
          >
            <option value="active">Active</option>
            <option value="planned">Planned</option>
          </select>
        </div>
        <FormMessage state={sprintState} />
        <div>
          <button type="submit" disabled={sprintPending} className={secondaryButtonClass}>
            {sprintPending ? "Creating…" : "Create sprint"}
          </button>
        </div>
      </form>
    </div>
  );
}
