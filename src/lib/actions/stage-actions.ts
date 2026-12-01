"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/actions/errors";
import { requireStageAdmin, str } from "@/lib/actions/guards";
import { moveStageId, parseStageName } from "@/lib/stages/rules";
import { isUuid } from "@/lib/tickets/options";
import type { ActionState } from "@/types/app";

function refresh(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
}

export async function addStageAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireStageAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const name = parseStageName(str(formData, "name"));
  if (!name.ok) return { error: name.error };

  const { data: last } = await guard.supabase
    .from("kanban_stages")
    .select("position")
    .eq("workspace_id", guard.workspace.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await guard.supabase.from("kanban_stages").insert({
    workspace_id: guard.workspace.id,
    name: name.name,
    position: (last?.position ?? 0) + 1,
    is_done: str(formData, "is_done") === "on",
  });
  if (error) return { error: friendlyError(error.message) };

  refresh(guard.workspace.slug);
  return { success: `Added the stage "${name.name}" at the end of the board.` };
}

export async function updateStageAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireStageAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const stageId = str(formData, "stage_id");
  if (!isUuid(stageId)) return { error: "That stage was not found." };
  const name = parseStageName(str(formData, "name"));
  if (!name.ok) return { error: name.error };

  const { data, error } = await guard.supabase
    .from("kanban_stages")
    .update({ name: name.name, is_done: str(formData, "is_done") === "on" })
    .eq("id", stageId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That stage was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return { success: "Stage saved." };
}

export async function moveStageAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireStageAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const stageId = str(formData, "stage_id");
  const direction = str(formData, "direction");
  if (!isUuid(stageId) || (direction !== "up" && direction !== "down")) {
    return { error: "That move was not understood." };
  }

  const { data: stages, error: listError } = await guard.supabase
    .from("kanban_stages")
    .select("id")
    .eq("workspace_id", guard.workspace.id)
    .order("position");
  if (listError) return { error: friendlyError(listError.message) };

  const next = moveStageId((stages ?? []).map((s) => s.id as string), stageId, direction);
  if (!next) return { error: "That stage cannot move any further." };

  const { error } = await guard.supabase.rpc("reorder_kanban_stages", {
    p_workspace_id: guard.workspace.id,
    p_stage_ids: next,
  });
  if (error) return { error: friendlyError(error.message) };

  refresh(guard.workspace.slug);
  return { success: "Stage order saved." };
}

export async function deleteStageAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireStageAdmin(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const stageId = str(formData, "stage_id");
  if (!isUuid(stageId)) return { error: "That stage was not found." };

  const { data, error } = await guard.supabase
    .from("kanban_stages")
    .delete()
    .eq("id", stageId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That stage was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return { success: "Stage deleted." };
}
