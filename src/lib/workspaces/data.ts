import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type {
  InvitePreview,
  MemberRow,
  MyPendingInvite,
  PendingInviteRow,
  WorkspaceAccess,
  WorkspaceListItem,
} from "@/types/app";
import type { WorkspaceRole } from "@/types/database";

/** Signed-in user for this request (null when signed out). Deduped per request. */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

type MembershipRow = {
  role: WorkspaceRole;
  workspaces: {
    id: string;
    name: string;
    slug: string;
    archived_at: string | null;
  } | null;
};

/** Every workspace the user belongs to, including archived (callers filter). */
export const listMyWorkspaces = cache(
  async (userId: string): Promise<WorkspaceListItem[]> => {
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
  },
);

/** Workspace + the current user's role, or null if not a member (RLS hides it). */
export const getWorkspaceAccess = cache(
  async (slug: string): Promise<WorkspaceAccess | null> => {
    const user = await getCurrentUser();
    if (!user) return null;

    const supabase = await createClient();
    const { data: workspace } = await supabase
      .from("workspaces")
      .select("id, name, slug, archived_at")
      .eq("slug", slug)
      .maybeSingle();
    if (!workspace) return null;

    const { data: membership } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspace.id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!membership) return null;

    return { ...workspace, role: membership.role as WorkspaceRole };
  },
);

export async function listWorkspaceStages(workspaceId: string) {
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
}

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

export async function listWorkspaceMembers(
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
}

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
