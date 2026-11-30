"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { primaryButtonClass } from "@/components/ui/styles";
import { acceptInviteAction } from "@/lib/actions/invite-actions";

export function AcceptInviteForm({
  token,
  inviteId,
  label = "Accept invite",
}: {
  token?: string;
  inviteId?: string;
  label?: string;
}) {
  const [state, action, pending] = useActionState(acceptInviteAction, null);

  return (
    <form action={action} className="flex flex-col gap-2">
      {token ? <input type="hidden" name="token" value={token} /> : null}
      {inviteId ? <input type="hidden" name="invite_id" value={inviteId} /> : null}
      <FormMessage state={state} />
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Joining…" : label}
        </button>
      </div>
    </form>
  );
}
