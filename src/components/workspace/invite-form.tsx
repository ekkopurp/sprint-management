"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { createInviteAction } from "@/lib/actions/invite-actions";
import { ROLE_LABELS, WORKSPACE_ROLES } from "@/lib/rbac";
import { INVITE_TTL_DAYS } from "@/lib/workspaces/invites";
import { CopyLinkBox } from "@/components/workspace/copy-link-box";

export function InviteForm({
  workspaceSlug,
  formIdPrefix = "invite",
}: {
  workspaceSlug: string;
  /** Disambiguate field ids when the members page and the + menu modal can both mount. */
  formIdPrefix?: string;
}) {
  const [state, action, pending] = useActionState(createInviteAction, null);
  const emailId = `${formIdPrefix}-email`;
  const roleId = `${formIdPrefix}-role`;

  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="workspace_slug" value={workspaceSlug} />
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor={emailId} className="text-sm font-medium text-[var(--ink)]">
            Email address
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            required
            placeholder="teammate@company.com"
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={roleId} className="text-sm font-medium text-[var(--ink)]">
            Role
          </label>
          <select id={roleId} name="role" defaultValue="edit" className={inputClass}>
            {WORKSPACE_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Creating…" : "Create invite link"}
        </button>
      </form>

      <FormMessage state={state} />

      {state?.inviteLink ? (
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="mb-2 text-sm text-[var(--ink)]">
            Send this link to <strong>{state.inviteEmail}</strong>. It works once,
            only for that email address, and expires in {INVITE_TTL_DAYS} days.
            You will not be able to see it again — create a new link if you lose it.
          </p>
          <CopyLinkBox link={state.inviteLink} />
        </div>
      ) : null}
    </div>
  );
}
