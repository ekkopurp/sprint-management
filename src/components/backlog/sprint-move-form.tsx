"use client";

import { startTransition, useActionState } from "react";
import { inputClass } from "@/components/ui/styles";
import { moveTicketSprintAction } from "@/lib/actions/ticket-actions";
import type { SprintOption } from "@/types/app";

/** Dropdown that moves a ticket into a sprint (or back to the backlog) as soon as it changes. */
export function SprintMoveForm({
  workspaceSlug,
  ticketId,
  ticketNumber,
  currentSprintId,
  sprints,
}: {
  workspaceSlug: string;
  ticketId: string;
  ticketNumber: number;
  currentSprintId: string | null;
  sprints: SprintOption[];
}) {
  const [state, action, pending] = useActionState(moveTicketSprintAction, null);
  const choices = sprints.filter(
    (s) => s.status !== "completed" || s.id === currentSprintId,
  );

  return (
    <div className="flex flex-col gap-1">
      <select
        aria-label={`Sprint for ticket #${ticketNumber}`}
        value={currentSprintId ?? ""}
        disabled={pending}
        className={`${inputClass} w-full min-w-0 max-w-[11rem] py-1`}
        onChange={(event) => {
          const data = new FormData();
          data.set("workspace_slug", workspaceSlug);
          data.set("ticket_id", ticketId);
          data.set("sprint_id", event.target.value);
          startTransition(() => action(data));
        }}
      >
        <option value="">Backlog</option>
        {choices.map((sprint) => (
          <option key={sprint.id} value={sprint.id}>
            {sprint.name} ({sprint.status})
          </option>
        ))}
      </select>
      {state?.error ? (
        <p role="alert" className="max-w-[11rem] text-xs text-red-700">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
