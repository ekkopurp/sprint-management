"use server";

import { revalidatePath } from "next/cache";
import { requireCommenter, str } from "@/lib/actions/guards";
import { extractMentionedUserIds, mentionName } from "@/lib/comments/mentions";
import { isCommentEmoji } from "@/lib/comments/thread";
import { canAdmin } from "@/lib/rbac";
import { isUuid } from "@/lib/tickets/options";
import { listTicketComments } from "@/lib/tickets/data";
import { finalizeTicketMedia } from "@/lib/tickets/attachments";
import { validateCommentBody } from "@/lib/tickets/validate";
import { listWorkspaceMembers } from "@/lib/workspaces/data";
import type { ActionState, CommentRow } from "@/types/app";

/** Any member (view, edit, admin) may comment; the database enforces the same rule. */
export async function postCommentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireCommenter(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const ticketId = str(formData, "ticket_id");
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };

  const parentId = str(formData, "parent_id");
  if (parentId && !isUuid(parentId)) return { error: "That comment was not found." };

  const prepared = await prepareComment(ticketId, str(formData, "body"), formData);
  if ("error" in prepared) return prepared;

  const { data: ticket } = await guard.supabase
    .from("tickets")
    .select("id")
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!ticket) return { error: "That ticket was not found." };

  if (parentId) {
    const { data: parent } = await guard.supabase
      .from("comments")
      .select("id")
      .eq("id", parentId)
      .eq("ticket_id", ticketId)
      .eq("workspace_id", guard.workspace.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!parent) return { error: "That comment was not found." };
  }

  const members = await listWorkspaceMembers(guard.workspace.id);
  const mentioned = extractMentionedUserIds(prepared.body, members).filter(
    (id) => id !== guard.user.id,
  );

  const { error } = await guard.supabase.rpc("post_comment", {
    p_workspace_id: guard.workspace.id,
    p_ticket_id: ticketId,
    p_body: prepared.body,
    p_mentioned: mentioned,
    p_parent_id: parentId || null,
  });
  if (error) return { error: commentError(error.message) };

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  const names = members
    .filter((member) => mentioned.includes(member.user_id))
    .map((member) => mentionName(member));
  return {
    success: names.length
      ? `Comment posted. Tagged ${names.join(", ")}.`
      : parentId
        ? "Reply posted."
        : "Comment posted.",
    warning: prepared.warning ?? undefined,
  };
}

/** The author can rewrite their own comment. Mentions are saved again from the new text. */
export async function updateCommentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireCommenter(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const commentId = str(formData, "comment_id");
  if (!isUuid(commentId)) return { error: "That comment was not found." };

  const { data: comment } = await guard.supabase
    .from("comments")
    .select("id, author_id, ticket_id")
    .eq("id", commentId)
    .eq("workspace_id", guard.workspace.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!comment) return { error: "That comment was not found." };
  if (comment.author_id !== guard.user.id) {
    return { error: "Only the author can edit a comment." };
  }

  const prepared = await prepareComment(String(comment.ticket_id), str(formData, "body"), formData);
  if ("error" in prepared) return prepared;

  const members = await listWorkspaceMembers(guard.workspace.id);
  const mentioned = extractMentionedUserIds(prepared.body, members).filter(
    (id) => id !== guard.user.id,
  );

  const { error } = await guard.supabase.rpc("update_comment", {
    p_comment_id: commentId,
    p_body: prepared.body,
    p_mentioned: mentioned,
  });
  if (error) return { error: commentError(error.message) };

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  return { success: "Comment updated.", warning: prepared.warning ?? undefined };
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
  if (error) return { error: commentError(error.message) };
  if (!data?.length) return { error: "You are not allowed to delete that comment." };

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  return { success: "Comment deleted." };
}

/** Add or remove the signed-in person's emoji on a comment. */
export async function toggleCommentReactionAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireCommenter(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const commentId = str(formData, "comment_id");
  const emoji = str(formData, "emoji");
  if (!isUuid(commentId)) return { error: "That comment was not found." };
  if (!isCommentEmoji(emoji)) return { error: "Choose an emoji from the list." };

  const { data: comment } = await guard.supabase
    .from("comments")
    .select("id")
    .eq("id", commentId)
    .eq("workspace_id", guard.workspace.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!comment) return { error: "That comment was not found." };

  const { data: existing } = await guard.supabase
    .from("comment_reactions")
    .select("emoji")
    .eq("comment_id", commentId)
    .eq("user_id", guard.user.id)
    .eq("emoji", emoji)
    .maybeSingle();

  if (existing) {
    const { error } = await guard.supabase
      .from("comment_reactions")
      .delete()
      .eq("comment_id", commentId)
      .eq("user_id", guard.user.id)
      .eq("emoji", emoji);
    if (error) return { error: commentError(error.message) };
  } else {
    const { error } = await guard.supabase.from("comment_reactions").insert({
      comment_id: commentId,
      user_id: guard.user.id,
      emoji,
    });
    if (error) return { error: commentError(error.message) };
  }

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  return { success: existing ? "Reaction removed." : "Reaction added." };
}

/** Fresh comment list for the open ticket, so a new comment shows up immediately. */
export async function reloadTicketCommentsAction(
  workspaceSlug: string,
  ticketId: string,
): Promise<{ comments: CommentRow[] } | { error: string }> {
  const guard = await requireCommenter(workspaceSlug);
  if ("error" in guard) {
    return { error: guard.error ?? "You do not have access to comment here." };
  }
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };

  const { data: ticket } = await guard.supabase
    .from("tickets")
    .select("id")
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!ticket) return { error: "That ticket was not found." };

  const comments = await listTicketComments(ticketId, guard.user.id);
  return { comments };
}

async function prepareComment(
  ticketId: string,
  rawBody: string,
  formData: FormData,
): Promise<{ body: string; warning: string | null } | { error: string }> {
  const media = await finalizeTicketMedia({
    ticketId,
    description: rawBody,
    formData,
    inGallery: false,
  });
  const body = media.description ?? "";
  const invalid = validateCommentBody(body);
  if (invalid) return { error: invalid };
  return { body, warning: media.warning };
}

function commentError(message: string): string {
  if (message.includes("row-level security")) {
    return "You do not have permission to comment here.";
  }
  if (message.includes("comments_body_length")) {
    return "That comment is too large to save. Try a shorter note or fewer images.";
  }
  return message;
}
