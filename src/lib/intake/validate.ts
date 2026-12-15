import { isTicketType, isUuid } from "@/lib/tickets/options";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/tickets/validate";
import type { TicketType } from "@/types/database";
import { htmlToPlainText, sanitizeIntakeHtml } from "@/lib/intake/sanitize";

export const SUBMITTER_NAME_MAX = 80;
export const SUBMITTER_EMAIL_MAX = 254;
export const ADDENDUM_MAX = 5000;
export const INTAKE_DESCRIPTION_MAX = DESCRIPTION_MAX;
export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export const ATTACHMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type IntakeFieldErrors = Partial<
  Record<
    | "submitterName"
    | "submitterEmail"
    | "workspaceId"
    | "title"
    | "ticketType"
    | "epicId"
    | "description"
    | "attachments"
    | "body",
    string
  >
>;

export type IntakeTicketInput = {
  submitterName: string;
  submitterEmail: string;
  workspaceId: string;
  title: string;
  ticketType: TicketType;
  epicId: string | null;
  descriptionHtml: string;
  descriptionText: string;
};

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  const email = value.trim();
  return (
    email.length >= 3 &&
    email.length <= SUBMITTER_EMAIL_MAX &&
    EMAIL_RE.test(email) &&
    !email.includes("..")
  );
}

export function parseSubmitter(
  nameRaw: string,
  emailRaw: string,
): { ok: true; name: string; email: string } | { ok: false; errors: IntakeFieldErrors } {
  const errors: IntakeFieldErrors = {};
  const name = nameRaw.trim().replace(/\s+/g, " ");
  if (!name) errors.submitterName = "Enter your name.";
  else if (name.length > SUBMITTER_NAME_MAX) {
    errors.submitterName = `Name can be at most ${SUBMITTER_NAME_MAX} characters.`;
  }

  const email = emailRaw.trim();
  if (!email) errors.submitterEmail = "Enter your email.";
  else if (!isValidEmail(email)) errors.submitterEmail = "Enter a valid email address.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, name, email: normalizeEmail(email) };
}

export function parseIntakeTicket(input: {
  submitterName: string;
  submitterEmail: string;
  workspaceId: string;
  title: string;
  ticketType: string;
  epicId: string;
  description: string;
}): { ok: true; value: IntakeTicketInput } | { ok: false; errors: IntakeFieldErrors } {
  const errors: IntakeFieldErrors = {};
  const submitter = parseSubmitter(input.submitterName, input.submitterEmail);
  if (!submitter.ok) Object.assign(errors, submitter.errors);

  const workspaceId = input.workspaceId.trim();
  if (!workspaceId || !isUuid(workspaceId)) errors.workspaceId = "Choose a workspace.";

  const title = input.title.trim().replace(/\s+/g, " ");
  if (!title) errors.title = "Enter a ticket title.";
  else if (title.length > TITLE_MAX) {
    errors.title = `Title can be at most ${TITLE_MAX} characters.`;
  }

  if (!isTicketType(input.ticketType)) errors.ticketType = "Choose a ticket type.";

  const epicRaw = input.epicId.trim();
  let epicId: string | null = null;
  if (epicRaw) {
    if (!isUuid(epicRaw)) errors.epicId = "Choose an epic from the list.";
    else epicId = epicRaw;
  }

  const descriptionHtml = sanitizeIntakeHtml(input.description);
  const descriptionText = htmlToPlainText(descriptionHtml);
  if (!descriptionText) errors.description = "Describe the work.";
  else if (descriptionHtml.length > INTAKE_DESCRIPTION_MAX) {
    errors.description = `Description can be at most ${INTAKE_DESCRIPTION_MAX} characters.`;
  }

  if (Object.keys(errors).length || !submitter.ok || !isTicketType(input.ticketType)) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      submitterName: submitter.name,
      submitterEmail: submitter.email,
      workspaceId,
      title,
      ticketType: input.ticketType,
      epicId,
      descriptionHtml,
      descriptionText,
    },
  };
}

export function parseAddendumBody(raw: string): { ok: true; body: string } | { ok: false; error: string } {
  const body = raw.trim();
  if (!body) return { ok: false, error: "Add the context you want included." };
  if (body.length > ADDENDUM_MAX) {
    return { ok: false, error: `Addendum can be at most ${ADDENDUM_MAX} characters.` };
  }
  return { ok: true, body };
}

export function validateAttachment(file: { name: string; type: string; size: number }): string | null {
  if (!file.name.trim()) return "Each attachment needs a file name.";
  if (!(ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
    return `${file.name} is not a supported image or document.`;
  }
  if (file.size <= 0) return `${file.name} is empty.`;
  if (file.size > MAX_ATTACHMENT_BYTES) return `${file.name} is larger than 10 MB.`;
  return null;
}

const VISUAL_RE =
  /\b(screenshot|screen|page|button|ui|layout|display|image|mockup|visual|modal|icon|colour|color|click|form)\b/i;

export function mentionsVisualDetail(text: string): boolean {
  return VISUAL_RE.test(text);
}

export function missingAttachmentWarning(descriptionText: string, attachmentCount: number): string | null {
  if (attachmentCount > 0) return null;
  if (!mentionsVisualDetail(descriptionText)) return null;
  return "This description refers to a screen or other visual detail. Attach a screenshot or supporting document if you have one.";
}

/** Requests = original request (1) + unique upvotes + addendums. */
export function computeRequestCount(upvoteCount: number, addendumCount: number, includeOriginal = true): number {
  return (includeOriginal ? 1 : 0) + Math.max(0, upvoteCount) + Math.max(0, addendumCount);
}
