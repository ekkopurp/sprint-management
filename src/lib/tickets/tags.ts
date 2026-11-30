export const TAG_NAME_MAX = 30;
export const MAX_TAGS_PER_TICKET = 10;

export type ParsedTags =
  | { ok: true; names: string[] }
  | { ok: false; error: string };

/**
 * "Frontend, #urgent , frontend" → ["Frontend", "urgent"].
 * Tags are separated by commas or new lines; case-insensitive duplicates collapse
 * (the first spelling wins), matching the database's unique(workspace, lower(name)).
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
