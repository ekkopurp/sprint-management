import type {
  InviteStatus,
  SprintStatus,
  TicketPriority,
  TicketSize,
  TicketType,
  WorkspaceRole,
} from "@/types/database";

/** View-model stubs for later phases — keep thin in Phase 0. */
export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
};

export type TicketListItem = {
  id: string;
  number: number;
  title: string;
  ticket_type: TicketType;
  priority: TicketPriority;
  size: TicketSize | null;
  points: number | null;
  stage_id: string;
  sprint_id: string | null;
  epic_id: string | null;
};

export type SprintSummary = {
  id: string;
  name: string;
  status: SprintStatus;
  starts_on: string | null;
  ends_on: string | null;
};

/** Locked default kanban stage names (seeded on workspace create). */
export const DEFAULT_KANBAN_STAGES = [
  { position: 1, name: "To Do", is_done: false },
  { position: 2, name: "In Progress", is_done: false },
  { position: 3, name: "Staging/QA", is_done: false },
  { position: 4, name: "PR for Review", is_done: false },
  { position: 5, name: "Waiting for Deploy", is_done: false },
  { position: 6, name: "Deployed (PO to Check)", is_done: false },
  { position: 7, name: "Done", is_done: true },
] as const;

/** Workspace row as used by the switcher / layout. */
export type WorkspaceListItem = {
  id: string;
  name: string;
  slug: string;
  archived_at: string | null;
  role: WorkspaceRole;
};

export type WorkspaceAccess = WorkspaceListItem & {
  created_by: string | null;
};

export type AppUserRow = {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  is_super_admin: boolean;
  created_at: string;
};

export type UserMembershipRow = {
  member_id: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  archived_at: string | null;
  role: WorkspaceRole;
};

/** One membership, tagged with the account it belongs to. */
export type AdminMembershipRow = UserMembershipRow & {
  user_id: string;
};

/** A pending invite across any workspace, for the Super Admin directory. */
export type AdminPendingInvite = {
  id: string;
  email: string;
  role: WorkspaceRole;
  expires_at: string;
  workspace_id: string;
  workspace_name: string;
  workspace_slug: string;
  archived_at: string | null;
};

export type AdminWorkspaceRow = {
  id: string;
  name: string;
  slug: string;
  created_by: string | null;
  creator_label: string;
  archived_at: string | null;
  created_at: string;
  member_count: number;
};

export type MemberRow = {
  id: string;
  user_id: string;
  role: WorkspaceRole;
  created_at: string;
  email: string;
  display_name: string | null;
  /** Public profile photo URL when set; assignee chips fall back to initials. */
  avatar_url: string | null;
};

export type PendingInviteRow = {
  id: string;
  email: string;
  role: WorkspaceRole;
  status: InviteStatus;
  expires_at: string;
  created_at: string;
};

export type MyPendingInvite = {
  invite_id: string;
  workspace_name: string;
  workspace_slug: string;
  role: WorkspaceRole;
  expires_at: string;
};

export type InvitePreview = {
  invite_id: string;
  workspace_name: string;
  workspace_slug: string;
  workspace_archived: boolean;
  role: WorkspaceRole;
  invited_email: string;
  status: InviteStatus;
  expires_at: string;
  email_matches: boolean;
  already_member: boolean;
};

export type ActionState = {
  error?: string;
  success?: string;
  /** Non-blocking note (e.g. ticket saved but assignees could not be written). */
  warning?: string;
  /** Description HTML after image uploads, so the editor can drop temporary blob URLs. */
  description?: string | null;
  inviteLink?: string;
  inviteEmail?: string;
  inviteLinks?: string[];
} | null;

export type SprintOption = {
  id: string;
  name: string;
  status: SprintStatus;
};

export type EpicOption = { id: string; title: string; archived?: boolean; color?: string | null };

/** What a board card needs to show its epic. */
export type BoardEpic = { id: string; title: string; color: string | null; archived: boolean };

export type EpicRecord = {
  id: string;
  title: string;
  description: string | null;
  owner_id: string | null;
  target_date: string | null;
  color: string | null;
  archived_at: string | null;
  created_at: string;
};

/** Ticket / point totals for an epic: same shape as a sprint's, "done" = in a finished stage. */
export type EpicTotals = SprintTotals;

/** A ticket as listed on an epic page. */
export type EpicTicket = {
  id: string;
  number: number;
  title: string;
  ticket_type: TicketType;
  priority: TicketPriority;
  size: TicketSize | null;
  points: number | null;
  stage_id: string;
  sprint_id: string | null;
  assignee_ids: string[];
};

export type TagOption = { id: string; name: string; color: string };

/** A workspace sprint group. Archived groups stay on tickets but leave the filter bar. */
export type SprintGroupOption = { id: string; name: string; archived: boolean };

export type BacklogTicket = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  ticket_type: TicketType;
  priority: TicketPriority;
  size: TicketSize | null;
  points: number | null;
  stage_id: string;
  sprint_id: string | null;
  epic_id: string | null;
  /** Every assigned member (optional — empty means unassigned). */
  assignee_ids: string[];
  reporter_id: string | null;
  /** Board / backlog list order within a sprint (or the general backlog). */
  position: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  tag_ids: string[];
  sprint_group_ids: string[];
  source?: string | null;
  reviewed_at?: string | null;
  request_count?: number | null;
  submitter_name?: string | null;
  submitter_email?: string | null;
};

export type CommentReaction = {
  emoji: string;
  count: number;
  /** True when the signed-in person already used this emoji on the comment. */
  reacted: boolean;
  /** Display names of the people who used this emoji, in the order they reacted. */
  names: string[];
};

export type CommentRow = {
  id: string;
  author_id: string;
  author_label: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  parent_id: string | null;
  reactions: CommentReaction[];
};

export type StageRow = {
  id: string;
  name: string;
  position: number;
  is_done: boolean;
};

export type SprintRecord = {
  id: string;
  name: string;
  goal: string | null;
  status: SprintStatus;
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
};

export type SprintTotals = {
  tickets: number;
  points: number;
  doneTickets: number;
  donePoints: number;
};

/** A card on the sprint board. Server order is the display order (stage, position, number). */
export type BoardTicket = {
  id: string;
  number: number;
  title: string;
  ticket_type: TicketType;
  priority: TicketPriority;
  size: TicketSize | null;
  points: number | null;
  stage_id: string;
  sprint_id: string | null;
  assignee_ids: string[];
  epic_id: string | null;
  sprint_group_ids: string[];
  source?: string | null;
  reviewed_at?: string | null;
};

export type BacklogCandidate = {
  id: string;
  number: number;
  title: string;
  ticket_type: TicketType;
  priority: TicketPriority;
  size: TicketSize | null;
  sprint_group_ids: string[];
};
