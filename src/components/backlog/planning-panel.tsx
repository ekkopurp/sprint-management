"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import { createSprintWithDetailsAction } from "@/lib/actions/sprint-actions";
import { NAME_MAX } from "@/lib/tickets/validate";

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
 * Create an upcoming (planned) sprint from the Backlog page.
 * Name is free text — teams often use a date range like "2/18/27 - 3/3/27".
 */
export function PlanningPanel({ workspaceSlug }: { workspaceSlug: string }) {
  const [sprintState, sprintAction, sprintPending] = useActionState(
    createSprintWithDetailsAction,
    null,
  );
  const sprintForm = useResettingAction(sprintAction, sprintState?.success);

  return (
    <div>
      <form {...sprintForm} className="flex flex-col gap-3">
        <input type="hidden" name="workspace_slug" value={workspaceSlug} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-sprint-name" className="text-sm font-medium text-[var(--ink)]">
            Upcoming sprint name
          </label>
          <input
            id="new-sprint-name"
            name="name"
            required
            maxLength={NAME_MAX}
            placeholder="2/18/27 - 3/3/27"
            className={inputClass}
          />
          <p className="text-xs text-[var(--muted)]">
            Use any name — date ranges work well. The sprint stays on this page until you press
            Start.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-sprint-starts" className="text-sm font-medium text-[var(--ink)]">
              Start date{" "}
              <span className="font-normal text-[var(--muted)]">(optional)</span>
            </label>
            <input
              id="new-sprint-starts"
              name="starts_on"
              type="date"
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-sprint-ends" className="text-sm font-medium text-[var(--ink)]">
              End date <span className="font-normal text-[var(--muted)]">(optional)</span>
            </label>
            <input id="new-sprint-ends" name="ends_on" type="date" className={inputClass} />
          </div>
        </div>
        <input type="hidden" name="goal" value="" />
        <FormMessage state={sprintState} />
        <div>
          <button type="submit" disabled={sprintPending} className={secondaryButtonClass}>
            {sprintPending ? "Creating…" : "Create upcoming sprint"}
          </button>
        </div>
      </form>
    </div>
  );
}
