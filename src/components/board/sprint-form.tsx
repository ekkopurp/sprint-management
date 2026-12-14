"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import {
  createSprintWithDetailsAction,
  updateSprintAction,
} from "@/lib/actions/sprint-actions";
import { SPRINT_GOAL_MAX } from "@/lib/sprints/rules";
import { NAME_MAX } from "@/lib/tickets/validate";
import type { SprintRecord } from "@/types/app";

const labelClass = "text-sm font-medium text-[var(--ink)]";

export function SprintForm({
  mode,
  workspaceSlug,
  sprint,
  onSaved,
}: {
  mode: "create" | "edit";
  workspaceSlug: string;
  sprint?: SprintRecord;
  /** Called after a successful save, so a dialog can close. */
  onSaved?: () => void;
}) {
  const [state, action, pending] = useActionState(
    mode === "create" ? createSprintWithDetailsAction : updateSprintAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const id = (name: string) => `sprint-${mode}-${sprint?.id ?? "new"}-${name}`;

  useEffect(() => {
    if (!state?.success) return;
    if (onSaved) {
      onSaved();
      return;
    }
    if (mode === "create") formRef.current?.reset();
  }, [mode, state, onSaved]);

  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      {sprint ? <input type="hidden" name="sprint_id" value={sprint.id} /> : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("name")} className={labelClass}>
          Sprint name
        </label>
        <input
          id={id("name")}
          name="name"
          required
          maxLength={NAME_MAX}
          defaultValue={sprint?.name ?? ""}
          placeholder="Sprint 12"
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("goal")} className={labelClass}>
          Goal <span className="font-normal text-[var(--muted)]">(optional)</span>
        </label>
        <textarea
          id={id("goal")}
          name="goal"
          rows={2}
          maxLength={SPRINT_GOAL_MAX}
          defaultValue={sprint?.goal ?? ""}
          placeholder="What should be true when this sprint ends?"
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("starts")} className={labelClass}>
            Start date <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <input
            id={id("starts")}
            name="starts_on"
            type="date"
            defaultValue={sprint?.starts_on ?? ""}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("ends")} className={labelClass}>
            End date <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <input
            id={id("ends")}
            name="ends_on"
            type="date"
            defaultValue={sprint?.ends_on ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      {mode === "create" ? (
        <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
          <input type="checkbox" name="start_now" />
          Start the sprint right away (otherwise it stays planned until you press Start)
        </label>
      ) : null}

      <FormMessage state={state} />
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Saving…" : mode === "create" ? "Create sprint" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
