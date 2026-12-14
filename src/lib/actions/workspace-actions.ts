"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, requireWorkspaceAdmin, str } from "@/lib/actions/guards";
import { canDeleteWorkspace } from "@/lib/rbac";
import {
  currentUserCanCreateWorkspace,
  isCurrentUserSuperAdmin,
} from "@/lib/workspaces/data";
import {
  randomSlugSuffix,
  slugify,
  slugWithSuffix,
  validateWorkspaceName,
} from "@/lib/workspaces/slug";
import type { ActionState } from "@/types/app";

const SLUG_ATTEMPTS = 5;
const UNIQUE_VIOLATION = "23505";

/**
 * Creates a workspace. The database trigger makes the creator an admin and seeds
 * the seven default stages. We insert WITHOUT reading the row back: the creator is
 * not a member until the trigger runs, so a RETURNING select would be blocked by RLS.
 */
export async function createWorkspaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireUser();

  if (!(await currentUserCanCreateWorkspace())) {
    return {
      error:
        "Only workspace admins and Super Admins can create a workspace. Ask an admin for an invite.",
    };
  }

  const name = str(formData, "name").trim();
  const invalid = validateWorkspaceName(name);
  if (invalid) return { error: invalid };

  const baseSlug = slugify(name);
  let slug = baseSlug;

  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    const { error } = await supabase.from("workspaces").insert({
      id: randomUUID(),
      name,
      slug,
      created_by: user.id,
    });

    if (!error) {
      revalidatePath("/", "layout");
      redirect(`/w/${slug}`);
    }

    if (error.code === UNIQUE_VIOLATION) {
      slug = slugWithSuffix(baseSlug, randomSlugSuffix());
      continue;
    }
    return { error: `Could not create the workspace: ${error.message}` };
  }

  return { error: "Could not find a free web address. Try a different name." };
}

export async function renameWorkspaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const slug = str(formData, "workspace_slug");
  const guard = await requireWorkspaceAdmin(slug);
  if ("error" in guard) return { error: guard.error };

  const name = str(formData, "name").trim();
  const invalid = validateWorkspaceName(name);
  if (invalid) return { error: invalid };

  const { data, error } = await guard.supabase
    .from("workspaces")
    .update({ name })
    .eq("id", guard.workspace.id)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You are not allowed to rename this workspace." };

  revalidatePath("/", "layout");
  return { success: "Workspace name updated." };
}

async function setArchived(slug: string, archived: boolean): Promise<ActionState> {
  const guard = await requireWorkspaceAdmin(slug);
  if ("error" in guard) return { error: guard.error };

  const { data, error } = await guard.supabase
    .from("workspaces")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", guard.workspace.id)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You are not allowed to change this workspace." };

  revalidatePath("/", "layout");
  return { success: archived ? "Workspace archived." : "Workspace restored." };
}

export async function archiveWorkspaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return setArchived(str(formData, "workspace_slug"), true);
}

export async function restoreWorkspaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return setArchived(str(formData, "workspace_slug"), false);
}

/**
 * Permanently deletes a workspace and everything in it.
 * The Admin who created it can delete it. A Super Admin can delete any workspace.
 */
export async function deleteWorkspaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const slug = str(formData, "workspace_slug");
  const guard = await requireWorkspaceAdmin(slug);
  if ("error" in guard) return { error: guard.error };

  const isSuperAdmin = await isCurrentUserSuperAdmin();
  if (
    !canDeleteWorkspace({
      isSuperAdmin,
      userId: guard.user.id,
      createdBy: guard.workspace.created_by,
      role: guard.workspace.role,
    })
  ) {
    return {
      error:
        "Only the admin who created this workspace, or a Super Admin, can delete it.",
    };
  }

  const typed = str(formData, "confirm_name").trim();
  if (typed !== guard.workspace.name) {
    return { error: "Type the workspace name to confirm deletion." };
  }

  const { data, error } = await guard.supabase
    .from("workspaces")
    .delete()
    .eq("id", guard.workspace.id)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) {
    return { error: "You are not allowed to delete this workspace." };
  }

  revalidatePath("/", "layout");
  const returnTo = str(formData, "return_to");
  redirect(returnTo === "/admin/workspaces" ? "/admin/workspaces" : "/home");
}
