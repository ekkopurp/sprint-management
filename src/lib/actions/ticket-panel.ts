"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { canAdmin, canComment } from "@/lib/rbac";
import { listTicketComments } from "@/lib/tickets/data";
import { isUuid } from "@/lib/tickets/options";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getWorkspaceAccess } from "@/lib/workspaces/data";
import type { CommentRow } from "@/types/app";

export type TicketAttachmentView = {
  id: string;
  file_name: string;
  mime_type: string;
  url: string | null;
};

export type TicketPanelData = {
  attachments: TicketAttachmentView[];
  comments: CommentRow[];
  currentUserId: string;
  isAdmin: boolean;
  canComment: boolean;
};

/** Images and comments for the ticket modal. Images use a stable app URL. */
export async function loadTicketPanelAction(
  workspaceSlug: string,
  ticketId: string,
): Promise<TicketPanelData | { error: string }> {
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };
  const [workspace, user] = await Promise.all([
    getWorkspaceAccess(workspaceSlug),
    getCurrentUser(),
  ]);
  if (!workspace || !user) return { error: "That ticket was not found." };

  const supabase = await createClient();
  const { data: ticket } = await supabase
    .from("tickets")
    .select("id")
    .eq("id", ticketId)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (!ticket) return { error: "That ticket was not found." };

  const [comments, attachmentRows] = await Promise.all([
    listTicketComments(ticketId, user.id),
    supabase
      .from("ticket_attachments")
      .select("id, file_name, mime_type, storage_path")
      .eq("ticket_id", ticketId)
      .eq("in_gallery", true)
      .order("created_at", { ascending: true }),
  ]);

  const attachments: TicketAttachmentView[] = [];
  let admin: ReturnType<typeof createAdminClient> | null = null;
  for (const row of attachmentRows.data ?? []) {
    const mime = String(row.mime_type ?? "");
    const id = String(row.id);
    if (mime.startsWith("image/")) {
      attachments.push({
        id,
        file_name: String(row.file_name),
        mime_type: mime,
        url: `/api/ticket-images/${id}`,
      });
      continue;
    }
    let url: string | null = null;
    try {
      admin ??= createAdminClient();
      const { data } = await admin.storage
        .from("ticket-attachments")
        .createSignedUrl(String(row.storage_path), 60 * 10);
      url = data?.signedUrl ?? null;
    } catch {
      url = null;
    }
    attachments.push({
      id,
      file_name: String(row.file_name),
      mime_type: mime,
      url,
    });
  }

  return {
    attachments,
    comments,
    currentUserId: user.id,
    isAdmin: canAdmin(workspace.role),
    canComment: canComment(workspace.role) && !workspace.archived_at,
  };
}
