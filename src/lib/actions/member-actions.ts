"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAdmin, str } from "@/lib/actions/guards";
import { isWorkspaceRole, wouldRemoveLastAdmin } from "@/lib/rbac";
import {
  isCurrentUserSuperAdmin,
  listWorkspaceMembers,
} from "@/lib/workspaces/data";
import type { ActionState } from "@/types/app";

const LAST_ADMIN_MESSAGE =
  "A workspace must keep at least one admin. Make someone else an admin first.";

function friendlyDbError(message: string): string {
  return message.includes("at least one admin") ? LAST_ADMIN_MESSAGE : message;
}

export async function updateMemberRoleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireWorkspaceAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const memberId = str(formData, "member_id");
  const role = str(formData, "role");
  if (!isWorkspaceRole(role)) return { error: "Choose a valid role." };

  const members = await listWorkspaceMembers(guard.workspace.id);
  if (!members.some((m) => m.id === memberId)) {
    return { error: "That member was not found." };
  }
  if (
    !(await isCurrentUserSuperAdmin()) &&
    wouldRemoveLastAdmin(members, memberId, role)
  ) {
    return { error: LAST_ADMIN_MESSAGE };
  }

  const { data, error } = await guard.supabase
    .from("workspace_members")
    .update({ role })
    .eq("id", memberId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyDbError(error.message) };
  if (!data?.length) return { error: "You are not allowed to change roles." };

  revalidatePath("/", "layout");
  return { success: "Role updated." };
}

export async function removeMemberAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireWorkspaceAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const memberId = str(formData, "member_id");
  const members = await listWorkspaceMembers(guard.workspace.id);
  if (!members.some((m) => m.id === memberId)) {
    return { error: "That member was not found." };
  }
  if (
    !(await isCurrentUserSuperAdmin()) &&
    wouldRemoveLastAdmin(members, memberId, null)
  ) {
    return { error: LAST_ADMIN_MESSAGE };
  }

  const { data, error } = await guard.supabase
    .from("workspace_members")
    .delete()
    .eq("id", memberId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyDbError(error.message) };
  if (!data?.length) return { error: "You are not allowed to remove members." };

  revalidatePath("/", "layout");
  return { success: "Member removed." };
}
