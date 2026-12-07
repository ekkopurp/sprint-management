"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { createSprintWithDetailsAction } from "@/lib/actions/sprint-actions";
import { NAME_MAX } from "@/lib/tickets/validate";

/**
 * Create an upcoming (planned) sprint.
 * `variant="modal"` shows Save and Close / Save and Add Another.
 */
export function SprintCreateForm({
  workspaceSlug,
  variant = "page",
  onRequestClose,
  formIdPrefix = "new-sprint",
}: {
  workspaceSlug: string;
  variant?: "page" | "modal";
  onRequestClose?: () => void;
  formIdPrefix?: string;
}) {
  const [state, action, pending] = useActionState(createSprintWithDetailsAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const saveModeRef = useRef<"close" | "another">("close");

  useEffect(() => {
    if (!state?.success) return;
    if (variant === "modal" && saveModeRef.current === "close") {
      onRequestClose?.();
      return;
    }
    formRef.current?.reset();
  }, [state, variant, onRequestClose]);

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
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${formIdPrefix}-name`}
          className="text-sm font-medium text-[var(--ink)]"
        >
          Upcoming sprint name
        </label>
        <input
          id={`${formIdPrefix}-name`}
          name="name"
          required
          maxLength={NAME_MAX}
          placeholder="2/18/27 - 3/3/27"
          className={inputClass}
        />
        <p className="text-xs text-[var(--muted)]">
          Use any name — date ranges work well. The sprint stays on Backlog until you press Start.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`${formIdPrefix}-starts`}
            className="text-sm font-medium text-[var(--ink)]"
          >
            Start date <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <input
            id={`${formIdPrefix}-starts`}
            name="starts_on"
            type="date"
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`${formIdPrefix}-ends`}
            className="text-sm font-medium text-[var(--ink)]"
          >
            End date <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <input
            id={`${formIdPrefix}-ends`}
            name="ends_on"
            type="date"
            className={inputClass}
          />
        </div>
      </div>
      <input type="hidden" name="goal" value="" />
      <FormMessage state={state} />
      {variant === "modal" ? (
        <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
          <button
            type="submit"
            disabled={pending}
            className={primaryButtonClass}
            onClick={() => {
              saveModeRef.current = "close";
            }}
          >
            {pending ? "Saving…" : "Save and Close"}
          </button>
          <button
            type="submit"
            disabled={pending}
            className={secondaryButtonClass}
            onClick={() => {
              saveModeRef.current = "another";
            }}
          >
            {pending ? "Saving…" : "Save and Add Another"}
          </button>
        </div>
      ) : (
        <div>
          <button type="submit" disabled={pending} className={secondaryButtonClass}>
            {pending ? "Creating…" : "Create upcoming sprint"}
          </button>
        </div>
      )}
    </form>
  );
}
