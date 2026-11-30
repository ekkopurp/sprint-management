"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import { createEpicAction, createSprintAction } from "@/lib/actions/ticket-actions";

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

/**
 * Stand-in for the sprint board (Phase 4) and epic screens (Phase 5): just enough to
 * create a sprint or an epic so tickets can be assigned to them from the backlog.
 */
export function PlanningPanel({ workspaceSlug }: { workspaceSlug: string }) {
  const [sprintState, sprintAction, sprintPending] = useActionState(createSprintAction, null);
  const [epicState, epicAction, epicPending] = useActionState(createEpicAction, null);
  const sprintForm = useResettingAction(sprintAction, sprintState?.success);
  const epicForm = useResettingAction(epicAction, epicState?.success);

  return (
    <div className="grid gap-6 sm:grid-cols-2">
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

      <form {...epicForm} className="flex flex-col gap-2">
        <input type="hidden" name="workspace_slug" value={workspaceSlug} />
        <label htmlFor="new-epic-title" className="text-sm font-medium text-[var(--ink)]">
          New epic
        </label>
        <input
          id="new-epic-title"
          name="title"
          required
          maxLength={80}
          placeholder="Checkout redesign"
          className={inputClass}
        />
        <FormMessage state={epicState} />
        <div>
          <button type="submit" disabled={epicPending} className={secondaryButtonClass}>
            {epicPending ? "Creating…" : "Create epic"}
          </button>
        </div>
      </form>
    </div>
  );
}
