export type IntakeTicketPlace = "unassigned_backlog" | "backlog" | "sprint_backlog" | "active_sprint";

export type SimilarCandidate = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  ticket_type: string;
  request_count: number;
};

export type LocatedCandidate = SimilarCandidate & {
  place: IntakeTicketPlace;
  sprint_name: string | null;
  epic_id: string | null;
};

export type SimilarMatch<T extends SimilarCandidate = SimilarCandidate> = T & { score: number };

/** Common ticket words. They can still match, but they do not count as a distinctive keyword. */
const GENERIC_WORDS = new Set([
  "add",
  "added",
  "allow",
  "allowed",
  "allows",
  "button",
  "change",
  "changed",
  "changes",
  "click",
  "clicks",
  "data",
  "file",
  "files",
  "home",
  "include",
  "included",
  "item",
  "items",
  "made",
  "make",
  "new",
  "page",
  "pages",
  "people",
  "person",
  "screen",
  "show",
  "shown",
  "update",
  "updated",
  "updates",
  "user",
  "users",
  "view",
  "views",
  "want",
  "wanted",
]);

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "to",
  "of",
  "for",
  "in",
  "on",
  "with",
  "is",
  "it",
  "this",
  "that",
  "be",
  "as",
  "at",
  "by",
  "from",
  "we",
  "our",
  "you",
  "your",
  "they",
  "their",
  "them",
  "are",
  "was",
  "were",
  "will",
  "can",
  "should",
  "would",
  "could",
  "have",
  "has",
  "had",
  "not",
  "but",
  "if",
  "so",
  "do",
  "does",
  "did",
  "just",
  "more",
  "than",
  "then",
  "into",
  "about",
  "after",
  "before",
  "when",
  "where",
  "what",
  "which",
  "who",
  "how",
  "its",
  "also",
  "any",
  "all",
  "some",
  "such",
  "other",
  "only",
  "very",
  "please",
  "using",
  "via",
  "per",
  "within",
  "without",
  "across",
  "there",
  "here",
  "these",
  "those",
  "been",
  "being",
  "each",
  "both",
  "need",
  "needs",
  "needed",
]);

