import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";
import { canComment, canEditTickets, canManageMembers } from "@/lib/rbac";
import { getWorkspaceAccess } from "@/lib/workspaces/data";

/** Every Server Action must re-check the session: actions are reachable by direct POST. */
export async function requireUser() {
  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);
  if (!user) redirect("/login");
  return { supabase, user };
}

/** Signed-in admin of the workspace, or an error message for the UI. */
export async function requireWorkspaceAdmin(slug: string) {
  const { supabase, user } = await requireUser();
  const access = await getWorkspaceAccess(slug);
  if (!access) return { error: "Workspace not found." as const };
  if (!canManageMembers(access.role)) {
    return { error: "Only workspace admins can do that." as const };
  }
  return { supabase, user, workspace: access };
}

export function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

const ARCHIVED_MESSAGE =
  "This workspace is archived, so tickets and comments are read-only. Ask an admin to restore it.";

/** Admin or edit member of a live (not archived) workspace. */
export async function requireTicketEditor(slug: string) {
  const { supabase, user } = await requireUser();
  const access = await getWorkspaceAccess(slug);
  if (!access) return { error: "Workspace not found." as const };
  if (!canEditTickets(access.role)) {
    return { error: "You have view-only access, so you cannot change tickets." as const };
  }
  if (access.archived_at) return { error: ARCHIVED_MESSAGE };
  return { supabase, user, workspace: access };
}

/** Any member (view and up) of a live workspace: used for commenting. */
export async function requireCommenter(slug: string) {
  const { supabase, user } = await requireUser();
  const access = await getWorkspaceAccess(slug);
  if (!access) return { error: "Workspace not found." as const };
  if (!canComment(access.role)) {
    return { error: "You do not have access to comment here." as const };
  }
  if (access.archived_at) return { error: ARCHIVED_MESSAGE };
  return { supabase, user, workspace: access };
}

/** Admin of a live (not archived) workspace: used for editing board stages. */
export async function requireStageAdmin(slug: string) {
  const guard = await requireWorkspaceAdmin(slug);
  if ("error" in guard) return guard;
  if (guard.workspace.archived_at) {
    return {
      error: "This workspace is archived, so board stages are read-only. Restore it first.",
    };
  }
  return guard;
}

/** Admin or edit member of a live workspace: used for creating, editing and archiving epics. */
export async function requireEpicEditor(slug: string) {
  const { supabase, user } = await requireUser();
  const access = await getWorkspaceAccess(slug);
  if (!access) return { error: "Workspace not found." as const };
  if (!canEditTickets(access.role)) {
    return { error: "You have view-only access, so you cannot change epics." as const };
  }
  if (access.archived_at) {
    return {
      error: "This workspace is archived, so epics are read-only. Ask an admin to restore it.",
    };
  }
  return { supabase, user, workspace: access };
}
