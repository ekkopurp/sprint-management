"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, requireWorkspaceAdmin, str } from "@/lib/actions/guards";
import { isWorkspaceRole } from "@/lib/rbac";
import { getSiteUrl } from "@/lib/site-url";
import {
  buildInviteUrl,
  inviteErrorMessage,
  inviteExpiresAt,
  isValidEmail,
  normalizeEmail,
} from "@/lib/workspaces/invites";
import {
  generateInviteToken,
  hashInviteToken,
} from "@/lib/workspaces/invite-token";
import type { ActionState } from "@/types/app";
import type { WorkspaceRole } from "@/types/database";

type AdminGuard = Extract<
  Awaited<ReturnType<typeof requireWorkspaceAdmin>>,
  { supabase: unknown }
>;

/** Revokes any pending invite for this email, then creates a fresh one. */
async function issueInvite(
  guard: AdminGuard,
  email: string,
  role: WorkspaceRole,
): Promise<ActionState> {
  const { supabase, user, workspace } = guard;

  const { data: existingMember } = await supabase
    .from("workspace_members")
    .select("id, profiles!inner(email)")
    .eq("workspace_id", workspace.id)
    .ilike("profiles.email", email.replace(/[\\%_]/g, "\\$&"))
    .maybeSingle();
  if (existingMember) {
    return { error: `${email} is already a member of this workspace.` };
  }

  const { error: revokeError } = await supabase
    .from("invites")
    .update({ status: "revoked" })
    .eq("workspace_id", workspace.id)
    .eq("email", email)
    .eq("status", "pending");
  if (revokeError) return { error: revokeError.message };

  const token = generateInviteToken();
  const { error } = await supabase.from("invites").insert({
    workspace_id: workspace.id,
    email,
    role,
    token_hash: hashInviteToken(token),
    invited_by: user.id,
    expires_at: inviteExpiresAt().toISOString(),
  });
  if (error) return { error: `Could not create the invite: ${error.message}` };

  revalidatePath(`/w/${workspace.slug}/settings/members`);
  const link = buildInviteUrl(await getSiteUrl(), token);
  return {
    success: `Invite created for ${email}. Copy the link and send it to them.`,
    inviteLink: link,
    inviteEmail: email,
  };
}

export async function createInviteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireWorkspaceAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const rawEmail = str(formData, "email");
  const role = str(formData, "role");
  if (!isValidEmail(rawEmail)) return { error: "Enter a valid email address." };
  if (!isWorkspaceRole(role)) return { error: "Choose a role." };

  return issueInvite(guard, normalizeEmail(rawEmail), role);
}

/** Cancels the old link for an invite and returns a brand-new link. */
export async function regenerateInviteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireWorkspaceAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const { data: invite } = await guard.supabase
    .from("invites")
    .select("email, role")
    .eq("id", str(formData, "invite_id"))
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!invite) return { error: "That invite was not found." };

  return issueInvite(guard, invite.email, invite.role as WorkspaceRole);
}

export async function revokeInviteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireWorkspaceAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const { data, error } = await guard.supabase
    .from("invites")
    .update({ status: "revoked" })
    .eq("id", str(formData, "invite_id"))
    .eq("workspace_id", guard.workspace.id)
    .eq("status", "pending")
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "That invite is no longer pending." };

  revalidatePath(`/w/${guard.workspace.slug}/settings/members`);
  return { success: "Invite cancelled." };
}

/** Accepts via the emailed/copied token (invite page) or by invite id (onboarding list). */
export async function acceptInviteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase } = await requireUser();

  const token = str(formData, "token");
  const inviteId = str(formData, "invite_id");

  const { data, error } = token
    ? await supabase.rpc("accept_invite", { p_token: token })
    : await supabase.rpc("accept_invite_by_id", { p_invite_id: inviteId });

  if (error) return { error: inviteErrorMessage(error.message) };

  revalidatePath("/", "layout");
  redirect(`/w/${String(data)}`);
}
