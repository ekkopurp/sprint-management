"use client";

import { useActionState } from "react";
import { secondaryButtonClass } from "@/components/ui/styles";
import { detachTicketAction } from "@/lib/actions/epic-actions";

export function DetachTicketButton({
  workspaceSlug,
  epicId,
  ticketId,
  ticketNumber,
}: {
  workspaceSlug: string;
  epicId: string;
  ticketId: string;
  ticketNumber: number;
}) {
  const [state, action, pending] = useActionState(detachTicketAction, null);

  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="epic_id" value={epicId} />
      <input type="hidden" name="ticket_id" value={ticketId} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Remove ticket #${ticketNumber} from this epic`}
        className={`${secondaryButtonClass} px-2 py-1 text-xs`}
      >
        {pending ? "…" : "Remove"}
      </button>
      {state?.error ? (
        <p role="alert" className="max-w-[11rem] text-xs text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
