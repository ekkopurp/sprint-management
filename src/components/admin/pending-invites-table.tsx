"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { dangerButtonClass } from "@/components/ui/styles";
import { revokeInviteAsSuperAdminAction } from "@/lib/actions/super-admin-actions";
import { ROLE_LABELS } from "@/lib/rbac";
import { effectiveInviteStatus } from "@/lib/workspaces/invites";
import type { AdminPendingInvite } from "@/types/app";

export function PendingInvitesTable({ invites }: { invites: AdminPendingInvite[] }) {
  if (invites.length === 0) {
    return <p className="mt-2 text-sm text-[var(--muted)]">No pending invites.</p>;
  }

  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-[var(--border)]">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">
          Pending invites for people who may not have an account yet.
        </caption>
        <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-xs uppercase tracking-wide text-[var(--muted)]">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Email</th>
            <th scope="col" className="px-3 py-2 font-medium">Workspace</th>
            <th scope="col" className="px-3 py-2 font-medium">Permission</th>
            <th scope="col" className="px-3 py-2 font-medium">Status</th>
            <th scope="col" className="px-3 py-2 font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {invites.map((invite) => (
            <InviteRow key={invite.id} invite={invite} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InviteRow({ invite }: { invite: AdminPendingInvite }) {
  const [state, action, pending] = useActionState(revokeInviteAsSuperAdminAction, null);
  const expired = effectiveInviteStatus({ status: "pending", expires_at: invite.expires_at }) === "expired";
  return (
    <tr className="align-top">
      <td className="px-3 py-2">{invite.email}</td>
      <td className="px-3 py-2">
        <Link
          href={`/w/${invite.workspace_slug}`}
          className="font-medium text-[var(--ink)] hover:underline"
        >
          {invite.workspace_name}
        </Link>
        {invite.archived_at ? (
          <span className="ml-2 text-xs text-[var(--muted)]">Archived</span>
        ) : null}
      </td>
      <td className="px-3 py-2">{ROLE_LABELS[invite.role]}</td>
      <td className="px-3 py-2">
        {expired ? (
          <span className="font-medium text-amber-700">Expired</span>
        ) : (
          <span className="text-[var(--muted)]">
            Expires {new Date(invite.expires_at).toLocaleDateString()}
          </span>
        )}
      </td>
      <td className="px-3 py-2">
        <form action={action} className="flex flex-col gap-1">
          <input type="hidden" name="invite_id" value={invite.id} />
          <button
            type="submit"
            disabled={pending}
            className={`${dangerButtonClass} px-2 py-1`}
          >
            {pending ? "Cancelling…" : "Cancel invite"}
          </button>
          <FormMessage state={state} />
        </form>
      </td>
    </tr>
  );
}
