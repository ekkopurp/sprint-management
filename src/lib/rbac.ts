/** Workspace RBAC helpers (app-layer mirror of RLS). Comments: view+ can post. */

export type WorkspaceRole = "admin" | "edit" | "view";

const ROLE_RANK: Record<WorkspaceRole, number> = {
  view: 1,
  edit: 2,
  admin: 3,
};

export function roleAtLeast(
  role: WorkspaceRole | null | undefined,
  minimum: WorkspaceRole,
): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export function canEditTickets(role: WorkspaceRole | null | undefined): boolean {
  return roleAtLeast(role, "edit");
}

/** Locked: view role can post comments. */
export function canComment(role: WorkspaceRole | null | undefined): boolean {
  return roleAtLeast(role, "view");
}

export function canAdmin(role: WorkspaceRole | null | undefined): boolean {
  return roleAtLeast(role, "admin");
}

export const WORKSPACE_ROLES: readonly WorkspaceRole[] = [
  "admin",
  "edit",
  "view",
];

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  admin: "Admin",
  edit: "Edit",
  view: "View",
};

export function isWorkspaceRole(value: unknown): value is WorkspaceRole {
  return (
    typeof value === "string" &&
    (WORKSPACE_ROLES as readonly string[]).includes(value)
  );
}

/** Admin-only: invites, role changes, removing members, archive/restore, rename. */
export function canManageMembers(
  role: WorkspaceRole | null | undefined,
): boolean {
  return canAdmin(role);
}

export function canArchiveWorkspace(
  role: WorkspaceRole | null | undefined,
): boolean {
  return canAdmin(role);
}

/**
 * Workspace creation: Super Admins always; otherwise an Admin of at least one
 * workspace, or a signed-in person who does not belong to any workspace yet.
 */
export function canCreateWorkspace(input: {
  isSuperAdmin: boolean;
  memberships: ReadonlyArray<{ role: WorkspaceRole }>;
}): boolean {
  if (input.isSuperAdmin) return true;
  if (input.memberships.some((m) => m.role === "admin")) return true;
  return input.memberships.length === 0;
}

/** The creating Admin can delete that workspace. A Super Admin can delete any workspace. */
export function canDeleteWorkspace(input: {
  isSuperAdmin: boolean;
  userId: string;
  createdBy: string | null | undefined;
  role: WorkspaceRole | null | undefined;
}): boolean {
  if (input.isSuperAdmin) return true;
  return (
    Boolean(input.createdBy) &&
    input.createdBy === input.userId &&
    input.role === "admin"
  );
}

/**
 * Mirrors the database rule (prevent_last_admin_removal) so the UI can warn early.
 * `nextRole` null means the member is being removed.
 */
export function wouldRemoveLastAdmin(
  members: ReadonlyArray<{ id: string; role: WorkspaceRole }>,
  memberId: string,
  nextRole: WorkspaceRole | null,
): boolean {
  const target = members.find((m) => m.id === memberId);
  if (!target || target.role !== "admin") return false;
  if (nextRole === "admin") return false;
  const otherAdmins = members.filter(
    (m) => m.id !== memberId && m.role === "admin",
  ).length;
  return otherAdmins === 0;
}
