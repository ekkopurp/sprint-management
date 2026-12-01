"use client";

import { useActionState } from "react";
import { PriorityBadge, SizeBadge, TypeBadge } from "@/components/backlog/badges";
import { FormMessage } from "@/components/ui/form-message";
import { secondaryButtonClass } from "@/components/ui/styles";
import { attachTicketsAction } from "@/lib/actions/epic-actions";
import type { BacklogCandidate } from "@/types/app";

/** Tick tickets that have no epic yet and add them to this epic in one go. */
export function AttachTicketsForm({
  workspaceSlug,
  epicId,
  candidates,
}: {
  workspaceSlug: string;
  epicId: string;
  candidates: BacklogCandidate[];
}) {
  const [state, action, pending] = useActionState(attachTicketsAction, null);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="epic_id" value={epicId} />
      <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
        {candidates.map((ticket) => (
          <li key={ticket.id}>
            <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-[var(--surface)]">
              <input type="checkbox" name="ticket_id" value={ticket.id} className="mt-1" />
              <span className="min-w-0">
                <span className="block truncate text-sm text-[var(--ink)]">
                  <span className="mr-1 text-xs text-[var(--muted)]">#{ticket.number}</span>
                  {ticket.title}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <TypeBadge type={ticket.ticket_type} />
                  <PriorityBadge priority={ticket.priority} />
                  <SizeBadge size={ticket.size} />
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <FormMessage state={state} />
      <div>
        <button type="submit" disabled={pending} className={secondaryButtonClass}>
          {pending ? "Adding…" : "Add selected tickets"}
        </button>
      </div>
    </form>
  );
}
