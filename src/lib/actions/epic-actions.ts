"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/actions/errors";
import { requireEpicEditor, str } from "@/lib/actions/guards";
import { parseEpicInput, parseTicketIds } from "@/lib/epics/rules";
import { isUuid } from "@/lib/tickets/options";
import type { ActionState } from "@/types/app";

function refresh(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
}

export async function createEpicWithDetailsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireEpicEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const parsed = parseEpicInput((key) => str(formData, key));
  if (!parsed.ok) return { error: parsed.error };

  const { error } = await guard.supabase
    .from("epics")
    .insert({ ...parsed.value, workspace_id: guard.workspace.id });
  if (error) return { error: friendlyError(error.message) };

  refresh(guard.workspace.slug);
  return { success: `Created epic "${parsed.value.title}".` };
}

export async function updateEpicAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireEpicEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const epicId = str(formData, "epic_id");
  if (!isUuid(epicId)) return { error: "That epic was not found." };
  const parsed = parseEpicInput((key) => str(formData, key));
  if (!parsed.ok) return { error: parsed.error };

  const { data, error } = await guard.supabase
    .from("epics")
    .update(parsed.value)
    .eq("id", epicId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That epic was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return { success: "Epic saved." };
}

async function setEpicArchived(formData: FormData, archived: boolean): Promise<ActionState> {
  const guard = await requireEpicEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const epicId = str(formData, "epic_id");
  if (!isUuid(epicId)) return { error: "That epic was not found." };

  const { data, error } = await guard.supabase
    .from("epics")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", epicId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That epic was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return {
    success: archived
      ? "Epic archived. Its tickets keep their link, and it is hidden from the default views."
      : "Epic restored.",
  };
}

export async function archiveEpicAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return setEpicArchived(formData, true);
}

export async function restoreEpicAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return setEpicArchived(formData, false);
}

/** Put the ticked tickets in the epic (all or nothing; tickets with another epic are refused). */
export async function attachTicketsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireEpicEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const epicId = str(formData, "epic_id");
  if (!isUuid(epicId)) return { error: "That epic was not found." };
  const ids = parseTicketIds(formData.getAll("ticket_id").map(String));
  if (!ids.ok) return { error: ids.error };

  const { data, error } = await guard.supabase.rpc("attach_tickets_to_epic", {
    p_epic_id: epicId,
    p_ticket_ids: ids.value,
  });
  if (error) return { error: friendlyError(error.message) };

  refresh(guard.workspace.slug);
  const added = Number(data) || 0;
  return { success: `Added ${added} ticket${added === 1 ? "" : "s"} to the epic.` };
}

/** Take one ticket out of its epic (only if it is still in the epic shown on the page). */
export async function detachTicketAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireEpicEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const epicId = str(formData, "epic_id");
  const ticketId = str(formData, "ticket_id");
  if (!isUuid(epicId) || !isUuid(ticketId)) return { error: "That ticket was not found." };

  const { data, error } = await guard.supabase
    .from("tickets")
    .update({ epic_id: null })
    .eq("id", ticketId)
    .eq("epic_id", epicId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That ticket is no longer in this epic." };

  refresh(guard.workspace.slug);
  return { success: "Removed from the epic." };
}
