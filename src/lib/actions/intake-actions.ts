"use server";

import { revalidatePath } from "next/cache";
import { requireTicketEditor, str } from "@/lib/actions/guards";
import { isUuid } from "@/lib/tickets/options";
import type { ActionState } from "@/types/app";

export async function markTicketReviewedAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const ticketId = str(formData, "ticket_id");
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };

  const { data, error } = await guard.supabase
    .from("tickets")
    .update({ reviewed_at: new Date().toISOString() })
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: "The ticket could not be marked reviewed." };
  if (!data?.length) return { error: "That ticket was not found, or you cannot change it." };

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  return { success: "Marked as reviewed." };
}
