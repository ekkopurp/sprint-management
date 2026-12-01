"use client";

import { startTransition, useActionState } from "react";
import { secondaryButtonClass } from "@/components/ui/styles";
import { moveTicketSprintAction } from "@/lib/actions/ticket-actions";

export function AddToSprintButton({
  workspaceSlug,
  ticketId,
  ticketNumber,
  sprintId,
}: {
  workspaceSlug: string;
  ticketId: string;
  ticketNumber: number;
  sprintId: string;
}) {
  const [state, action, pending] = useActionState(moveTicketSprintAction, null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        aria-label={`Add ticket #${ticketNumber} to this sprint`}
        className={`${secondaryButtonClass} px-2 py-1 text-xs`}
        onClick={() => {
          const data = new FormData();
          data.set("workspace_slug", workspaceSlug);
          data.set("ticket_id", ticketId);
          data.set("sprint_id", sprintId);
          startTransition(() => action(data));
        }}
      >
        {pending ? "Adding…" : "Add to sprint"}
      </button>
      {state?.error ? (
        <p role="alert" className="max-w-[14rem] text-right text-xs text-red-700">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