/** How many epic backlog tickets to show when an epic is chosen. */
export const EPIC_BACKLOG_LIMIT = 12;

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/<[^>]+>/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function searchTokens(value: string): string[] {
  return normalizeSearchText(value)
    .split(" ")
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/**
 * Backlog tickets have no sprint. Unassigned means no assignee either.
 * Sprint backlog: a planned sprint. Active sprint: work already underway.
 * Completed sprints are left out.
 */
export function classifyIntakeTicketPlace(input: {
  sprintId: string | null;
  sprintStatus: "planned" | "active" | "completed" | null;
  hasAssignee: boolean;
}): IntakeTicketPlace | null {
  if (input.sprintId) {
    if (input.sprintStatus === "active") return "active_sprint";
    if (input.sprintStatus === "planned") return "sprint_backlog";
    return null;
  }
  return input.hasAssignee ? "backlog" : "unassigned_backlog";
}

export function isIntakeBacklogPlace(place: IntakeTicketPlace): boolean {
  return place === "unassigned_backlog" || place === "backlog" || place === "sprint_backlog";
}

function tokenIn(token: string, target: Set<string>): boolean {
  if (target.has(token)) return true;
  if (token.length > 3 && token.endsWith("s") && target.has(token.slice(0, -1))) return true;
  if (token.length > 3 && !token.endsWith("s") && target.has(`${token}s`)) return true;
  return false;
}

function matchingTokens(queryTokens: string[], targetTokens: string[]): string[] {
  if (!queryTokens.length || !targetTokens.length) return [];
  const target = new Set(targetTokens);
  const seen = new Set<string>();
  const hits: string[] = [];
  for (const token of queryTokens) {
    if (seen.has(token)) continue;
    seen.add(token);
    if (tokenIn(token, target)) hits.push(token);
  }
  return hits;
}

function countHits(queryTokens: string[], targetTokens: string[]): number {
  return matchingTokens(queryTokens, targetTokens).length;
}

function isSpecificToken(token: string): boolean {
  return token.length >= 5 && !GENERIC_WORDS.has(token);
}

function containsPhrase(haystack: string, phrase: string): boolean {
  if (!phrase || !haystack) return false;
  return ` ${haystack} `.includes(` ${phrase} `);
}

function adjacentPhraseBonus(
  normalized: string,
  candidateTitle: string,
  candidateDescription: string,
  perHit: number,
  maxHits: number,
): number {
  const words = normalized.split(" ").filter(Boolean);
  let hits = 0;
  let bonus = 0;
  for (let i = 0; i < words.length - 1; i += 1) {
    const left = words[i];
    const right = words[i + 1];
    if (!left || !right || STOP_WORDS.has(left) || STOP_WORDS.has(right)) continue;
    const phrase = `${left} ${right}`;
    if (phrase.length < 6) continue;
    if (!containsPhrase(candidateTitle, phrase) && !containsPhrase(candidateDescription, phrase)) continue;
    hits += 1;
    bonus += perHit;
    if (hits >= maxHits) break;
  }
  return bonus;
}

/**
 * Rank backlog and active-sprint tickets against the draft title and description.
 * Title words and description words are both compared with existing titles and descriptions.
 * A long description still counts: matches are tallied per keyword, not diluted by length.
 */
export function scoreSimilarTickets<T extends SimilarCandidate>(
  query: { title: string; description: string },
  candidates: readonly T[],
  limit = 8,
): SimilarMatch<T>[] {
  const titleNorm = normalizeSearchText(query.title);
  const descriptionNorm = normalizeSearchText(query.description);
  const titleTokens = searchTokens(query.title);
  const descriptionTokens = searchTokens(query.description);
  if (!titleNorm && !descriptionNorm) return [];

  const scored: SimilarMatch<T>[] = [];
  for (const candidate of candidates) {
    const candidateTitle = normalizeSearchText(candidate.title);
    const candidateDescription = normalizeSearchText(candidate.description ?? "");
    const candidateTitleTokens = searchTokens(candidate.title);
    const candidateDescriptionTokens = searchTokens(candidate.description ?? "");

    const overlap = new Set([
      ...matchingTokens(titleTokens, candidateTitleTokens),
      ...matchingTokens(titleTokens, candidateDescriptionTokens),
      ...matchingTokens(descriptionTokens, candidateTitleTokens),
      ...matchingTokens(descriptionTokens, candidateDescriptionTokens),
    ]);
    const specificCount = [...overlap].filter(isSpecificToken).length;
    const queryCount = new Set([...titleTokens, ...descriptionTokens]).size;
    const contentTitle = titleNorm
      .split(" ")
      .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
    const titlePhrase =
      contentTitle.length >= 2 &&
      (containsPhrase(candidateTitle, titleNorm) || containsPhrase(candidateDescription, titleNorm));
    const phraseBonus =
      adjacentPhraseBonus(titleNorm, candidateTitle, candidateDescription, 2.5, 4) +
      adjacentPhraseBonus(descriptionNorm, candidateTitle, candidateDescription, 1.5, 3);
    // One shared everyday word, such as "page", is not enough when the draft has more to say.
    const strongEnough =
      phraseBonus > 0 ||
      titlePhrase ||
      specificCount >= 2 ||
      (queryCount === 1 && overlap.size >= 1) ||
      (queryCount === 2 && overlap.size >= 2);
    if (!strongEnough) continue;

    let score = 0;
    score += countHits(titleTokens, candidateTitleTokens) * 2.2;
    score += countHits(titleTokens, candidateDescriptionTokens) * 1.6;
    score += countHits(descriptionTokens, candidateTitleTokens) * 1.4;
    score += countHits(descriptionTokens, candidateDescriptionTokens) * 0.7;
    if (queryCount === 1 && specificCount >= 1) score = Math.max(score, 1.5);

    if (titleNorm.length >= 4 && containsPhrase(candidateTitle, titleNorm)) score += 4;
    if (titleNorm.length >= 4 && containsPhrase(candidateDescription, titleNorm)) score += 2;
    score += phraseBonus;

    if (score >= 1.2) scored.push({ ...candidate, score: Math.round(score * 100) / 100 });
  }

  return scored.sort((a, b) => b.score - a.score || a.number - b.number).slice(0, limit);
}

/**
 * Keyword matches across the search pool, plus backlog tickets in the chosen epic.
 * Epic backlog tickets are listed on their own, with keyword matches in that epic first.
 */
export function buildSimilarSearchResult(
  query: { title: string; description: string },
  candidates: readonly LocatedCandidate[],
  epicId: string | null,
): { matches: SimilarMatch<LocatedCandidate>[]; epicTickets: LocatedCandidate[] } {
  const epicTickets = epicBacklogTickets(query, candidates, epicId);
  const epicIds = new Set(epicTickets.map((ticket) => ticket.id));
  const matches = scoreSimilarTickets(query, candidates).filter((ticket) => !epicIds.has(ticket.id));
  return { matches, epicTickets };
}

function epicBacklogTickets(
  query: { title: string; description: string },
  candidates: readonly LocatedCandidate[],
  epicId: string | null,
): LocatedCandidate[] {
  if (!epicId) return [];
  const epicBacklog = candidates.filter(
    (candidate) => candidate.epic_id === epicId && isIntakeBacklogPlace(candidate.place),
  );
  const ranked = scoreSimilarTickets(query, epicBacklog, epicBacklog.length);
  const rankedIds = new Set(ranked.map((ticket) => ticket.id));
  const rest = epicBacklog
    .filter((ticket) => !rankedIds.has(ticket.id))
    .sort((a, b) => b.number - a.number);
  return [...ranked, ...rest].slice(0, EPIC_BACKLOG_LIMIT);
}
