import { cache } from "react";
import { canCreateWorkspace } from "@/lib/rbac";
import { ensureSuperAdminBootstrap } from "@/lib/super-admin/bootstrap";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";

export { getCurrentUser } from "@/lib/supabase/session";
import type {
  AdminMembershipRow,
  AdminPendingInvite,
  AdminWorkspaceRow,
  AppUserRow,
  InvitePreview,
  MemberRow,
  MyPendingInvite,
  PendingInviteRow,
  UserMembershipRow,
  WorkspaceAccess,
  WorkspaceListItem,
} from "@/types/app";
import type { WorkspaceRole } from "@/types/database";

type MembershipRow = {
  role: WorkspaceRole;
  workspaces: {
    id: string;
    name: string;
    slug: string;
    archived_at: string | null;
  } | null;
};

export type CurrentProfile = {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  is_super_admin: boolean;
};

/** Profile row for the signed-in user. Deduped with the header and overview. */
export const getCurrentProfile = cache(async (): Promise<CurrentProfile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("email, display_name, avatar_url, is_super_admin")
    .eq("id", user.id)
    .maybeSingle();
  return {
    id: user.id,
    email: (data?.email as string | undefined) ?? user.email ?? "",
    display_name: (data?.display_name as string | null) ?? null,
    avatar_url: (data?.avatar_url as string | null) ?? null,
    is_super_admin: Boolean(data?.is_super_admin),
  };
});

export const isCurrentUserSuperAdmin = cache(async (): Promise<boolean> => {
  const profile = await getCurrentProfile();
  if (!profile) return false;
  // Already granted: don't write on every page view.
  if (profile.is_super_admin) return true;
  const granted = await ensureSuperAdminBootstrap();
  if (!granted) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("is_super_admin")
    .eq("id", profile.id)
    .maybeSingle();
  return Boolean(data?.is_super_admin);
});

/** Memberships used for workspace-creation checks (not the Super Admin full list). */
const listOwnMemberships = cache(async function listOwnMemberships(
  userId: string,
): Promise<WorkspaceListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role, workspaces(id, name, slug, archived_at)")
    .eq("user_id", userId);

  if (error || !data) return [];

  return (data as unknown as MembershipRow[])
    .filter((row) => row.workspaces)
    .map((row) => ({
      id: row.workspaces!.id,
      name: row.workspaces!.name,
      slug: row.workspaces!.slug,
      archived_at: row.workspaces!.archived_at,
      role: row.role,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
});

/** Every workspace the user belongs to, including archived (callers filter). Super Admins see every workspace. */
export const listMyWorkspaces = cache(
  async (userId: string): Promise<WorkspaceListItem[]> => {
    if (await isCurrentUserSuperAdmin()) {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("workspaces")
        .select("id, name, slug, archived_at")
        .order("name");
      if (error || !data) return [];
      return data.map((row) => ({
        id: row.id as string,
        name: row.name as string,
        slug: row.slug as string,
        archived_at: (row.archived_at as string | null) ?? null,
        role: "admin" as const,
      }));
    }

    return listOwnMemberships(userId);
  },
);

export const currentUserCanCreateWorkspace = cache(async (): Promise<boolean> => {
  const user = await getCurrentUser();
  if (!user) return false;
  const [isSuperAdmin, memberships] = await Promise.all([
    isCurrentUserSuperAdmin(),
    listOwnMemberships(user.id),
  ]);
  return canCreateWorkspace({ isSuperAdmin, memberships });
});

/** Workspace + the current user's role, or null if not a member (RLS hides it). */
export const getWorkspaceAccess = cache(
  async (slug: string): Promise<WorkspaceAccess | null> => {
    const user = await getCurrentUser();
    if (!user) return null;

    const supabase = await createClient();
    const superAdminPromise = isCurrentUserSuperAdmin();
    const { data: workspace } = await supabase
      .from("workspaces")
      .select("id, name, slug, archived_at, created_by")
      .eq("slug", slug)
      .maybeSingle();
    if (!workspace) {
      await superAdminPromise;
      return null;
    }

    const [{ data: membership }, superAdmin] = await Promise.all([
      supabase
        .from("workspace_members")
        .select("role")
        .eq("workspace_id", workspace.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      superAdminPromise,
    ]);
    if (!membership && !superAdmin) return null;

    return {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      archived_at: workspace.archived_at,
      created_by: workspace.created_by ?? null,
      role: superAdmin ? "admin" : (membership!.role as WorkspaceRole),
    };
  },
);

export const listWorkspaceStages = cache(async function listWorkspaceStages(workspaceId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("kanban_stages")
    .select("id, name, position, is_done")
    .eq("workspace_id", workspaceId)
    .order("position");
  return (data ?? []) as {
    id: string;
    name: string;
    position: number;
    is_done: boolean;
  }[];
});

type MemberQueryRow = {
  id: string;
  user_id: string;
  role: WorkspaceRole;
  created_at: string;
  profiles: {
    email: string;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
};

export const listWorkspaceMembers = cache(async function listWorkspaceMembers(
  workspaceId: string,
): Promise<MemberRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workspace_members")
    .select("id, user_id, role, created_at, profiles(email, display_name, avatar_url)")
    .eq("workspace_id", workspaceId)
    .order("created_at");

  return ((data ?? []) as unknown as MemberQueryRow[]).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    role: row.role,
    created_at: row.created_at,
    email: row.profiles?.email ?? "(unknown)",
    display_name: row.profiles?.display_name ?? null,
    avatar_url: row.profiles?.avatar_url ?? null,
  }));
});

