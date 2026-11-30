"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { createWorkspaceAction } from "@/lib/actions/workspace-actions";

export function CreateWorkspaceForm() {
  const [state, action, pending] = useActionState(createWorkspaceAction, null);

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="name" className="text-sm font-medium text-[var(--ink)]">
          Workspace name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={60}
          placeholder="e.g. Product & Engineering"
          className={inputClass}
        />
        <p className="text-xs text-[var(--muted)]">
          You become the admin. The seven default board stages are added
          automatically.
        </p>
      </div>
      <FormMessage state={state} />
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Creating…" : "Create workspace"}
        </button>
      </div>
    </form>
  );
}
