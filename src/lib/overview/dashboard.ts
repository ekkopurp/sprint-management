/** Pure helpers for the signed-in user's workspace overview dashboard. */

export type OverviewTicket = {
  id: string;
  number: number;
  title: string;
  points: number | null;
  stage_id: string;
  epic_id: string | null;
  assignee_ids: string[];
  archived_at: string | null;
};

export type OverviewEpic = {
  id: string;
  title: string;
  color: string | null;
  archived_at: string | null;
};

export type AssignedTicketSummary = {
  count: number;
  points: number;
  tickets: OverviewTicket[];
};

export type MyEpicSummary = {
  id: string;
  title: string;
  color: string | null;
  archived: boolean;
  completed: number;
  total: number;
  /** completed tickets / total tickets in the epic, as a 0–100 percentage. */
  percent: number;
};

export type OverviewComment = {
  id: string;
  ticket_id: string;
  author_id: string;
  body: string;
  created_at: string;
  deleted_at: string | null;
};

export type LaterComment = {
  ticket_id: string;
  author_id: string;
  created_at: string;
  deleted_at: string | null;
};

export type OpenCommentItem = {
  id: string;
  ticket_id: string;
  ticket_number: number;
  ticket_title: string;
  author_label: string;
  body: string;
  created_at: string;
};

/** Incomplete = not archived and not sitting in a stage marked finished. */
export function summarizeAssignedTickets(
  tickets: readonly OverviewTicket[],
  userId: string,
  doneStageIds: ReadonlySet<string>,
): AssignedTicketSummary {
  const mine = tickets
    .filter(
      (ticket) =>
        !ticket.archived_at &&
        ticket.assignee_ids.includes(userId) &&
        !doneStageIds.has(ticket.stage_id),
    )
    .sort((a, b) => a.number - b.number);

  return {
    count: mine.length,
    points: mine.reduce((sum, ticket) => sum + (ticket.points ?? 0), 0),
    tickets: mine,
  };
}

/**
 * Epics that contain at least one ticket (complete or incomplete) assigned to the user.
 * Progress is completed tickets / total tickets in that epic.
 */
export function summarizeMyEpics(
  tickets: readonly OverviewTicket[],
  epics: readonly OverviewEpic[],
  userId: string,
  doneStageIds: ReadonlySet<string>,
): MyEpicSummary[] {
  const openTickets = tickets.filter((ticket) => !ticket.archived_at);
  const epicIds = new Set(
    openTickets
      .filter((ticket) => ticket.epic_id && ticket.assignee_ids.includes(userId))
      .map((ticket) => ticket.epic_id as string),
  );

  return epics
    .filter((epic) => epicIds.has(epic.id))
    .map((epic) => {
      const inEpic = openTickets.filter((ticket) => ticket.epic_id === epic.id);
      const completed = inEpic.filter((ticket) => doneStageIds.has(ticket.stage_id)).length;
      const total = inEpic.length;
      return {
        id: epic.id,
        title: epic.title,
        color: epic.color,
        archived: Boolean(epic.archived_at),
        completed,
        total,
        percent: total === 0 ? 0 : Math.round((completed / total) * 100),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** A mention is replied when the mentioned user later commented on the same ticket. */
export function hasUserReplied(
  comment: Pick<OverviewComment, "ticket_id" | "created_at">,
  userId: string,
  laterComments: readonly LaterComment[],
): boolean {
  return laterComments.some(
    (later) =>
      !later.deleted_at &&
      later.author_id === userId &&
      later.ticket_id === comment.ticket_id &&
      later.created_at > comment.created_at,
  );
}

export function isOpenMention(input: {
  comment: OverviewComment;
  userId: string;
  mentionedCommentIds: ReadonlySet<string>;
  laterComments: readonly LaterComment[];
  reactedCommentIds: ReadonlySet<string>;
  dismissedCommentIds: ReadonlySet<string>;
}): boolean {
  const { comment, userId } = input;
  if (comment.deleted_at) return false;
  if (!input.mentionedCommentIds.has(comment.id)) return false;
  if (comment.author_id === userId) return false;
  if (input.dismissedCommentIds.has(comment.id)) return false;
  if (input.reactedCommentIds.has(comment.id)) return false;
  if (hasUserReplied(comment, userId, input.laterComments)) return false;
  return true;
}

export function selectOpenComments<T extends OverviewComment>(
  comments: readonly T[],
  input: {
    userId: string;
    mentionedCommentIds: ReadonlySet<string>;
    laterComments: readonly LaterComment[];
    reactedCommentIds: ReadonlySet<string>;
    dismissedCommentIds: ReadonlySet<string>;
  },
): T[] {
  return comments
    .filter((comment) => isOpenMention({ comment, ...input }))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseIdList(value: string | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const part of value.split(",")) {
    const id = part.trim();
    if (!UUID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= 150) break;
  }
  return ids;
}

export function addIdToList(existing: readonly string[], id: string): string[] {
  return [id, ...existing.filter((item) => item !== id)].slice(0, 150);
}

export function dismissedCookieName(userId: string): string {
  return `overview_dismissed_${userId}`;
}

export function reactedCookieName(userId: string): string {
  return `overview_reacted_${userId}`;
}
