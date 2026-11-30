"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { dangerButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import {
  regenerateInviteAction,
  revokeInviteAction,
} from "@/lib/actions/invite-actions";
import { CopyLinkBox } from "@/components/workspace/copy-link-box";
import { ROLE_LABELS } from "@/lib/rbac";
import { effectiveInviteStatus } from "@/lib/workspaces/invites";
import type { PendingInviteRow } from "@/types/app";

export function PendingInviteRowItem({
  workspaceSlug,
  invite,
}: {
  workspaceSlug: string;
  invite: PendingInviteRow;
}) {
  const [newState, newAction, newPending] = useActionState(
    regenerateInviteAction,
    null,
  );
  const [revokeState, revokeAction, revokePending] = useActionState(
    revokeInviteAction,
    null,
  );
  const expired = effectiveInviteStatus(invite) === "expired";

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-[var(--ink)]">{invite.email}</p>
          <p className="text-xs text-[var(--muted)]">
            {ROLE_LABELS[invite.role]} ·{" "}
            {expired ? (
              <span className="font-medium text-amber-700">Expired</span>
            ) : (
              <>Expires {new Date(invite.expires_at).toLocaleDateString()}</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={newAction}>
            <input type="hidden" name="workspace_slug" value={workspaceSlug} />
            <input type="hidden" name="invite_id" value={invite.id} />
            <button type="submit" disabled={newPending} className={secondaryButtonClass}>
              {newPending ? "Creating…" : "New link"}
            </button>
          </form>
          <form action={revokeAction}>
            <input type="hidden" name="workspace_slug" value={workspaceSlug} />
            <input type="hidden" name="invite_id" value={invite.id} />
            <button type="submit" disabled={revokePending} className={dangerButtonClass}>
              {revokePending ? "Cancelling…" : "Cancel invite"}
            </button>
          </form>
        </div>
      </div>
      <FormMessage state={revokeState} />
      <FormMessage state={newState} />
      {newState?.inviteLink ? <CopyLinkBox link={newState.inviteLink} /> : null}
    </li>
  );
}