/** Admin-only (RLS): pending invites for the members page. */
export async function listPendingInvites(
  workspaceId: string,
): Promise<PendingInviteRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("invites")
    .select("id, email, role, status, expires_at, created_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  return (data ?? []) as PendingInviteRow[];
}

export async function listMyPendingInvites(): Promise<MyPendingInvite[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_my_pending_invites");
  return (data ?? []) as MyPendingInvite[];
}

export async function previewInvite(
  token: string,
): Promise<InvitePreview | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("preview_invite", { p_token: token });
  const rows = (data ?? []) as InvitePreview[];
  return rows[0] ?? null;
}

export async function listAllAppUsers(): Promise<AppUserRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, email, display_name, avatar_url, is_super_admin, created_at")
    .order("email");
  return (data ?? []) as AppUserRow[];
}

export async function getAppUser(userId: string): Promise<AppUserRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, email, display_name, avatar_url, is_super_admin, created_at")
    .eq("id", userId)
    .maybeSingle();
  return (data as AppUserRow | null) ?? null;
}

export async function listMembershipsForUser(
  userId: string,
): Promise<UserMembershipRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workspace_members")
    .select("id, workspace_id, role, workspaces(name, slug, archived_at)")
    .eq("user_id", userId);

  type Row = {
    id: string;
    workspace_id: string;
    role: WorkspaceRole;
    workspaces: {
      name: string;
      slug: string;
      archived_at: string | null;
    } | null;
  };

  return ((data ?? []) as unknown as Row[])
    .filter((row) => row.workspaces)
    .map((row) => ({
      member_id: row.id,
      workspace_id: row.workspace_id,
      workspace_name: row.workspaces!.name,
      workspace_slug: row.workspaces!.slug,
      archived_at: row.workspaces!.archived_at,
      role: row.role,
    }))
    .sort((a, b) => a.workspace_name.localeCompare(b.workspace_name));
}

type MembershipJoin = {
  id: string;
  user_id: string;
  workspace_id: string;
  role: WorkspaceRole;
  workspaces: {
    name: string;
    slug: string;
    archived_at: string | null;
  } | null;
};

/** Every workspace membership, for the Super Admin directory. */
export async function listAllUserMemberships(): Promise<AdminMembershipRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workspace_members")
    .select("id, user_id, workspace_id, role, workspaces(name, slug, archived_at)");

  return ((data ?? []) as unknown as MembershipJoin[])
    .filter((row) => row.workspaces)
    .map((row) => ({
      user_id: row.user_id,
      member_id: row.id,
      workspace_id: row.workspace_id,
      workspace_name: row.workspaces!.name,
      workspace_slug: row.workspaces!.slug,
      archived_at: row.workspaces!.archived_at,
      role: row.role,
    }))
    .sort((a, b) => a.workspace_name.localeCompare(b.workspace_name));
}

type InviteJoin = {
  id: string;
  email: string;
  role: WorkspaceRole;
  expires_at: string;
  workspace_id: string;
  workspaces: {
    name: string;
    slug: string;
    archived_at: string | null;
  } | null;
};

/** Pending invites in every workspace. Super Admin only (RLS). */
export async function listAllPendingInvites(): Promise<AdminPendingInvite[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("invites")
    .select("id, email, role, expires_at, workspace_id, workspaces(name, slug, archived_at)")
    .eq("status", "pending");

  return ((data ?? []) as unknown as InviteJoin[])
    .filter((row) => row.workspaces)
    .map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      expires_at: row.expires_at,
      workspace_id: row.workspace_id,
      workspace_name: row.workspaces!.name,
      workspace_slug: row.workspaces!.slug,
      archived_at: row.workspaces!.archived_at,
    }))
    .sort((a, b) => {
      const byEmail = a.email.localeCompare(b.email);
      if (byEmail !== 0) return byEmail;
      return a.workspace_name.localeCompare(b.workspace_name);
    });
}

export async function listAllWorkspacesForAdmin(): Promise<AdminWorkspaceRow[]> {
  const supabase = await createClient();
  const [{ data: workspaces }, { data: members }, { data: profiles }] =
    await Promise.all([
      supabase
        .from("workspaces")
        .select("id, name, slug, created_by, archived_at, created_at")
        .order("name"),
      supabase.from("workspace_members").select("workspace_id"),
      supabase.from("profiles").select("id, email, display_name"),
    ]);

  const counts = new Map<string, number>();
  for (const row of members ?? []) {
    const id = row.workspace_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const labels = new Map<string, string>();
  for (const profile of profiles ?? []) {
    labels.set(
      profile.id as string,
      (profile.display_name as string | null) || (profile.email as string),
    );
  }

  return (workspaces ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    slug: row.slug as string,
    created_by: (row.created_by as string | null) ?? null,
    creator_label: row.created_by
      ? (labels.get(row.created_by as string) ?? "Former user")
      : "Unknown",
    archived_at: (row.archived_at as string | null) ?? null,
    created_at: row.created_at as string,
    member_count: counts.get(row.id as string) ?? 0,
  }));
}
