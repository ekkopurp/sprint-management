"use client";

import { useActionState } from "react";
import { secondaryButtonClass } from "@/components/ui/styles";
import { archiveTicketAction, restoreTicketAction } from "@/lib/actions/ticket-actions";

export function ArchiveTicketButton({
  workspaceSlug,
  ticketId,
  archived,
  className = "",
}: {
  workspaceSlug: string;
  ticketId: string;
  archived: boolean;
  className?: string;
}) {
  const [state, action, pending] = useActionState(
    archived ? restoreTicketAction : archiveTicketAction,
    null,
  );

  return (
    <form action={action} className={`flex flex-col gap-1 ${className}`}>
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="ticket_id" value={ticketId} />
      <button
        type="submit"
        disabled={pending}
        className={`${secondaryButtonClass} px-2 py-1 text-xs`}
      >
        {pending ? "…" : archived ? "Restore" : "Archive"}
      </button>
      {state?.error ? (
        <p role="alert" className="max-w-[11rem] text-xs text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
