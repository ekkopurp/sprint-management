export function needsIntakeReview(ticket: {
  source?: string | null;
  reviewed_at?: string | null;
}): boolean {
  return ticket.source === "intake" && !ticket.reviewed_at;
}
