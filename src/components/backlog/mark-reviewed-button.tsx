"use client";

import { useActionState } from "react";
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
    <form action={action} className="flex flex-col items-end gap-2">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="ticket_id" value={ticketId} />
      <button type="submit" className={secondaryButtonClass} disabled={pending}>
        {pending ? "Saving…" : "Mark reviewed"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}
