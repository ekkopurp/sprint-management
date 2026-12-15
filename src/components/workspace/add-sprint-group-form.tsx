"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { addSprintGroupAction } from "@/lib/actions/sprint-group-actions";
import { SPRINT_GROUP_NAME_MAX } from "@/lib/sprint-groups/rules";

export function AddSprintGroupForm({ workspaceSlug }: { workspaceSlug: string }) {
  const [state, action, pending] = useActionState(addSprintGroupAction, null);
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
          <label htmlFor="new-sprint-group-name" className="text-sm font-medium text-[var(--ink)]">
            New sprint group
          </label>
          <input
            id="new-sprint-group-name"
            name="name"
            required
            maxLength={SPRINT_GROUP_NAME_MAX}
            placeholder="Platform"
            className={`${inputClass} w-56`}
          />
        </div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Adding…" : "Add group"}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
