export function needsIntakeReview(ticket: {
  source?: string | null;
  reviewed_at?: string | null;
}): boolean {
  return ticket.source === "intake" && !ticket.reviewed_at;
}

/** Intake ticket a teammate has already marked reviewed. Team-created tickets are neither. */
export function isReviewedIntake(ticket: {
  source?: string | null;
  reviewed_at?: string | null;
}): boolean {
  return ticket.source === "intake" && Boolean(ticket.reviewed_at);
}

export const BACKLOG_REVIEW_VIEWS = [
  { id: "all", label: "All" },
  { id: "needs_review", label: "Needs review" },
  { id: "reviewed", label: "Reviewed" },
] as const;

export type BacklogReviewView = (typeof BACKLOG_REVIEW_VIEWS)[number]["id"];

export function matchesBacklogReviewView(
  ticket: { source?: string | null; reviewed_at?: string | null },
  view: BacklogReviewView,
): boolean {
  if (view === "needs_review") return needsIntakeReview(ticket);
  if (view === "reviewed") return isReviewedIntake(ticket);
  return true;
}
