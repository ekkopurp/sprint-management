import { ROLE_LABELS, WORKSPACE_ROLES } from "@/lib/rbac";
import type { WorkspaceRole } from "@/types/database";

export const DIRECTORY_FILTERS = ["all", "super-admins", "no-access"] as const;

export type DirectoryFilter = (typeof DIRECTORY_FILTERS)[number];

export const DIRECTORY_FILTER_LABELS: Record<DirectoryFilter, string> = {
  all: "All",
  "super-admins": "Super Admins",
  "no-access": "No workspace access",
};

type DirectoryPerson = {
  email: string;
  display_name: string | null;
  is_super_admin: boolean;
  memberships: readonly { workspace_name: string }[];
};

/** Plain-language count of workspaces and the permissions in them. */
export function accessSummary(
  memberships: readonly { role: WorkspaceRole }[],
): string {
  if (memberships.length === 0) return "No workspace access";

  const counts: Record<WorkspaceRole, number> = { admin: 0, edit: 0, view: 0 };
  for (const membership of memberships) counts[membership.role] += 1;

  const parts = WORKSPACE_ROLES.filter((role) => counts[role] > 0).map((role) =>
    counts[role] === 1 ? ROLE_LABELS[role] : `${ROLE_LABELS[role]} in ${counts[role]}`,
  );
  const workspaceLabel =
    memberships.length === 1 ? "1 workspace" : `${memberships.length} workspaces`;
  return `${workspaceLabel} · ${parts.join(", ")}`;
}

/** Workspaces this person is not already a member of. */
export function workspacesAvailableToGrant<T extends { id: string }>(
  workspaces: readonly T[],
  memberships: readonly { workspace_id: string }[],
): T[] {
  const taken = new Set(memberships.map((membership) => membership.workspace_id));
  return workspaces.filter((workspace) => !taken.has(workspace.id));
}

/**
 * Search matches name, email, or a workspace name. The filter narrows to
 * Super Admins or people with no workspace membership.
 */
export function filterDirectoryUsers<T extends DirectoryPerson>(
  users: readonly T[],
  query: string,
  filter: DirectoryFilter,
): T[] {
  const needle = query.trim().toLowerCase();
  return users.filter((user) => {
    if (filter === "super-admins" && !user.is_super_admin) return false;
    if (filter === "no-access" && user.memberships.length > 0) return false;
    if (!needle) return true;
    const haystack = [
      user.email,
      user.display_name ?? "",
      ...user.memberships.map((membership) => membership.workspace_name),
    ]
      .join("\n")
      .toLowerCase();
    return haystack.includes(needle);
  });
}
