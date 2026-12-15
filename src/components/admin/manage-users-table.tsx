"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import {
  dangerButtonClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import {
  DIRECTORY_FILTER_LABELS,
  DIRECTORY_FILTERS,
  accessSummary,
  filterDirectoryUsers,
  workspacesAvailableToGrant,
  type DirectoryFilter,
} from "@/lib/admin/directory";
import {
  addUserToWorkspacesAction,
  removeAllWorkspaceAccessAction,
  removeUserFromWorkspacesAction,
  setSuperAdminAction,
  updateUserWorkspaceRoleAction,
} from "@/lib/actions/super-admin-actions";
import { ROLE_LABELS, WORKSPACE_ROLES } from "@/lib/rbac";
import type { UserMembershipRow } from "@/types/app";

export type ManageUserRow = {
  id: string;
  email: string;
  display_name: string | null;
  is_super_admin: boolean;
  memberships: UserMembershipRow[];
};

type WorkspaceChoice = {
  id: string;
  name: string;
  archived_at: string | null;
};

const compactInput = `${inputClass} py-1`;
const compactSecondary = `${secondaryButtonClass} px-2 py-1`;
const compactDanger = `${dangerButtonClass} px-2 py-1`;

export function ManageUsersTable({
  users,
  workspaces,
  currentUserId,
}: {
  users: ManageUserRow[];
  workspaces: WorkspaceChoice[];
  currentUserId: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DirectoryFilter>("all");
  const visible = useMemo(
    () => filterDirectoryUsers(users, query, filter),
    [users, query, filter],
  );
  const counts: Record<DirectoryFilter, number> = {
    all: users.length,
    "super-admins": users.filter((user) => user.is_super_admin).length,
    "no-access": users.filter((user) => user.memberships.length === 0).length,
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="manage-users-search" className="text-sm font-medium text-[var(--ink)]">
            Search
          </label>
          <input
            id="manage-users-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, email, or workspace"
            className={`${inputClass} w-full min-w-0 sm:w-80`}
          />
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter people">
          {DIRECTORY_FILTERS.map((option) => {
            const selected = filter === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(option)}
                className={selected ? primaryButtonClass : secondaryButtonClass}
              >
                {DIRECTORY_FILTER_LABELS[option]} ({counts[option]})
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-sm text-[var(--muted)]">
        Showing {visible.length} of {users.length}{" "}
        {users.length === 1 ? "person" : "people"}.
      </p>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] bg-white px-4 py-8 text-center text-sm text-[var(--muted)]">
          {users.length === 0
            ? "No accounts yet. Add someone with the form above."
            : "No people match that search."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-white shadow-sm">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <caption className="sr-only">
              All accounts, the workspaces they can open, and their permission in each workspace.
            </caption>
            <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-xs uppercase tracking-wide text-[var(--muted)]">
              <tr>
                <th scope="col" className="w-[16rem] px-3 py-2 font-medium">
                  Person
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Workspaces and permissions
                </th>
                <th scope="col" className="w-[16rem] px-3 py-2 font-medium">
                  Account
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {visible.map((user) => (
                <tr key={user.id} className="align-top">
                  <td className="px-3 py-3">
                    <Link
                      href={`/admin/users/${user.id}`}
                      className="font-medium text-[var(--ink)] hover:underline"
                    >
                      {user.display_name || user.email}
                    </Link>
                    {user.id === currentUserId ? (
                      <span className="ml-2 text-xs font-normal text-[var(--muted)]">You</span>
                    ) : null}
                    {user.display_name ? (
                      <p className="truncate text-xs text-[var(--muted)]">{user.email}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {accessSummary(user.memberships)}
                    </p>
                    {user.is_super_admin ? (
                      <p className="mt-1 text-xs font-medium text-[var(--ink)]">Super Admin</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <WorkspaceAccess
                      userId={user.id}
                      memberships={user.memberships}
                      workspaces={workspaces}
                    />
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-3">
                      <SuperAdminControl
                        userId={user.id}
                        enabled={user.is_super_admin}
                      />
                      <RemoveUserControl
                        userId={user.id}
                        name={user.display_name || user.email}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function WorkspaceAccess({
  userId,
  memberships,
  workspaces,
}: {
  userId: string;
  memberships: UserMembershipRow[];
  workspaces: WorkspaceChoice[];
}) {
  const available = workspacesAvailableToGrant(workspaces, memberships);
  return (
    <div className="flex flex-col gap-3">
      {memberships.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Not in any workspace.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {memberships.map((membership) => (
            <li
              key={membership.member_id}
              className="flex flex-col gap-2 border-b border-[var(--border)] pb-2 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <Link
                  href={`/w/${membership.workspace_slug}`}
                  className="font-medium text-[var(--ink)] hover:underline"
                >
                  {membership.workspace_name}
                </Link>
                {membership.archived_at ? (
                  <span className="ml-2 text-xs text-[var(--muted)]">Archived</span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <RoleControl membership={membership} />
                <RemoveWorkspaceControl
                  userId={userId}
                  workspaceId={membership.workspace_id}
                  workspaceName={membership.workspace_name}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <GrantAccessForm
        key={available.map((workspace) => workspace.id).join("|") || "none"}
        userId={userId}
        workspaces={available}
        hasEveryWorkspace={workspaces.length > 0 && available.length === 0}
      />
    </div>
  );
}

function RoleControl({ membership }: { membership: UserMembershipRow }) {
  const [state, action, pending] = useActionState(updateUserWorkspaceRoleAction, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.error) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-1">
      <input type="hidden" name="member_id" value={membership.member_id} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`role-${membership.member_id}`}>
          Permission in {membership.workspace_name}
        </label>
        <select
          key={membership.role}
          id={`role-${membership.member_id}`}
          name="role"
          defaultValue={membership.role}
          disabled={pending}
          aria-busy={pending}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
          className={compactInput}
        >
          {WORKSPACE_ROLES.map((option) => (
            <option key={option} value={option}>
              {ROLE_LABELS[option]}
            </option>
          ))}
        </select>
        {pending ? <span className="text-xs text-[var(--muted)]">Saving…</span> : null}
      </div>
      <FormMessage state={state} />
    </form>
  );
}

function RemoveWorkspaceControl({
  userId,
  workspaceId,
  workspaceName,
}: {
  userId: string;
  workspaceId: string;
  workspaceName: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(removeUserFromWorkspacesAction, null);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Remove from ${workspaceName}`}
        className={compactDanger}
      >
        Remove
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="workspace_id" value={workspaceId} />
      <p className="text-xs text-[var(--muted)]">Remove access to {workspaceName}?</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={compactDanger}>
          {pending ? "Removing…" : "Remove access"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={compactSecondary}>
          Cancel
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

function GrantAccessForm({
  userId,
  workspaces,
  hasEveryWorkspace,
}: {
  userId: string;
  workspaces: WorkspaceChoice[];
  hasEveryWorkspace: boolean;
}) {
  const [state, action, pending] = useActionState(addUserToWorkspacesAction, null);
  if (workspaces.length === 0) {
    return hasEveryWorkspace ? (
      <p className="text-xs text-[var(--muted)]">Has access to every workspace.</p>
    ) : null;
  }
  const workspaceFieldId = `grant-workspace-${userId}`;
  const roleFieldId = `grant-role-${userId}`;
  return (
    <form action={action} className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
      <input type="hidden" name="user_id" value={userId} />
      <p className="text-xs font-medium text-[var(--ink)]">Grant access</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={workspaceFieldId} className="text-xs text-[var(--muted)]">
            Workspace
          </label>
          <select id={workspaceFieldId} name="workspace_id" required className={compactInput}>
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
                {workspace.archived_at ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={roleFieldId} className="text-xs text-[var(--muted)]">
            Permission
          </label>
          <select id={roleFieldId} name="role" defaultValue="edit" className={compactInput}>
            {WORKSPACE_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={pending} className={compactSecondary}>
          {pending ? "Saving…" : "Grant access"}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

function SuperAdminControl({ userId, enabled }: { userId: string; enabled: boolean }) {
  const [state, action, pending] = useActionState(setSuperAdminAction, null);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending}
        className={enabled ? compactDanger : compactSecondary}
      >
        {pending
          ? "Saving…"
          : enabled
            ? "Remove Super Admin"
            : "Make Super Admin"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}

function RemoveUserControl({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(removeAllWorkspaceAccessAction, null);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={compactDanger}>
        Remove user
      </button>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="user_id" value={userId} />
      <p className="text-xs text-[var(--muted)]">
        Remove {name} from every workspace and cancel their pending invites? Their
        sign-in stays, so you can add them again. Super Admin access is unchanged.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={compactDanger}>
          {pending ? "Removing…" : "Remove from all workspaces"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={compactSecondary}
        >
          Cancel
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
