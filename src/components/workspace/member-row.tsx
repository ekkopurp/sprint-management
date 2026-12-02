"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import {
  dangerButtonClass,
  inputClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import { AvatarChip } from "@/components/ui/avatar-chip";
import {
  removeMemberAction,
  updateMemberRoleAction,
} from "@/lib/actions/member-actions";
import { ROLE_LABELS, WORKSPACE_ROLES } from "@/lib/rbac";
import type { MemberRow } from "@/types/app";

export function MemberRowItem({
  workspaceSlug,
  member,
  isSelf,
  canManage,
}: {
  workspaceSlug: string;
  member: MemberRow;
  isSelf: boolean;
  canManage: boolean;
}) {
  const [roleState, roleAction, rolePending] = useActionState(
    updateMemberRoleAction,
    null,
  );
  const [removeState, removeAction, removePending] = useActionState(
    removeMemberAction,
    null,
  );

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <AvatarChip person={member} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--ink)]">
              {member.display_name || member.email}
              {isSelf ? (
                <span className="ml-2 text-xs font-normal text-[var(--muted)]">(you)</span>
              ) : null}
            </p>
            {member.display_name ? (
              <p className="truncate text-xs text-[var(--muted)]">{member.email}</p>
            ) : null}
          </div>
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <form action={roleAction} className="flex items-center gap-2">
              <input type="hidden" name="workspace_slug" value={workspaceSlug} />
              <input type="hidden" name="member_id" value={member.id} />
              <select
                name="role"
                defaultValue={member.role}
                aria-label={`Role for ${member.email}`}
                className={inputClass}
              >
                {WORKSPACE_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              <button type="submit" disabled={rolePending} className={secondaryButtonClass}>
                {rolePending ? "Saving…" : "Save role"}
              </button>
            </form>
            <form
              action={removeAction}
              onSubmit={(e) => {
                if (!window.confirm(`Remove ${member.email} from this workspace?`)) {
                  e.preventDefault();
                }
              }}
            >
              <input type="hidden" name="workspace_slug" value={workspaceSlug} />
              <input type="hidden" name="member_id" value={member.id} />
              <button type="submit" disabled={removePending} className={dangerButtonClass}>
                {removePending ? "Removing…" : "Remove"}
              </button>
            </form>
          </div>
        ) : (
          <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--ink)]">
            {ROLE_LABELS[member.role]}
          </span>
        )}
      </div>
      <FormMessage state={roleState} />
      <FormMessage state={removeState} />
    </li>
  );
}
