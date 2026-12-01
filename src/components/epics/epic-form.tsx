"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { createEpicWithDetailsAction, updateEpicAction } from "@/lib/actions/epic-actions";
import { EPIC_COLORS, EPIC_DESCRIPTION_MAX } from "@/lib/epics/rules";
import { memberLabel } from "@/lib/format";
import { NAME_MAX } from "@/lib/tickets/validate";
import type { EpicRecord, MemberRow } from "@/types/app";

const labelClass = "text-sm font-medium text-[var(--ink)]";

export function EpicForm({
  mode,
  workspaceSlug,
  members,
  epic,
}: {
  mode: "create" | "edit";
  workspaceSlug: string;
  members: MemberRow[];
  epic?: EpicRecord;
}) {
  const [state, action, pending] = useActionState(
    mode === "create" ? createEpicWithDetailsAction : updateEpicAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const id = (name: string) => `epic-${mode}-${name}`;

  useEffect(() => {
    if (mode === "create" && state?.success) formRef.current?.reset();
  }, [mode, state]);

  const ownerIsMember = !epic?.owner_id || members.some((m) => m.user_id === epic.owner_id);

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
      {epic ? <input type="hidden" name="epic_id" value={epic.id} /> : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("title")} className={labelClass}>
          Epic name
        </label>
        <input
          id={id("title")}
          name="title"
          required
          maxLength={NAME_MAX}
          defaultValue={epic?.title ?? ""}
          placeholder="Checkout redesign"
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("description")} className={labelClass}>
          Description <span className="font-normal text-[var(--muted)]">(optional)</span>
        </label>
        <textarea
          id={id("description")}
          name="description"
          rows={3}
          maxLength={EPIC_DESCRIPTION_MAX}
          defaultValue={epic?.description ?? ""}
          placeholder="What is this body of work trying to achieve?"
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("owner")} className={labelClass}>
            Owner <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <select
            id={id("owner")}
            name="owner_id"
            defaultValue={epic?.owner_id ?? ""}
            className={inputClass}
          >
            <option value="">No owner</option>
            {!ownerIsMember && epic?.owner_id ? (
              <option value={epic.owner_id}>Former member (kept)</option>
            ) : null}
            {members.map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {memberLabel(member)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("target")} className={labelClass}>
            Target date <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <input
            id={id("target")}
            name="target_date"
            type="date"
            defaultValue={epic?.target_date ?? ""}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("color")} className={labelClass}>
            Colour <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <select
            id={id("color")}
            name="color"
            defaultValue={epic?.color ?? ""}
            className={inputClass}
          >
            <option value="">No colour</option>
            {EPIC_COLORS.map((color) => (
              <option key={color.value} value={color.value}>
                {color.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <FormMessage state={state} />
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Saving…" : mode === "create" ? "Create epic" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
