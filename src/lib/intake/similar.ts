export type SimilarCandidate = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  ticket_type: string;
  request_count: number;
};

export type SimilarMatch = SimilarCandidate & { score: number };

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
]);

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

function overlapScore(queryTokens: string[], targetTokens: string[]): number {
  if (!queryTokens.length || !targetTokens.length) return 0;
  const target = new Set(targetTokens);
  let hits = 0;
  for (const token of queryTokens) {
    if (target.has(token)) hits += 1;
  }
  return hits / queryTokens.length;
}

/**
 * Rank unassigned backlog tickets against the draft title and description.
 * Title matches weigh more than description matches. Phrase hits get a bonus.
 */
export function scoreSimilarTickets(
  query: { title: string; description: string },
  candidates: readonly SimilarCandidate[],
  limit = 8,
): SimilarMatch[] {
  const titleNorm = normalizeSearchText(query.title);
  const descriptionNorm = normalizeSearchText(query.description);
  const titleTokens = searchTokens(query.title);
  const descriptionTokens = searchTokens(query.description);
  const queryTokens = [...new Set([...titleTokens, ...descriptionTokens])];
  if (!titleNorm && !descriptionNorm) return [];

  const scored: SimilarMatch[] = [];
  for (const candidate of candidates) {
    const candidateTitle = normalizeSearchText(candidate.title);
    const candidateDescription = normalizeSearchText(candidate.description ?? "");
    const candidateTitleTokens = searchTokens(candidate.title);
    const candidateAllTokens = searchTokens(`${candidate.title} ${candidate.description ?? ""}`);

    let score = 0;
    score += overlapScore(titleTokens, candidateTitleTokens) * 6;
    score += overlapScore(titleTokens, candidateAllTokens) * 3;
    score += overlapScore(queryTokens, candidateAllTokens) * 2;
    score += overlapScore(descriptionTokens, candidateAllTokens);

    if (titleNorm.length >= 4 && candidateTitle.includes(titleNorm)) score += 4;
    if (titleNorm.length >= 4 && candidateDescription.includes(titleNorm)) score += 2;

    const phrases = [titleNorm, ...titleNorm.split(" ").length >= 2 ? [titleNorm] : []];
    for (const phrase of phrases) {
      if (phrase.length >= 6 && (candidateTitle.includes(phrase) || candidateDescription.includes(phrase))) {
        score += 2;
      }
    }

    // Multi-word phrases from the title, such as "hosted page" or "payroll giving".
    const titleWords = titleNorm.split(" ").filter(Boolean);
    for (let i = 0; i < titleWords.length - 1; i += 1) {
      const phrase = `${titleWords[i]} ${titleWords[i + 1]}`;
      if (phrase.length >= 6 && (candidateTitle.includes(phrase) || candidateDescription.includes(phrase))) {
        score += 2.5;
      }
    }

    if (score >= 1.2) scored.push({ ...candidate, score: Math.round(score * 100) / 100 });
  }

  return scored.sort((a, b) => b.score - a.score || a.number - b.number).slice(0, limit);
}
