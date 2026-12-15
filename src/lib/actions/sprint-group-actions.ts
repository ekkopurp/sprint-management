"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/actions/errors";
import { requireWorkspaceAdmin, str } from "@/lib/actions/guards";
import { parseSprintGroupName } from "@/lib/sprint-groups/rules";
import { isUuid } from "@/lib/tickets/options";
import type { ActionState } from "@/types/app";

function refresh(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
}

async function requireGroupAdmin(slug: string) {
  const guard = await requireWorkspaceAdmin(slug);
  if ("error" in guard) return guard;
  if (guard.workspace.archived_at) {
    return {
      error:
        "This workspace is archived, so sprint groups are read-only. Restore it first." as const,
    };
  }
  return guard;
}

export async function addSprintGroupAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireGroupAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const name = parseSprintGroupName(str(formData, "name"));
  if (!name.ok) return { error: name.error };

  const { error } = await guard.supabase.from("sprint_groups").insert({
    workspace_id: guard.workspace.id,
    name: name.name,
  });
  if (error) return { error: friendlyError(error.message) };

  refresh(guard.workspace.slug);
  return { success: `Added the sprint group "${name.name}".` };
}

export async function renameSprintGroupAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireGroupAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const groupId = str(formData, "group_id");
  if (!isUuid(groupId)) return { error: "That sprint group was not found." };
  const name = parseSprintGroupName(str(formData, "name"));
  if (!name.ok) return { error: name.error };

  const { data, error } = await guard.supabase
    .from("sprint_groups")
    .update({ name: name.name })
    .eq("id", groupId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That sprint group was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return { success: "Sprint group saved." };
}

export async function setSprintGroupArchivedAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireGroupAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const groupId = str(formData, "group_id");
  if (!isUuid(groupId)) return { error: "That sprint group was not found." };
  const archive = str(formData, "archived") === "1";

  const { data, error } = await guard.supabase
    .from("sprint_groups")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", groupId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That sprint group was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return {
    success: archive
      ? "Sprint group archived. It no longer appears in the filter."
      : "Sprint group restored.",
  };
}

export async function deleteSprintGroupAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireGroupAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const groupId = str(formData, "group_id");
  if (!isUuid(groupId)) return { error: "That sprint group was not found." };

  const { count, error: countError } = await guard.supabase
    .from("ticket_sprint_groups")
    .select("ticket_id", { count: "exact", head: true })
    .eq("sprint_group_id", groupId);
  if (countError) return { error: friendlyError(countError.message) };
  if ((count ?? 0) > 0) {
    return {
      error: `Archive this group instead. ${count} ${count === 1 ? "ticket still uses" : "tickets still use"} it.`,
    };
  }

  const { data, error } = await guard.supabase
    .from("sprint_groups")
    .delete()
    .eq("id", groupId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That sprint group was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return { success: "Sprint group deleted." };
}
