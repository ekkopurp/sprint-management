"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { addStageAction } from "@/lib/actions/stage-actions";
import { STAGE_NAME_MAX } from "@/lib/stages/rules";

export function AddStageForm({ workspaceSlug }: { workspaceSlug: string }) {
  const [state, action, pending] = useActionState(addStageAction, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.success) formRef.current?.reset();
  }, [state]);

  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-stage-name" className="text-sm font-medium text-[var(--ink)]">
            New stage
          </label>
          <input
            id="new-stage-name"
            name="name"
            required
            maxLength={STAGE_NAME_MAX}
            placeholder="Blocked"
            className={`${inputClass} w-56`}
          />
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-sm text-[var(--ink)]">
          <input type="checkbox" name="is_done" />
          Counts as finished
        </label>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Adding…" : "Add stage"}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
