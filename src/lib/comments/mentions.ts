export type MentionableMember = {
  user_id: string;
  email: string;
  display_name: string | null;
};

/**
 * People are mentioned by the part of their email before the "@" (e.g. jane.doe@acme.com →
 * @jane.doe). If two members share that part, the full email is used for both instead.
 */
export function buildMentionHandles(
  members: readonly MentionableMember[],
): Map<string, MentionableMember> {
  const localCounts = new Map<string, number>();
  for (const m of members) {
    const local = localPart(m.email);
    localCounts.set(local, (localCounts.get(local) ?? 0) + 1);
  }

  const handles = new Map<string, MentionableMember>();
  for (const m of members) {
    const local = localPart(m.email);
    const handle = (localCounts.get(local) ?? 0) > 1 ? m.email.toLowerCase() : local;
    handles.set(handle, m);
  }
  return handles;
}

export function mentionHandleFor(
  member: MentionableMember,
  members: readonly MentionableMember[],
): string {
  for (const [handle, candidate] of buildMentionHandles(members)) {
    if (candidate.user_id === member.user_id) return handle;
  }
  return localPart(member.email);
}

/** The name shown in the @ menu and on a mention chip. */
export function mentionName(member: MentionableMember): string {
  const name = member.display_name?.trim() ?? "";
  if (name && !name.includes("@")) return name;
  const local = member.email.split("@")[0] ?? "";
  const words = local.split(/[.+_-]+/).filter(Boolean);
  if (!words.length) return "Unnamed member";
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

export type PersonChoice = { id: string; name: string };

/** Workspace members someone can tag, excluding the person writing the comment. */
export function mentionPeople(
  members: readonly MentionableMember[],
  currentUserId: string,
): PersonChoice[] {
  return members
    .filter((member) => member.user_id !== currentUserId)
    .map((member) => ({ id: member.user_id, name: mentionName(member) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/**
 * Prefix search for the @ menu.
 * "Eri" matches "Erin Test 4", and "Test" matches a later word in that name.
 */
export function filterPeopleByName<T extends { name: string }>(
  choices: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  const matched = needle
    ? choices.filter((choice) => {
        const name = choice.name.toLowerCase();
        if (name.startsWith(needle)) return true;
        return name.split(/\s+/).some((part) => part.startsWith(needle));
      })
    : [...choices];
  return matched.slice(0, 8);
}

function localPart(email: string): string {
  return email.split("@")[0].toLowerCase();
}

// "@" must start the text or follow a character that is not part of a word/email,
// so "jane@acme.com" in a sentence is not treated as a mention of "acme.com".
const MENTION_RE = /(^|[^A-Za-z0-9._%+-])@([A-Za-z0-9._%+-]+(?:@[A-Za-z0-9.-]+\.[A-Za-z]{2,})?)/g;
const TRAILING_PUNCTUATION = /[.\-+_%]+$/;

type Segment = { text: string; member: MentionableMember | null };

/** Splits a comment into plain text and mention pieces (used for display + saving). */
export function segmentComment(
  body: string,
  members: readonly MentionableMember[],
): Segment[] {
  const handles = buildMentionHandles(members);
  const segments: Segment[] = [];
  let cursor = 0;

  for (const match of body.matchAll(MENTION_RE)) {
    const lead = match[1];
    const rawToken = match[2];
    const token = rawToken.replace(TRAILING_PUNCTUATION, "");
    const member = handles.get(token.toLowerCase());
    if (!member) continue;

    const start = (match.index ?? 0) + lead.length;
    const end = start + 1 + token.length;
    if (start > cursor) segments.push({ text: body.slice(cursor, start), member: null });
    segments.push({ text: body.slice(start, end), member });
    cursor = end;
  }

  if (cursor < body.length) segments.push({ text: body.slice(cursor), member: null });
  return segments;
}

const USER_MENTION_CHIP =
  /data-user-mention=["']([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})["']/gi;

/** Unique user ids mentioned in the text (people who are not members are ignored). */
export function extractMentionedUserIds(
  body: string,
  members: readonly MentionableMember[],
): string[] {
  const byId = new Map(members.map((member) => [member.user_id.toLowerCase(), member.user_id]));
  const ids = new Set<string>();
  for (const match of body.matchAll(USER_MENTION_CHIP)) {
    const id = byId.get(match[1].toLowerCase());
    if (id) ids.add(id);
  }
  for (const segment of segmentComment(body, members)) {
    if (segment.member) ids.add(segment.member.user_id);
  }
  return [...ids];
}
