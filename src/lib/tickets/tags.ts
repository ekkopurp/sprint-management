import type { SupabaseClient } from "@supabase/supabase-js";
import type { TagOption } from "@/types/app";

export const TAG_NAME_MAX = 30;
export const MAX_TAGS_PER_TICKET = 10;

/** Preset palette for color-coded tags (same accents as epics). */
export const TAG_COLORS = [
  { value: "#0d9488", label: "Teal" },
  { value: "#2563eb", label: "Blue" },
  { value: "#7c3aed", label: "Violet" },
  { value: "#db2777", label: "Pink" },
  { value: "#dc2626", label: "Red" },
  { value: "#d97706", label: "Amber" },
  { value: "#16a34a", label: "Green" },
  { value: "#475569", label: "Slate" },
] as const;

export type TagColor = (typeof TAG_COLORS)[number]["value"];

export function isTagColor(value: unknown): value is TagColor {
  return typeof value === "string" && TAG_COLORS.some((c) => c.value === value);
}

/** Round-robin palette pick from an existing count (or a name hash). */
export function nextTagColor(seed: number | string): TagColor {
  if (typeof seed === "number") {
    const idx = ((seed % TAG_COLORS.length) + TAG_COLORS.length) % TAG_COLORS.length;
    return TAG_COLORS[idx].value;
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length].value;
}

export const TAGS_UNAVAILABLE_NOTICE =
  "Colored tags are unavailable until you apply supabase/migrations/20261208120000_tag_colors.sql in the Supabase SQL Editor, then run: NOTIFY pgrst, 'reload schema'; Tickets still appear in the backlog with or without tags.";

export const TAGS_SAVE_WARNING =
  "Tags could not be saved (table public.tags / ticket_tags missing or schema cache stale). The ticket was saved and still appears in the backlog. Apply supabase/migrations/20261208120000_tag_colors.sql, then run: NOTIFY pgrst, 'reload schema';";

export function isTagsUnavailableError(message: string): boolean {
  const lower = message.toLowerCase();
  const mentionsTags =
    lower.includes("ticket_tags") ||
    lower.includes(" public.tags") ||
    lower.includes("'public.tags'") ||
    lower.includes('"public.tags"') ||
    (lower.includes("tags") && lower.includes("schema cache"));
  return (
    mentionsTags &&
    (lower.includes("schema cache") ||
      lower.includes("does not exist") ||
      lower.includes("could not find the table") ||
      lower.includes("relation") ||
      lower.includes("not find"))
  );
}

export type ParsedTags =
  | { ok: true; names: string[] }
  | { ok: false; error: string };

/**
 * "Frontend, #urgent , frontend" → ["Frontend", "urgent"].
 * Kept for filters / legacy free-text; ticket forms now use the chip picker.
 */
export function parseTagNames(raw: string): ParsedTags {
  const seen = new Set<string>();
  const names: string[] = [];

  for (const piece of raw.split(/[,\n]/)) {
    const name = piece.trim().replace(/^#+/, "").trim().replace(/\s+/g, " ");
    if (!name) continue;
    if (name.length > TAG_NAME_MAX) {
      return {
        ok: false,
        error: `Tags can be at most ${TAG_NAME_MAX} characters ("${name.slice(0, 12)}…" is too long).`,
      };
    }
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }

  if (names.length > MAX_TAGS_PER_TICKET) {
    return {
      ok: false,
      error: `A ticket can have at most ${MAX_TAGS_PER_TICKET} tags.`,
    };
  }
  return { ok: true, names };
}

export type NewTagInput = { name: string; color: TagColor };

export type ParsedTicketTags =
  | { ok: true; tagIds: string[]; newTags: NewTagInput[] }
  | { ok: false; error: string };

/**
 * Chip-picker payload: existing `tag_ids` plus optional `new_tag_names` / `new_tag_colors`.
 * Ticket forms send `tags_mode=chips`. Free-text `tags` remains a legacy fallback.
 */
export function parseTicketTags(
  get: (key: string) => string,
  getAll: (key: string) => string[],
): ParsedTicketTags {
  const tagIdsRaw = getAll("tag_ids").map((v) => v.trim()).filter(Boolean);
  const newNames = getAll("new_tag_names");
  const newColors = getAll("new_tag_colors");
  const chipMode = get("tags_mode") === "chips";

  if (!chipMode) {
    const legacy = parseTagNames(get("tags"));
    if (!legacy.ok) return legacy;
    return {
      ok: true,
      tagIds: [],
      newTags: legacy.names.map((name) => ({
        name,
        color: nextTagColor(name),
      })),
    };
  }

  const tagIds: string[] = [];
  const seenIds = new Set<string>();
  for (const id of tagIdsRaw) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return { ok: false, error: "Choose a valid tag." };
    }
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    tagIds.push(id);
  }

  const newTags: NewTagInput[] = [];
  const seenNames = new Set<string>();
  const count = Math.max(newNames.length, newColors.length);
  for (let i = 0; i < count; i++) {
    const name = (newNames[i] ?? "").trim().replace(/^#+/, "").trim().replace(/\s+/g, " ");
    if (!name) continue;
    if (name.length > TAG_NAME_MAX) {
      return {
        ok: false,
        error: `Tags can be at most ${TAG_NAME_MAX} characters ("${name.slice(0, 12)}…" is too long).`,
      };
    }
    const colorRaw = (newColors[i] ?? "").trim().toLowerCase();
    const color = isTagColor(colorRaw) ? colorRaw : nextTagColor(name);
    const key = name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    newTags.push({ name, color });
  }

  if (tagIds.length + newTags.length > MAX_TAGS_PER_TICKET) {
    return {
      ok: false,
      error: `A ticket can have at most ${MAX_TAGS_PER_TICKET} tags.`,
    };
  }

  return { ok: true, tagIds, newTags };
}

type TagLinkRow = { ticket_id: string; tag_id: string };

/**
 * Loads tag ids for tickets without embedding ticket_tags in the tickets select.
 * Missing table / schema cache → empty maps + unavailable: true.
 */
export async function loadTagIdsByTicket(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- shared across typed and loosely typed clients
  supabase: SupabaseClient<any>,
  ticketIds: readonly string[],
): Promise<{ byTicketId: Map<string, string[]>; unavailable: boolean }> {
  const byTicketId = new Map<string, string[]>();
  if (!ticketIds.length) return { byTicketId, unavailable: false };

  const { data, error } = await supabase
    .from("ticket_tags")
    .select("ticket_id, tag_id")
    .in("ticket_id", [...ticketIds]);

  if (error) {
    return { byTicketId, unavailable: true };
  }

  for (const row of (data ?? []) as TagLinkRow[]) {
    const list = byTicketId.get(row.ticket_id) ?? [];
    list.push(row.tag_id);
    byTicketId.set(row.ticket_id, list);
  }
  return { byTicketId, unavailable: false };
}

/** Normalize a DB tag row into TagOption (default color when null). */
export function toTagOption(row: {
  id: string;
  name: string;
  color?: string | null;
}): TagOption {
  const color = isTagColor(row.color) ? row.color : nextTagColor(row.name);
  return { id: row.id, name: row.name, color };
}
