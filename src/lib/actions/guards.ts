import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canManageMembers } from "@/lib/rbac";
import { getWorkspaceAccess } from "@/lib/workspaces/data";

/** Every Server Action must re-check the session: actions are reachable by direct POST. */
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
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
