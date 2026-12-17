"use client";

import { useActionState } from "react";
import { ArchiveTicketButton } from "@/components/backlog/archive-ticket-button";
import { FormMessage } from "@/components/ui/form-message";
import { secondaryButtonClass } from "@/components/ui/styles";
import { markTicketReviewedAction } from "@/lib/actions/intake-actions";

export function MarkReviewedButton({
  workspaceSlug,
  ticketId,
}: {
  workspaceSlug: string;
  ticketId: string;
}) {
  const [state, action, pending] = useActionState(markTicketReviewedAction, null);
  return (
    <form action={action} className="contents">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="ticket_id" value={ticketId} />
      <button
        type="submit"
        className={`${secondaryButtonClass} col-start-1 row-start-1`}
        disabled={pending}
      >
        {pending ? "Saving…" : "Mark reviewed"}
      </button>
      {state ? (
        <div className="col-span-2 col-start-1 row-start-2 min-w-0">
          <FormMessage state={state} />
        </div>
      ) : null}
    </form>
  );
}

/** Mark reviewed and Archive share one row. The confirmation spans both buttons. */
export function TicketActionRow({
  workspaceSlug,
  ticketId,
  archived,
  showReview,
  className = "",
}: {
  workspaceSlug: string;
  ticketId: string;
  archived: boolean;
  showReview: boolean;
  className?: string;
}) {
  return (
    <div
      className={`grid w-max shrink-0 grid-cols-[auto_auto] items-center gap-x-2 gap-y-2 ${className}`}
    >
      {showReview ? (
        <MarkReviewedButton workspaceSlug={workspaceSlug} ticketId={ticketId} />
      ) : null}
      <ArchiveTicketButton
        className="col-start-2 row-start-1"
        workspaceSlug={workspaceSlug}
        ticketId={ticketId}
        archived={archived}
      />
    </div>
  );
}
