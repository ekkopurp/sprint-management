"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import {
  dangerButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import {
  addEmailToWorkspacesAction,
  addUserToWorkspacesAction,
  removeUserFromWorkspacesAction,
  setSuperAdminAction,
  updateUserWorkspaceRoleAction,
} from "@/lib/actions/super-admin-actions";
import { ROLE_LABELS, WORKSPACE_ROLES } from "@/lib/rbac";
import { CopyLinkBox } from "@/components/workspace/copy-link-box";
import type { UserMembershipRow } from "@/types/app";

type WorkspaceChoice = {
  id: string;
  name: string;
  archived_at: string | null;
};

function WorkspaceChecks({
  workspaces,
  name = "workspace_id",
}: {
  workspaces: WorkspaceChoice[];
  name?: string;
}) {
  if (workspaces.length === 0) {
    return <p className="text-sm text-[var(--muted)]">No workspaces to choose.</p>;
  }
  return (
    <ul className="flex max-h-64 flex-col gap-1 overflow-auto rounded-md border border-[var(--border)] p-2">
      {workspaces.map((workspace) => (
        <li key={workspace.id}>
          <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
            <input type="checkbox" name={name} value={workspace.id} />
            <span>
              {workspace.name}
              {workspace.archived_at ? " (archived)" : ""}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function RoleSelect({ id }: { id: string }) {
  return (
    <select id={id} name="role" defaultValue="edit" className={inputClass}>
      {WORKSPACE_ROLES.map((role) => (
        <option key={role} value={role}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </select>
  );
}

export function AddUserToWorkspacesForm({
  userId,
  workspaces,
}: {
  userId: string;
  workspaces: WorkspaceChoice[];
}) {
  const [state, action, pending] = useActionState(addUserToWorkspacesAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="user_id" value={userId} />
      <WorkspaceChecks workspaces={workspaces} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="add-role" className="text-sm font-medium text-[var(--ink)]">
            Role
          </label>
          <RoleSelect id="add-role" />
        </div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Saving…" : "Add to selected workspaces"}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function RemoveUserFromWorkspacesForm({
  userId,
  memberships,
}: {
  userId: string;
  memberships: UserMembershipRow[];
}) {
  const [state, action, pending] = useActionState(
    removeUserFromWorkspacesAction,
    null,
  );
  if (memberships.length === 0) {
    return (
      <p className="text-sm text-[var(--muted)]">
        This person is not a member of any workspace.
      </p>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="user_id" value={userId} />
      <ul className="flex max-h-64 flex-col gap-1 overflow-auto rounded-md border border-[var(--border)] p-2">
        {memberships.map((membership) => (
          <li key={membership.member_id}>
            <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
              <input
                type="checkbox"
                name="workspace_id"
                value={membership.workspace_id}
              />
              <span>
                {membership.workspace_name} · {ROLE_LABELS[membership.role]}
                {membership.archived_at ? " (archived)" : ""}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div>
        <button type="submit" disabled={pending} className={dangerButtonClass}>
          {pending ? "Removing…" : "Remove from selected workspaces"}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function MembershipRoleForm({ membership }: { membership: UserMembershipRow }) {
  const [state, action, pending] = useActionState(
    updateUserWorkspaceRoleAction,
    null,
  );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="member_id" value={membership.member_id} />
      <select
        name="role"
        defaultValue={membership.role}
        aria-label={`Role in ${membership.workspace_name}`}
        className={inputClass}
      >
        {WORKSPACE_ROLES.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABELS[role]}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className={secondaryButtonClass}>
        {pending ? "Saving…" : "Save role"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}

export function SuperAdminToggle({
  userId,
  enabled,
}: {
  userId: string;
  enabled: boolean;
}) {
  const [state, action, pending] = useActionState(setSuperAdminAction, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending}
        className={enabled ? dangerButtonClass : secondaryButtonClass}
      >
        {pending
          ? "Saving…"
          : enabled
            ? "Remove Super Admin access"
            : "Make Super Admin"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}

export function AddEmailToWorkspacesForm({
  workspaces,
}: {
  workspaces: WorkspaceChoice[];
}) {
  const [state, action, pending] = useActionState(
    addEmailToWorkspacesAction,
    null,
  );
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="admin-email" className="text-sm font-medium text-[var(--ink)]">
          Email address
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          required
          className={inputClass}
        />
      </div>
      <WorkspaceChecks workspaces={workspaces} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email-role" className="text-sm font-medium text-[var(--ink)]">
            Role
          </label>
          <RoleSelect id="email-role" />
        </div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Saving…" : "Add to selected workspaces"}
        </button>
      </div>
      <FormMessage state={state} />
      {state?.inviteLinks?.length ? (
        <div className="flex flex-col gap-2">
          {state.inviteLinks.map((link) => (
            <CopyLinkBox key={link} link={link} />
          ))}
        </div>
      ) : null}
    </form>
  );
}
