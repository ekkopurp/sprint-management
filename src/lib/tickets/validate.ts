import type { TicketSize } from "@/lib/points";
import type { TicketPriority, TicketType } from "@/types/database";
import {
  isTicketPriority,
  isTicketSize,
  isTicketType,
  isUuid,
} from "@/lib/tickets/options";
import { parseSprintGroupIds } from "@/lib/sprint-groups/rules";
import { htmlToPlainText, looksLikeHtml, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import { descriptionTextLength } from "@/lib/tickets/description-images";
import { parseTicketTags, type NewTagInput } from "@/lib/tickets/tags";

export const TITLE_MAX = 200;
/** Visible description text. Pasted images are stored separately and are not included. */
export const DESCRIPTION_MAX = 100_000;
/** Stored HTML, including image addresses, after pasted images have been saved. */
export const DESCRIPTION_STORED_MAX = 200_000;

export type TicketInput = {
  title: string;
  description: string | null;
  ticket_type: TicketType;
  priority: TicketPriority;
  size: TicketSize | null;
  sprint_id: string | null;
  epic_id: string | null;
  /** Zero or more workspace members. Empty = unassigned (allowed in sprints). */
  assignee_ids: string[];
  /** Existing workspace tags selected on the ticket. */
  tagIds: string[];
  /** Brand-new tags to create (name + palette color) and link. */
  newTags: NewTagInput[];
  /**
   * Selected sprint groups. Null means the picker was not on the form,
   * so the ticket's current groups should be left as they are.
   */
  sprintGroupIds: string[] | null;
};

export type TicketInputResult =
  | { ok: true; value: TicketInput }
  | { ok: false; error: string };

function optionalUuid(
  raw: string,
  label: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = raw.trim();
  if (!value) return { ok: true, value: null };
  if (!isUuid(value)) return { ok: false, error: `Choose a valid ${label}.` };
  return { ok: true, value };
}

/** Unique valid UUIDs from multi-select (assignee checkboxes). Empty is OK. */
export function parseAssigneeIds(
  raw: readonly string[],
): { ok: true; ids: string[] } | { ok: false; error: string } {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    const id = value.trim();
    if (!id) continue;
    if (!isUuid(id)) return { ok: false, error: "Choose a valid assignee." };
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return { ok: true, ids };
}

/**
 * Validates the create/edit ticket form.
 * `get` reads one field; `getAll` reads multi-value fields (assignee_ids, tag_ids, …).
 */
export function parseTicketInput(
  get: (key: string) => string,
  getAll: (key: string) => string[] = () => [],
): TicketInputResult {
  const title = get("title").trim().replace(/\s+/g, " ");
  if (!title) return { ok: false, error: "Give the ticket a title." };
  if (title.length > TITLE_MAX) {
    return { ok: false, error: `Title can be at most ${TITLE_MAX} characters.` };
  }

  const description = get("description").trim();
  // Count the words the person typed. A pasted screenshot is image data inside the
  // HTML and is saved as an attachment, so it must not use up this allowance.
  if (descriptionTextLength(description) > DESCRIPTION_MAX) {
    return {
      ok: false,
      error: `Description can be at most ${DESCRIPTION_MAX} characters. Pasted images do not count toward that limit.`,
    };
  }

  const ticketType = get("ticket_type");
  if (!isTicketType(ticketType)) {
    return { ok: false, error: "Choose a ticket type." };
  }

  const priority = get("priority");
  if (!isTicketPriority(priority)) {
    return { ok: false, error: "Choose a priority (high, medium or low)." };
  }

  const sizeRaw = get("size");
  if (sizeRaw && !isTicketSize(sizeRaw)) {
    return { ok: false, error: "Choose a size from XS to XL, or leave it blank." };
  }

  const sprint = optionalUuid(get("sprint_id"), "sprint");
  if (!sprint.ok) return sprint;
  const epic = optionalUuid(get("epic_id"), "epic");
  if (!epic.ok) return epic;

  // Prefer multi-select assignee_ids; fall back to legacy single assignee_id.
  const multi = parseAssigneeIds(getAll("assignee_ids"));
  if (!multi.ok) return multi;
  let assignee_ids = multi.ids;
  if (!assignee_ids.length) {
    const legacy = optionalUuid(get("assignee_id"), "assignee");
    if (!legacy.ok) return legacy;
    if (legacy.value) assignee_ids = [legacy.value];
  }

  const tags = parseTicketTags(get, getAll);
  if (!tags.ok) return tags;

  const sprintGroups = parseSprintGroupIds(get, getAll);
  if (!sprintGroups.ok) return sprintGroups;

  return {
    ok: true,
    value: {
      title,
      description: description || null,
      ticket_type: ticketType,
      priority,
      size: sizeRaw ? (sizeRaw as TicketSize) : null,
      sprint_id: sprint.value,
      epic_id: epic.value,
      assignee_ids,
      tagIds: tags.tagIds,
      newTags: tags.newTags,
      sprintGroupIds: sprintGroups.ids,
    },
  };
}

/**
 * A comment must say something or include an image.
 * Formatting and images are allowed; there is no short character cap.
 */
export function validateCommentBody(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "Write something before posting.";
  const body = looksLikeHtml(trimmed) ? sanitizeIntakeHtml(trimmed) : trimmed;
  if (!body) return "Write something before posting.";
  const visible = looksLikeHtml(body) ? htmlToPlainText(body) : body.trim();
  if (!visible && !/<img\b/i.test(body)) return "Write something before posting.";
  if (body.length > DESCRIPTION_STORED_MAX) {
    return "That comment is too large to save. Try a shorter note or fewer images.";
  }
  return null;
}

export const NAME_MAX = 80;

/** Sprint / epic name: trimmed, 1..NAME_MAX characters. Returns the clean name or an error. */
export function parseShortName(
  raw: string,
  label: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: `Give the ${label} a name.` };
  if (name.length > NAME_MAX) {
    return { ok: false, error: `The ${label} name can be at most ${NAME_MAX} characters.` };
  }
  return { ok: true, name };
}
