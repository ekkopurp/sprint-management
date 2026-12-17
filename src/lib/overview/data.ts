import { cookies } from "next/headers";
import {
  dismissedCookieName,
  parseIdList,
  reactedCookieName,
  selectOpenComments,
  summarizeAssignedTickets,
  summarizeMyEpics,
  type AssignedTicketSummary,
  type LaterComment,
  type MyEpicSummary,
  type OpenCommentItem,
  type OverviewComment,
  type OverviewEpic,
  type OverviewTicket,
} from "@/lib/overview/dashboard";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/workspaces/data";
import { loadAssigneeIdsByTicket } from "@/lib/tickets/assignees";
import { memberLabel } from "@/lib/format";

const TICKET_LIMIT = 1000;

export type OverviewDashboard = {
  assigned: AssignedTicketSummary;
  epics: MyEpicSummary[];
  comments: OpenCommentItem[];
  displayName: string;
};

export async function loadOverviewDashboard(
  workspaceId: string,
  userId: string,
): Promise<OverviewDashboard> {
  const supabase = await createClient();
  const commentsPromise = loadOpenComments(workspaceId, userId);

  const [{ data: stageRows }, { data: ticketRows }, { data: epicRows }, profile] =
    await Promise.all([
      supabase
        .from("kanban_stages")
        .select("id, is_done")
        .eq("workspace_id", workspaceId),
      supabase
        .from("tickets")
        .select("id, number, title, points, stage_id, epic_id, assignee_id, archived_at")
        .eq("workspace_id", workspaceId)
        .is("archived_at", null)
        .limit(TICKET_LIMIT),
      supabase
        .from("epics")
        .select("id, title, color, archived_at")
        .eq("workspace_id", workspaceId),
      getCurrentProfile(),
    ]);

  const doneStageIds = new Set(
    ((stageRows ?? []) as { id: string; is_done: boolean }[])
      .filter((stage) => stage.is_done)
      .map((stage) => stage.id),
  );

  const rawTickets = (ticketRows ?? []) as {
    id: string;
    number: number;
    title: string;
    points: number | null;
    stage_id: string;
    epic_id: string | null;
    assignee_id: string | null;
    archived_at: string | null;
  }[];

  const [{ byTicketId }, comments] = await Promise.all([
    loadAssigneeIdsByTicket(
      supabase,
      rawTickets.map((ticket) => ticket.id),
    ),
    commentsPromise,
  ]);

  const tickets: OverviewTicket[] = rawTickets.map((ticket) => {
    const assigneeIds = byTicketId.get(ticket.id) ?? [];
    if (ticket.assignee_id && !assigneeIds.includes(ticket.assignee_id)) {
      assigneeIds.push(ticket.assignee_id);
    }
    return {
      id: ticket.id,
      number: ticket.number,
      title: ticket.title,
      points: ticket.points,
      stage_id: ticket.stage_id,
      epic_id: ticket.epic_id,
      assignee_ids: assigneeIds,
      archived_at: ticket.archived_at,
    };
  });

  return {
    assigned: summarizeAssignedTickets(tickets, userId, doneStageIds),
    epics: summarizeMyEpics(tickets, (epicRows ?? []) as OverviewEpic[], userId, doneStageIds),
    comments,
    displayName: profile?.display_name || profile?.email || "there",
  };
}

async function loadOpenComments(
  workspaceId: string,
  userId: string,
): Promise<OpenCommentItem[]> {
  const supabase = await createClient();
  const { data: mentionRows } = await supabase
    .from("comment_mentions")
    .select("comment_id")
    .eq("mentioned_user_id", userId);

  const mentionedIds = [...new Set((mentionRows ?? []).map((row) => row.comment_id as string))];
  if (!mentionedIds.length) return [];

  const { data: commentRows } = await supabase
    .from("comments")
    .select("id, ticket_id, author_id, body, created_at, deleted_at")
    .eq("workspace_id", workspaceId)
    .in("id", mentionedIds)
    .is("deleted_at", null);

  const comments = (commentRows ?? []) as OverviewComment[];
  if (!comments.length) return [];

  const ticketIds = [...new Set(comments.map((comment) => comment.ticket_id))];
  const [{ data: ticketRows }, { data: laterRows }, reactedCommentIds, cookieStore] =
    await Promise.all([
      supabase
        .from("tickets")
        .select("id, number, title")
        .eq("workspace_id", workspaceId)
        .in("id", ticketIds),
      supabase
        .from("comments")
        .select("ticket_id, author_id, created_at, deleted_at")
        .eq("workspace_id", workspaceId)
        .eq("author_id", userId)
        .in("ticket_id", ticketIds)
        .is("deleted_at", null),
      loadReactedCommentIds(userId, comments.map((comment) => comment.id)),
      cookies(),
    ]);

  const dismissedCommentIds = new Set(
    parseIdList(cookieStore.get(dismissedCookieName(userId))?.value),
  );
  const ticketsById = new Map(
    ((ticketRows ?? []) as { id: string; number: number; title: string }[]).map((ticket) => [
      ticket.id,
      ticket,
    ]),
  );

  const authorIds = [...new Set(comments.map((comment) => comment.author_id))];
  const { data: authors } = await supabase
    .from("profiles")
    .select("id, email, display_name")
    .in("id", authorIds);
  const authorLabel = new Map(
    ((authors ?? []) as { id: string; email: string; display_name: string | null }[]).map(
      (author) => [author.id, memberLabel(author)],
    ),
  );

  const open = selectOpenComments(comments, {
    userId,
    mentionedCommentIds: new Set(mentionedIds),
    laterComments: (laterRows ?? []) as LaterComment[],
    reactedCommentIds,
    dismissedCommentIds,
  });

  return open.flatMap((comment) => {
    const ticket = ticketsById.get(comment.ticket_id);
    if (!ticket) return [];
    return [
      {
        id: comment.id,
        ticket_id: comment.ticket_id,
        ticket_number: ticket.number,
        ticket_title: ticket.title,
        author_label: authorLabel.get(comment.author_id) ?? "Someone",
        body: comment.body,
        created_at: comment.created_at,
      },
    ];
  });
}

/** Comment ids the current user has reacted to, from the reactions table or the fallback cookie. */
export async function loadReactedCommentIds(
  userId: string,
  commentIds: readonly string[],
): Promise<Set<string>> {
  const cookieStore = await cookies();
  const fromCookie = parseIdList(cookieStore.get(reactedCookieName(userId))?.value);
  if (!commentIds.length) return new Set(fromCookie);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comment_reactions")
    .select("comment_id")
    .eq("user_id", userId)
    .in("comment_id", [...commentIds]);

  if (error) return new Set(fromCookie);
  return new Set([
    ...fromCookie,
    ...((data ?? []) as { comment_id: string }[]).map((row) => row.comment_id),
  ]);
}

export async function commentMentionsUser(
  commentId: string,
  userId: string,
  workspaceId: string,
): Promise<boolean> {
  const supabase = await createClient();
  const { data: comment } = await supabase
    .from("comments")
    .select("id")
    .eq("id", commentId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!comment) return false;

  const { data: mention } = await supabase
    .from("comment_mentions")
    .select("comment_id")
    .eq("comment_id", commentId)
    .eq("mentioned_user_id", userId)
    .maybeSingle();
  return Boolean(mention);
}
