import type { InviteStatus, WorkspaceRole } from "@/types/database";

/** Invite links stay valid for 14 days (plan: ~7–14 days). */
export const INVITE_TTL_DAYS = 14;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

export function inviteExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export type EffectiveInviteStatus = InviteStatus;

/** A pending invite past its expiry date is shown/treated as expired. */
export function effectiveInviteStatus(
  invite: { status: InviteStatus; expires_at: string },
  now: Date = new Date(),
): EffectiveInviteStatus {
  if (
    invite.status === "pending" &&
    new Date(invite.expires_at).getTime() <= now.getTime()
  ) {
    return "expired";
  }
  return invite.status;
}

export function buildInviteUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/invite/${token}`;
}

export const INVITE_ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: "Please sign in first.",
  invite_not_found: "This invite link is not valid.",
  invite_already_used: "This invite has already been used.",
  invite_revoked: "This invite was cancelled by a workspace admin.",
  invite_expired: "This invite has expired. Ask an admin to send a new link.",
  invite_email_mismatch:
    "This invite was sent to a different email address than the one you are signed in with.",
  workspace_archived: "This workspace is archived, so it cannot be joined.",
};

/** Maps a Postgres exception message from accept_invite* to plain language. */
export function inviteErrorMessage(message: string | undefined | null): string {
  if (!message) return "Could not accept the invite. Please try again.";
  return (
    INVITE_ERROR_MESSAGES[message.trim()] ??
    "Could not accept the invite. Please try again."
  );
}

export function describeRole(role: WorkspaceRole): string {
  switch (role) {
    case "admin":
      return "Admin — manage members, roles, settings, and archiving";
    case "edit":
      return "Edit — create and change tickets and sprints";
    case "view":
      return "View — read everything and post comments";
  }
}
