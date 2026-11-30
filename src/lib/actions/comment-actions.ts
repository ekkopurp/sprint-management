"use server";

import { revalidatePath } from "next/cache";
import { requireCommenter, str } from "@/lib/actions/guards";
import { extractMentionedUserIds } from "@/lib/comments/mentions";
import { canAdmin } from "@/lib/rbac";
import { isUuid } from "@/lib/tickets/options";
import { validateCommentBody } from "@/lib/tickets/validate";
import { listWorkspaceMembers } from "@/lib/workspaces/data";
import type { ActionState } from "@/types/app";

/** Any member (view, edit, admin) may comment; the database enforces the same rule. */
export async function postCommentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireCommenter(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const ticketId = str(formData, "ticket_id");
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };

  const invalid = validateCommentBody(str(formData, "body"));
  if (invalid) return { error: invalid };
  const body = str(formData, "body").trim();

  const { data: ticket } = await guard.supabase
    .from("tickets")
    .select("id")
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!ticket) return { error: "That ticket was not found." };

  const members = await listWorkspaceMembers(guard.workspace.id);
  const mentioned = extractMentionedUserIds(body, members).filter(
    (id) => id !== guard.user.id,
  );

  const { error } = await guard.supabase.rpc("post_comment", {
    p_workspace_id: guard.workspace.id,
    p_ticket_id: ticketId,
    p_body: body,
    p_mentioned: mentioned,
  });
  if (error) {
    return {
      error: error.message.includes("row-level security")
        ? "You do not have permission to comment here."
        : error.message,
    };
  }

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  return {
    success: mentioned.length
      ? `Comment posted. Mentioned ${mentioned.length} ${mentioned.length === 1 ? "person" : "people"}.`
      : "Comment posted.",
  };
}

/** Authors delete their own comments; admins can delete anyone's. Deleting is a soft delete. */
export async function deleteCommentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireCommenter(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const commentId = str(formData, "comment_id");
  if (!isUuid(commentId)) return { error: "That comment was not found." };

  const { data: comment } = await guard.supabase
    .from("comments")
    .select("id, author_id")
    .eq("id", commentId)
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!comment) return { error: "That comment was not found." };
  if (comment.author_id !== guard.user.id && !canAdmin(guard.workspace.role)) {
    return { error: "Only the author or an admin can delete a comment." };
  }

  const { data, error } = await guard.supabase
    .from("comments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", commentId)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You are not allowed to delete that comment." };

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  return { success: "Comment deleted." };
}
