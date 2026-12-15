"use server";

import { revalidatePath } from "next/cache";
import { requireUser, str } from "@/lib/actions/guards";
import { isWorkspaceRole } from "@/lib/rbac";
import { getSiteUrl } from "@/lib/site-url";
import { isCurrentUserSuperAdmin } from "@/lib/workspaces/data";
import {
  buildInviteUrl,
  inviteExpiresAt,
  isValidEmail,
  normalizeEmail,
} from "@/lib/workspaces/invites";
import {
  generateInviteToken,
  hashInviteToken,
} from "@/lib/workspaces/invite-token";
import { isUuid } from "@/lib/tickets/options";
import type { ActionState } from "@/types/app";
import type { WorkspaceRole } from "@/types/database";

async function requireSuperAdmin() {
  const { supabase, user } = await requireUser();
  if (!(await isCurrentUserSuperAdmin())) {
    return { error: "Only a Super Admin can do that." as const };
  }
  return { supabase, user };
}

function workspaceIdsFrom(formData: FormData): string[] {
  return [...new Set(formData.getAll("workspace_id").map(String))].filter(isUuid);
}

function refreshAdmin() {
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout");
}

/** Adds one user to every selected workspace, or updates their role if they are already a member. */
export async function addUserToWorkspacesAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const userId = str(formData, "user_id");
  const role = str(formData, "role");
  const workspaceIds = workspaceIdsFrom(formData);
  if (!isUuid(userId)) return { error: "That user was not found." };
  if (!isWorkspaceRole(role)) return { error: "Choose a valid role." };
  if (workspaceIds.length === 0) {
    return { error: "Choose at least one workspace." };
  }

  const { data: profile } = await guard.supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return { error: "That user was not found." };

  let added = 0;
  let updated = 0;
  for (const workspaceId of workspaceIds) {
    const { data: existing } = await guard.supabase
      .from("workspace_members")
      .select("id, role")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .maybeSingle();

    if (existing) {
      if (existing.role === role) continue;
      const { error } = await guard.supabase
        .from("workspace_members")
        .update({ role })
        .eq("id", existing.id);
      if (error) return { error: error.message };
      updated += 1;
      continue;
    }

    const { error } = await guard.supabase.from("workspace_members").insert({
      workspace_id: workspaceId,
      user_id: userId,
      role,
    });
    if (error) return { error: error.message };
    added += 1;
  }

  refreshAdmin();
  if (added === 0 && updated === 0) {
    return { success: "That user already has this role in the selected workspaces." };
  }
  return {
    success: `Updated workspace access: ${added} added, ${updated} role ${updated === 1 ? "change" : "changes"}.`,
  };
}

/** Removes one user from every selected workspace. */
export async function removeUserFromWorkspacesAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const userId = str(formData, "user_id");
  const workspaceIds = workspaceIdsFrom(formData);
  if (!isUuid(userId)) return { error: "That user was not found." };
  if (workspaceIds.length === 0) {
    return { error: "Choose at least one workspace." };
  }

  const { data, error } = await guard.supabase
    .from("workspace_members")
    .delete()
    .eq("user_id", userId)
    .in("workspace_id", workspaceIds)
    .select("id");
  if (error) return { error: error.message };

  refreshAdmin();
  const count = data?.length ?? 0;
  return {
    success:
      count === 0
        ? "That user was not a member of the selected workspaces."
        : `Removed from ${count} workspace${count === 1 ? "" : "s"}.`,
  };
}

export async function updateUserWorkspaceRoleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const memberId = str(formData, "member_id");
  const role = str(formData, "role");
  if (!isUuid(memberId)) return { error: "That membership was not found." };
  if (!isWorkspaceRole(role)) return { error: "Choose a valid role." };

  const { data, error } = await guard.supabase
    .from("workspace_members")
    .update({ role: role as WorkspaceRole })
    .eq("id", memberId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "That membership was not found." };

  refreshAdmin();
  return { success: "Role updated." };
}

/**
 * Removes one account from every workspace and cancels pending invites for
 * that email. The sign-in stays, and Super Admin access is left unchanged.
 */
export async function removeAllWorkspaceAccessAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const userId = str(formData, "user_id");
  if (!isUuid(userId)) return { error: "That user was not found." };

  const { data: profile } = await guard.supabase
    .from("profiles")
    .select("id, email")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return { error: "That user was not found." };

  const { data: removed, error } = await guard.supabase
    .from("workspace_members")
    .delete()
    .eq("user_id", userId)
    .select("id");
  if (error) return { error: error.message };

  const email = normalizeEmail(String(profile.email ?? ""));
  let invitesCancelled = 0;
  if (isValidEmail(email)) {
    const { data: invites, error: inviteError } = await guard.supabase
      .from("invites")
      .update({ status: "revoked" })
      .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
      .eq("status", "pending")
      .select("id");
    if (inviteError) return { error: inviteError.message };
    invitesCancelled = invites?.length ?? 0;
  }

  refreshAdmin();
  const workspaceCount = removed?.length ?? 0;
  if (workspaceCount === 0 && invitesCancelled === 0) {
    return {
      success: "This person already has no workspace access and no pending invites.",
    };
  }
  const parts: string[] = [];
  if (workspaceCount > 0) {
    parts.push(
      workspaceCount === 1
        ? "Removed from 1 workspace."
        : `Removed from ${workspaceCount} workspaces.`,
    );
  }
  if (invitesCancelled > 0) {
    parts.push(
      invitesCancelled === 1
        ? "Cancelled 1 pending invite."
        : `Cancelled ${invitesCancelled} pending invites.`,
    );
  }
  parts.push("Their sign-in is unchanged.");
  return { success: parts.join(" ") };
}

/** Cancels one pending invite from the Super Admin directory. */
export async function revokeInviteAsSuperAdminAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const inviteId = str(formData, "invite_id");
  if (!isUuid(inviteId)) return { error: "That invite was not found." };

  const { data, error } = await guard.supabase
    .from("invites")
    .update({ status: "revoked" })
    .eq("id", inviteId)
    .eq("status", "pending")
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "That invite was not found." };

  refreshAdmin();
  return { success: "Invite cancelled." };
}

export async function setSuperAdminAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const userId = str(formData, "user_id");
  const enabled = str(formData, "enabled") === "true";
  if (!isUuid(userId)) return { error: "That user was not found." };

  const { error } = await guard.supabase.rpc("set_super_admin", {
    p_user_id: userId,
    p_enabled: enabled,
  });
  if (error) return { error: error.message };

  refreshAdmin();
  return {
    success: enabled
      ? "Super Admin access granted."
      : "Super Admin access removed.",
  };
}

/**
 * Adds an email to several workspaces. Existing accounts are added directly.
 * Emails without an account get an invite link for each selected workspace.
 */
export async function addEmailToWorkspacesAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const email = normalizeEmail(str(formData, "email"));
  const role = str(formData, "role");
  const workspaceIds = workspaceIdsFrom(formData);
  if (!isValidEmail(email)) return { error: "Enter a valid email address." };
  if (!isWorkspaceRole(role)) return { error: "Choose a valid role." };
  if (workspaceIds.length === 0) {
    return { error: "Choose at least one workspace." };
  }

  const { data: profile } = await guard.supabase
    .from("profiles")
    .select("id")
    .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
    .maybeSingle();

  if (profile) {
    const next = new FormData();
    next.set("user_id", profile.id as string);
    next.set("role", role);
    for (const id of workspaceIds) next.append("workspace_id", id);
    return addUserToWorkspacesAction(null, next);
  }

  const links: string[] = [];
  const site = await getSiteUrl();
  for (const workspaceId of workspaceIds) {
    await guard.supabase
      .from("invites")
      .update({ status: "revoked" })
      .eq("workspace_id", workspaceId)
      .eq("email", email)
      .eq("status", "pending");

    const token = generateInviteToken();
    const { error } = await guard.supabase.from("invites").insert({
      workspace_id: workspaceId,
      email,
      role,
      token_hash: hashInviteToken(token),
      invited_by: guard.user.id,
      expires_at: inviteExpiresAt().toISOString(),
    });
    if (error) return { error: `Could not create the invite: ${error.message}` };
    links.push(buildInviteUrl(site, token));
  }

  refreshAdmin();
  return {
    success: `No account uses ${email} yet. Copy these invite links and send them. Each link works once, for that email, and expires in 14 days.`,
    inviteLinks: links,
    inviteEmail: email,
  };
}

export async function renameWorkspaceAsSuperAdminAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const workspaceId = str(formData, "workspace_id");
  const name = str(formData, "name").trim();
  if (!isUuid(workspaceId)) return { error: "That workspace was not found." };
  if (name.length < 2 || name.length > 60) {
    return { error: "Workspace name must be between 2 and 60 characters." };
  }

  const { data, error } = await guard.supabase
    .from("workspaces")
    .update({ name })
    .eq("id", workspaceId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "That workspace was not found." };

  refreshAdmin();
  return { success: "Workspace name updated." };
}

export async function setWorkspaceArchivedAsSuperAdminAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireSuperAdmin();
  if ("error" in guard) return { error: guard.error };

  const workspaceId = str(formData, "workspace_id");
  const archived = str(formData, "archived") === "true";
  if (!isUuid(workspaceId)) return { error: "That workspace was not found." };

  const { data, error } = await guard.supabase
    .from("workspaces")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", workspaceId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "That workspace was not found." };

  refreshAdmin();
  return { success: archived ? "Workspace archived." : "Workspace restored." };
}
