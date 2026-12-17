import type { TicketType } from "@/types/database";
import { escapeHtml, htmlToPlainText, looksLikeHtml, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import { mentionsVisualDetail } from "@/lib/intake/validate";

export type RefineFinding = {
  criterion:
    | "readability"
    | "scope"
    | "user_story"
    | "business_value"
    | "bug_replication"
    | "attachments";
  severity: "warning" | "info";
  message: string;
};

export type RefineResult = {
  findings: RefineFinding[];
  refinedHtml: string;
  warnings: string[];
  source: "model" | "rules";
};

const USER_STORY_RE = /\bas an?\b[\s\S]{0,120}\bi want\b[\s\S]{0,160}\bso that\b/i;
const BUSINESS_VALUE_RE =
  /\b(revenue|cost|efficienc(?:y|ies)|save time|saves time|customer|conversion|retention|operational|business value|roi|reduces?|increases?|faster|manual|adoption|easier|ease of use|deploy(?:ment)?|implementation errors?|support friction|no-code|usage)\b/i;
const PROBLEM_RE = /\b(problem|issue|currently|unable|cannot|can't|fails|error|need|missing|broken)\b/i;
const RESOLUTION_RE = /\b(should|will|fix|add|allow|enable|implement|resolve|solution|so that|expected)\b/i;
const FRONTEND_RE = /\b(frontend|front-end|ui|screen|page|button|form|display)\b/i;
const BACKEND_RE = /\b(backend|back-end|api|database|server|endpoint|integration|data)\b/i;
const REPRO_RE = /\b(steps to reproduce|reproduce|reproduction|step\s*1|1[\).]|first,)\b/i;

export function evaluateTicketDraft(input: {
  title: string;
  ticketType: TicketType | string;
  description: string;
  attachmentCount: number;
}): RefineFinding[] {
  const text = htmlToPlainText(input.description) || input.description.trim();
  const findings: RefineFinding[] = [];
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const hasStructure =
    /<(h2|h3|ul|ol|p|li)\b/i.test(input.description) ||
    lines.length >= 2 ||
    /(^|\n)\s*([-*]|\d+[.)])\s+/.test(text);

  if (text.length < 40 || !hasStructure || !/[.!?]/.test(text)) {
    findings.push({
      criterion: "readability",
      severity: "warning",
      message:
        "Add structure so the request is easy to scan: short paragraphs, headings, or a list, with complete sentences.",
    });
  }

  const missingScope: string[] = [];
  if (!PROBLEM_RE.test(text)) missingScope.push("the problem");
  if (!RESOLUTION_RE.test(text)) missingScope.push("the intended resolution");
  if (!FRONTEND_RE.test(text) || !BACKEND_RE.test(text)) {
    missingScope.push("the frontend versus backend boundary");
  }
  if (missingScope.length) {
    findings.push({
      criterion: "scope",
      severity: "warning",
      message: `State ${missingScope.join(", ")}.`,
    });
  }

  if (input.ticketType === "story" && !USER_STORY_RE.test(text)) {
    findings.push({
      criterion: "user_story",
      severity: "warning",
      message: 'For a Story, use the form "As a… I want to… So that…".',
    });
  }

  if (!BUSINESS_VALUE_RE.test(text)) {
    findings.push({
      criterion: "business_value",
      severity: "warning",
      message:
        "State the business value, such as revenue, cost reduction, or operational efficiency.",
    });
  }

  if (input.ticketType === "bug" && !REPRO_RE.test(text)) {
    findings.push({
      criterion: "bug_replication",
      severity: "warning",
      message: "For a Bug, add step-by-step instructions to reproduce the problem.",
    });
  }

  if (mentionsVisualDetail(text) && input.attachmentCount <= 0) {
    findings.push({
      criterion: "attachments",
      severity: "warning",
      message:
        "This description refers to a screen or visual detail. Attach a screenshot or supporting document.",
    });
  }

  return findings;
}

function section(title: string, body: string): string {
  return `<h2>${escapeHtml(title)}</h2><p>${escapeHtml(body).replace(/\n/g, "<br>")}</p>`;
}

function splitSentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function joinSentences(parts: string[]): string {
  return parts.map((part) => (/[.!?]$/.test(part) ? part : `${part}.`)).join(" ");
}

function sentence(value: string): string {
  const clean = value.trim();
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function uncapitalize(value: string): string {
  return value.replace(/^[A-Z]/, (letter) => letter.toLowerCase());
}

function isFailure(value: string): boolean {
  return /\b(broken|does not|doesn't|unable|cannot|can't|fails|error)\b/i.test(value);
}

function desiredOutcome(value: string): string {
  return value
    .replace(/\bis broken\b/gi, "works")
    .replace(/\bdoes not work\b/gi, "works")
    .replace(/\bdoesn't work\b/gi, "works")
    .replace(/\bcannot\b/gi, "can")
    .replace(/\bcan't\b/gi, "can")
    .replace(/\bunable to\b/gi, "able to")
    .replace(/\bfails\b/gi, "succeeds");
}

const SURFACE_RE =
  /\b(?:the\s+|a\s+|an\s+)?((?:[a-z0-9][\w'-]*\s+){0,3})(page|screen|form|button|section|field|menu|dashboard|report|export|email|modal|dialog)\b/gi;

function surfacesIn(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(SURFACE_RE)) {
    const words = `${match[1] ?? ""}${match[2]}`
      .replace(/^(?:(?:on|in|of|for|to|from|with|at|by|the|a|an)\s+)+/i, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    if (!words || /^(?:page|screen|form)$/.test(words)) continue;
    if (!found.includes(words)) found.push(words);
  }
  return found;
}

function placeFrom(surfaces: string[]): string | undefined {
  return surfaces.find((surface) => /\b(page|screen|form|dashboard|modal|dialog)\b/.test(surface));
}

function controlFrom(surfaces: string[]): string | undefined {
  return surfaces.find((surface) => /\b(button|link|field|menu|section)\b/.test(surface));
}

/** A person named by the draft. A generic "user" is not assumed. */
function actorFrom(text: string): string | undefined {
  const explicit = text.match(/\bas an?\s+([^,.]{2,40})/i);
  if (explicit) return explicit[1].trim().toLowerCase();
  if (/\bfinance admins?\b/i.test(text)) return "finance admin";
  if (/\badmins?\b/i.test(text)) return "admin";
  if (/\bdonors?\b/i.test(text)) return "donor";
  if (/\bcustomers?\b/i.test(text)) return "customer";
  if (/\busers?\b/i.test(text)) return "user";
  if (/\ban individual\b/i.test(text)) return "individual";
  if (/\ba person\b/i.test(text)) return "person";
  if (/\bsomeone\b/i.test(text)) return "someone";
  return undefined;
}

function article(actor: string): string {
  if (/^(?:user|university|unique|one)\b/i.test(actor)) return "a";
  return /^[aeiou]/i.test(actor) ? "an" : "a";
}

function contentSentences(text: string): string[] {
  return splitSentences(text).filter((part) => part.length >= 25 && /[a-z]/i.test(part));
}

function isProblemSentence(value: string): boolean {
  return isFailure(value) || /\b(the problem|currently|missing|broken|error|unable)\b/i.test(value);
}

function isResolutionSentence(value: string): boolean {
  return (
    !isFailure(value) &&
    /\b(should|will|fix|add|allow|enable|implement|resolve|expected|needs? (?:a|an|the|to))\b/i.test(value)
  );
}

function blockedAction(text: string): string | undefined {
  const match = text.match(
    /\b(?:donors?|users?|customers?|admins?|people|finance admins?)\b[^.]{0,80}\b(?:cannot|can't|unable to)\s+([^.]{3,80})/i,
  );
  return match?.[1].trim().replace(/[.!?]+$/, "");
}

function soThat(text: string): string | undefined {
  const match = text.match(/\bso that\s+([^.]{3,160})/i);
  return match?.[1].trim();
}

function explicitWant(text: string): string | undefined {
  const match = text.match(/\bi want(?: to)?\s+([^.]{3,140})/i);
  if (!match) return undefined;
  const goal = match[1].trim().replace(/^to\s+/i, "");
  return /^(?:a|an|the)\b/i.test(goal) ? `have ${goal}` : goal;
}

function valueBenefit(sentenceText: string): string {
  return sentenceText
    .replace(/^this\b/i, "it")
    .replace(/^that\b/i, "it")
    .replace(/[.!?]+$/, "")
    .trim();
}

function kept(heading: string, sentences: string[]): string {
  return section(heading, joinSentences(sentences));
}

function guidance(heading: string, message: string): string {
  return `<h2>${escapeHtml(heading)}</h2><p><strong>Add detail:</strong> ${escapeHtml(message)}</p>`;
}

function suggested(heading: string, copy: string): string {
  return `<h2>${escapeHtml(heading)}</h2><p><strong>Suggested copy:</strong> ${escapeHtml(sentence(copy))}</p>`;
}

function listHtml(items: string[]): string {
  return `<ol>${items.map((item) => `<li>${escapeHtml(sentence(item.replace(/[.!?]+$/, "")))}</li>`).join("")}</ol>`;
}

function summaryGuidance(title: string): string {
  const place = placeFrom(surfacesIn(title));
  const control = controlFrom(surfacesIn(title));
  const clue = place ?? control;
  if (clue) {
    return `The title points at the ${clue}, but a title is not a description of the work. Write a full sentence that says who this is for, what should change there, and what is different when the work is done.`;
  }
  return "The title is not a description of the work. Write a full sentence that says who this is for, which part of the product it changes, and what is different when the work is done.";
}

function userStoryCopy(text: string, surfaces: string[], valueSentences: string[]): string | undefined {
  const existing = text.match(/\bas an?\b[\s\S]{0,200}\bso that\b[^.]*/i);
  if (existing && USER_STORY_RE.test(existing[0])) {
    const story = existing[0].trim();
    return /[.!?]$/.test(story) ? story : `${story}.`;
  }
  const actor = actorFrom(text);
  if (!actor) return undefined;
  const want = explicitWant(text);
  const because = soThat(text);
  if (want && because) {
    return `As ${article(actor)} ${actor}, I want to ${want}, so that ${because}.`;
  }
  const action = blockedAction(text);
  const place = placeFrom(surfaces);
  const control = controlFrom(surfaces);
  if (action && control && isFailure(text)) {
    const where = place ? ` on the ${place}` : "";
    return `As ${article(actor)} ${actor}, I want to use the ${control}${where}, so that I can ${action}.`;
  }
  if (action && valueSentences.length) {
    const where = place && !action.toLowerCase().includes(place) ? ` on the ${place}` : "";
    return `As ${article(actor)} ${actor}, I want to ${action}${where}, so that ${valueBenefit(valueSentences[0])}.`;
  }
  return undefined;
}

function resolutionCopy(problemSentences: string[]): string | undefined {
  const source = problemSentences.find((part) => isFailure(part));
  if (!source) return undefined;
  const flipped = desiredOutcome(source).replace(/[.!?]+$/, "");
  if (flipped.toLowerCase() === source.replace(/[.!?]+$/, "").toLowerCase()) return undefined;
  return `When this is done, ${uncapitalize(flipped)}`;
}

function pluralPeople(actor: string | undefined): string {
  if (!actor) return "people";
  if (/\s/.test(actor)) return `${actor}s`;
  return actor.endsWith("s") ? actor : `${actor}s`;
}

function frontendCopy(text: string, surfaces: string[]): string | undefined {
  const place = placeFrom(surfaces);
  const control = controlFrom(surfaces);
  if (!place || !control || !isFailure(text)) return undefined;
  const action = blockedAction(text);
  if (!action) return `On the ${place}, the ${control} should work`;
  return `On the ${place}, the ${control} should let ${pluralPeople(actorFrom(text))} ${action}`;
}

type DraftBlock = {
  label: string;
  paragraphs: string[];
  items: string[];
  ordered: boolean;
};

type BlockRole = "summary" | "problem" | "resolution" | "value" | "steps" | "backend" | "note" | "other";

const LABEL_RE =
  /^(problem|solution|expected|actual|current(?: state)?|today|request|background|why|who|steps|steps to reproduce|repro|reproduction|acceptance criteria|business value|context|notes|backend|back-end|goal(?: state)?|proposed(?: change)?|pros?|cons?|benefits?|impact)$/i;

function markLists(html: string): string {
  return html.replace(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi, (match, tag: string, inner: string) => {
    let number = 0;
    return inner.replace(/<li\b[^>]*>/gi, () => {
      number += 1;
      return tag.toLowerCase() === "ol" ? `\n${number}. ` : "\n- ";
    });
  });
}

const EMBEDDED_LABEL =
  /(?<=\S)\s+(?=(?:Goal(?: State)?|Current(?: State)?|Proposed(?: Change)?|Pros?|Cons?|Benefits?|Impact|Problem|Solution|Expected|Actual|Desired|Business value)\s*:)/;

function descriptionLines(description: string): string[] {
  const source = looksLikeHtml(description) ? htmlToPlainText(markLists(description)) : description;
  return source
    .split(/\n/)
    .flatMap((line) => line.split(EMBEDDED_LABEL))
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function blockBody(block: DraftBlock): string {
  return [...block.paragraphs, ...block.items].filter(Boolean).join("\n");
}

function isLabel(line: string): boolean {
  if (line.length > 90 || /^(?:[-*•]|\d+[.)])\s+/.test(line)) return false;
  if (line.endsWith(":")) return true;
  return LABEL_RE.test(line.replace(/:$/, "").trim());
}

function parseBlocks(description: string): DraftBlock[] {
  const blocks: DraftBlock[] = [];
  let current: DraftBlock = { label: "", paragraphs: [], items: [], ordered: false };
  const push = () => {
    if (current.label || current.paragraphs.length || current.items.length) blocks.push(current);
    current = { label: "", paragraphs: [], items: [], ordered: false };
  };
  for (const line of descriptionLines(description)) {
    const item = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (item) {
      const itemText = item[1].trim();
      if (isLabel(itemText)) {
        if (current.label || current.paragraphs.length || current.items.length) push();
        current.label = itemText.replace(/:$/, "").trim();
        continue;
      }
      current.items.push(itemText);
      current.ordered = current.ordered || /^\d+[.)]/.test(line);
      continue;
    }
    if (isLabel(line)) {
      if (current.label || current.paragraphs.length || current.items.length) push();
      current.label = line.replace(/:$/, "").trim();
      continue;
    }
    const labeledSentence = line.match(
      /^(goal(?: state)?|current(?: state)?|proposed(?: change)?|pros?|cons?|benefits?|impact|problem|solution|expected|actual|desired|business value|acceptance criteria)\s*:\s+(\S.*)$/i,
    );
    if (labeledSentence) {
      if (current.label || current.paragraphs.length || current.items.length) push();
      current.label = labeledSentence[1].trim();
      current.paragraphs.push(labeledSentence[2].trim());
      continue;
    }
    const embedded = line.match(/^(how\b[^:]{0,70}:)\s+(\S.{15,})$/i);
    if (embedded) {
      if (current.label || current.paragraphs.length || current.items.length) push();
      current.label = embedded[1].replace(/:$/, "").trim();
      current.paragraphs.push(embedded[2].trim());
      continue;
    }
    current.paragraphs.push(line);
  }
  push();
  return blocks;
}

function promoteComparisonBlocks(blocks: DraftBlock[], reference: string[]) {
  if (!reference.length) return;
  for (const block of blocks) {
    if (block.label || block.items.length === 0) continue;
    const heading = block.paragraphs.find(
      (paragraph) => paragraph.length < 90 && /\bhow\b/i.test(paragraph) && /\bworks?\b/i.test(paragraph),
    );
    const blob = `${heading ?? ""} ${block.items.join(" ")}`.toLowerCase();
    if (/\b(currently|current|today|actual)\b/.test(`${heading ?? ""}`.toLowerCase())) continue;
    if (!reference.some((word) => blob.includes(word))) continue;
    block.label = (heading ?? "Requested behavior").replace(/:$/, "").trim();
    block.paragraphs = block.paragraphs.filter((paragraph) => paragraph !== heading && paragraph.length < 40);
  }
}

function blockText(block: DraftBlock): string {
  return [block.label, ...block.paragraphs, ...block.items].filter(Boolean).join(" ");
}

function referenceWords(intro: string): string[] {
  const match = intro.match(
    /\b(?:same way as|works? like|unlike|does(?:n't| not) work like)\s+(?:the\s+)?([^.]+)/i,
  );
  if (!match) return [];
  const stop = new Set([
    "the",
    "a",
    "an",
    "and",
    "for",
    "of",
    "to",
    "module",
    "blocklist",
    "work",
    "works",
    "way",
    "same",
    "like",
  ]);
  return match[1]
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3 && !stop.has(word));
}

function blockRole(block: DraftBlock, reference: string[]): BlockRole {
  const label = block.label.toLowerCase();
  if (!label) return "other";
  if (/^(steps|steps to reproduce|repro|reproduction)$/.test(label) || /^steps\b/.test(label)) return "steps";
  if (/^(why|business value|benefit|value|pros?|benefits?|impact)$/.test(label)) return "value";
  if (/^cons?\b/.test(label)) return "note";
  if (/^goal\b/.test(label)) return "summary";
  if (/^proposed\b/.test(label)) return "resolution";
  if (/^(backend|back-end)$/.test(label)) return "backend";
  if (label === "requested behavior") return "resolution";
  if (
    /^(problem|actual|current|today|issue)$/.test(label) ||
    /\b(currently|current|today|actual)\b/.test(label)
  ) {
    return "problem";
  }
  if (
    /^(solution|desired|expected|resolution|proposal|acceptance criteria)$/.test(label) ||
    /\b(desired|expected|solution)\b/.test(label)
  ) {
    return "resolution";
  }
  if (reference.some((word) => label.includes(word)) && /\bworks?\b/.test(label)) return "resolution";
  return "other";
}

function shouldComposeStructured(blocks: DraftBlock[], roles: BlockRole[]): boolean {
  const labeled = blocks.filter((block) => block.label);
  if (!labeled.length) return false;
  const problem = roles.some((role) => role === "problem");
  const resolution = roles.some((role) => role === "resolution");
  if (problem && resolution) return true;
  const genericOnly =
    labeled.length === 1 && /^(request|background|notes|context)$/i.test(labeled[0].label);
  if (genericOnly) return false;
  return problem || resolution || roles.some((role) => role === "steps" || role === "value");
}

function renderBlock(block: DraftBlock): string {
  const parts: string[] = [];
  const genericLabel = /^(problem|solution|expected|actual|current(?: state)?|desired|today|steps|why|backend|acceptance criteria|requested behavior|goal(?: state)?|proposed(?: change)?|pros?|cons?|benefits?|impact)$/i.test(
    block.label,
  );
  if (block.label && !genericLabel) parts.push(`<p><strong>${escapeHtml(block.label)}</strong></p>`);
  for (const paragraph of block.paragraphs) parts.push(`<p>${escapeHtml(paragraph)}</p>`);
  if (block.items.length) {
    const tag = block.ordered ? "ol" : "ul";
    parts.push(`<${tag}>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</${tag}>`);
  }
  return parts.join("");
}

function sectionBlocks(heading: string, blocks: DraftBlock[], lead?: string): string {
  const leadHtml = lead ? `<p>${escapeHtml(sentence(lead))}</p>` : "";
  return `<h2>${escapeHtml(heading)}</h2>${leadHtml}${blocks.map(renderBlock).join("")}`;
}

function firstProse(block: DraftBlock): string | undefined {
  return block.paragraphs[0] ?? block.items[0];
}

function navPath(text: string): string | undefined {
  const match = text.match(/((?:[A-Za-z][\w]*\s+){1,4})(?:→|->)\s*((?:[A-Za-z][\w]*\s*){1,3})/);
  if (!match) return undefined;
  const before = match[1].trim().split(/\s+/).slice(-2).join(" ");
  const after = match[2].trim().split(/\s+/)[0];
  return `${before} → ${after}`;
}

function difficultyClause(text: string): string | undefined {
  const match = text.match(/\bdifficult to\s+([^.]{3,140})/i);
  return match?.[1].trim();
}

function easeFromDifficulty(text: string, clause: string, voice: "i" | "people"): string {
  if (/\blong list\b/i.test(text) && /\bscroll\b/i.test(clause)) {
    const select = clause.match(/\bselect\s+(.+)$/i)?.[1];
    const subject = voice === "i" ? "I do" : "People do";
    return select
      ? `${subject} not have to scroll a long list to select ${select}`
      : `${subject} not have to scroll a long list`;
  }
  return voice === "i"
    ? `I can ${clause} without that extra difficulty`
    : `People can ${clause} without that extra difficulty`;
}

function actionGoal(value: string): string | undefined {
  const clean = value.replace(/[.!?]+$/, "").trim();
  if (!/^(add|allow|enable|let|make|show|remove|update|include|give|download|export|invite|create|change|fix|prevent|support)\b/i.test(clean)) {
    return undefined;
  }
  return uncapitalize(clean);
}

/**
 * Keep labeled sections and comparisons together.
 * Returns null when the draft is ordinary prose, so the sentence composer can handle it.
 */
function composeStructured(description: string, ticketType: string): string | null {
  const blocks = parseBlocks(description);
  const intro = blocks.find((block) => !block.label)?.paragraphs.join(" ") ?? "";
  const reference = referenceWords(intro);
  promoteComparisonBlocks(blocks, reference);
  const roles = blocks.map((block) => blockRole(block, reference));
  if (!shouldComposeStructured(blocks, roles)) return null;

  const tagged = blocks.map((block, index) => ({ block, role: roles[index] }));
  const summaryBlocks = tagged.filter((item) => item.role === "summary").map((item) => item.block);
  const problemBlocks = tagged.filter((item) => item.role === "problem").map((item) => item.block);
  const resolutionBlocks = tagged.filter((item) => item.role === "resolution").map((item) => item.block);
  const valueBlocks = tagged.filter((item) => item.role === "value").map((item) => item.block);
  const stepBlocks = tagged.filter((item) => item.role === "steps").map((item) => item.block);
  const backendBlocks = tagged.filter((item) => item.role === "backend").map((item) => item.block);
  const noteBlocks = tagged.filter((item) => item.role === "note").map((item) => item.block);
  const fullText = blocks.map(blockText).join(" ");
  const sameWay = intro.match(/\b((?:make|let)\s+.+?\s+work the same way as\s+.+?)(?:\.|$)/i)?.[1];
  const difficulty = difficultyClause(fullText);
  const existingStory = fullText.match(/\bas an?\b[\s\S]{0,200}\bso that\b[^.]*/i);

  const summaryParts: string[] = [];
  for (const paragraph of intro.split(/(?<=[.!?])\s+/)) {
    if (paragraph.trim().length >= 25) summaryParts.push(sentence(paragraph.trim()));
  }
  if (!summaryParts.length) {
    const problemLead = problemBlocks.map(firstProse).find(Boolean);
    const resolutionLead = resolutionBlocks.map(firstProse).find(Boolean);
    if (problemLead) summaryParts.push(sentence(problemLead));
    if (resolutionLead) summaryParts.push(sentence(resolutionLead));
  }

  let story: string | undefined;
  let storyOriginal = false;
  if (existingStory && USER_STORY_RE.test(existingStory[0])) {
    story = sentence(existingStory[0].trim());
    storyOriginal = true;
  } else {
    const actor = actorFrom(fullText);
    const goal = sameWay
      ? sameWay.replace(/^(?:make|let)\s+/i, "").replace(/\s+work the same way as\s+/i, " to work the same way as ")
      : resolutionBlocks.map(firstProse).map((line) => (line ? actionGoal(line) : undefined)).find(Boolean);
    const benefit = difficulty
      ? easeFromDifficulty(fullText, difficulty, "i")
      : blockedAction(fullText)
        ? `I can ${blockedAction(fullText)}`
        : undefined;
    if (actor && goal && benefit && !goal.toLowerCase().includes(benefit.toLowerCase().replace(/^i can /, ""))) {
      const want = /^(?:the|a|an)\b/i.test(goal) ? goal : `to ${goal.replace(/^to\s+/i, "")}`;
      story = `As ${article(actor)} ${actor}, I want ${want}, so that ${benefit}.`;
    }
  }

  const currentNav = navPath(problemBlocks.map(blockText).join(" "));
  const referenceNav = navPath(resolutionBlocks.map(blockText).join(" "));
  const resolutionSentences = splitSentences(resolutionBlocks.map(blockBody).join("\n"));
  const screenSentences = resolutionSentences.filter((line) => /\b(screen|page|button|form)\b/i.test(line));
  const serverSentences = resolutionSentences.filter((line) => BACKEND_RE.test(line));
  const statedValue = splitSentences(fullText).filter((line) => BUSINESS_VALUE_RE.test(line) && !isFailure(line));
  const frontend =
    currentNav && referenceNav
      ? `${currentNav} should let the person do what ${referenceNav} already allows`
      : undefined;

  const parts = [
    summaryBlocks.length
      ? sectionBlocks("Summary", summaryBlocks)
      : summaryParts.length
        ? section("Summary", summaryParts.slice(0, 2).join(" "))
        : guidance("Summary", summaryGuidance("")),
    story
      ? storyOriginal
        ? section("User story", story)
        : suggested("User story", story)
      : guidance(
          "User story",
          "Name the person this is for, what they need to do, and why it matters. Use the form: As a [person], I want to [action], so that [result].",
        ),
    problemBlocks.length
      ? sectionBlocks("Problem", problemBlocks)
      : guidance("Problem", "Describe what happens today. Name the part of the product and what is wrong or missing."),
    resolutionBlocks.length
      ? sectionBlocks("Intended resolution", resolutionBlocks, sameWay)
      : guidance("Intended resolution", "Describe what should be true when the work is done, in a full sentence."),
    frontend
      ? suggested("Frontend", frontend)
      : screenSentences.length
        ? kept("Frontend", screenSentences)
        : guidance(
            "Frontend",
            "Name the screen and what the person should see or select. If nothing on screen changes, say that.",
          ),
    backendBlocks.length
      ? sectionBlocks("Backend", backendBlocks)
      : serverSentences.length
        ? kept("Backend", serverSentences)
        : guidance(
          "Backend",
          /\bemail addresses?\b/i.test(fullText) || /\b(datatable|saved|stored|records?)\b/i.test(fullText)
            ? "Say whether what the person enters is stored the same way as the behavior they asked to match. The draft does not say where those records are saved."
            : "Say what must change on the server, in stored data, or in an integration. If this is only a change to what people see, say that.",
        ),
    valueBlocks.length
      ? sectionBlocks("Business value", valueBlocks)
      : statedValue.length
        ? kept("Business value", statedValue)
        : difficulty
        ? suggested("Business value", easeFromDifficulty(fullText, difficulty, "people"))
        : guidance(
            "Business value",
            "Say what becomes easier for people or clients, what increases use of the tools, what reduces support friction, or what can affect revenue. The draft does not state that result yet.",
          ),
  ];

  if (stepBlocks.length) parts.push(sectionBlocks("Steps to reproduce", stepBlocks));
  else if (ticketType === "bug") {
    parts.push(
      guidance(
        "Steps to reproduce",
        "List the steps a teammate can follow: which screen to open, what to select, and what happens instead.",
      ),
    );
  }

  if (noteBlocks.length) parts.push(sectionBlocks("Other details", noteBlocks));

  return parts.join("");
}

/**
 * Arrange the draft into ticket sections.
 * Existing sentences stay intact. New wording is labeled suggested copy.
 * A section that the draft cannot support asks for the missing detail.
 */
export function buildRulesRefinedHtml(input: {
  title: string;
  ticketType: string;
  description: string;
}): string {
  const structured = composeStructured(input.description, input.ticketType);
  if (structured) return sanitizeIntakeHtml(structured);
  const text = htmlToPlainText(input.description) || input.description.trim();
  const title = input.title.trim();
  const sentences = contentSentences(text);
  const surfaces = surfacesIn(`${title}\n${text}`);
  const describedSurfaces = surfacesIn(text);
  const valueSentences = sentences.filter((part) => BUSINESS_VALUE_RE.test(part) && !isFailure(part));
  const backendSentences = sentences.filter(
    (part) => BACKEND_RE.test(part) && !valueSentences.includes(part) && !isProblemSentence(part),
  );
  const frontendSentences = sentences.filter(
    (part) =>
      FRONTEND_RE.test(part) &&
      !isProblemSentence(part) &&
      !valueSentences.includes(part) &&
      !backendSentences.includes(part),
  );
  const resolutionSentences = sentences.filter(
    (part) =>
      isResolutionSentence(part) &&
      !valueSentences.includes(part) &&
      !backendSentences.includes(part) &&
      !frontendSentences.includes(part),
  );
  const problemSentences = sentences.filter(
    (part) =>
      isProblemSentence(part) &&
      !valueSentences.includes(part) &&
      !backendSentences.includes(part) &&
      !frontendSentences.includes(part) &&
      !resolutionSentences.includes(part),
  );
  const used = new Set([
    ...valueSentences,
    ...backendSentences,
    ...frontendSentences,
    ...resolutionSentences,
    ...problemSentences,
  ]);
  const leftover = sentences.filter((part) => !used.has(part) && !USER_STORY_RE.test(part));
  const longer = sentences.length >= 2 || text.length >= 280;
  const story = userStoryCopy(text, describedSurfaces.length ? describedSurfaces : surfaces, valueSentences);
  const storyIsOriginal = Boolean(story && USER_STORY_RE.test(text) && text.toLowerCase().includes(story.toLowerCase().slice(0, 24)));
  const flipped = resolutionSentences.length ? undefined : resolutionCopy(problemSentences);
  const screenChange = frontendSentences.length ? undefined : frontendCopy(text, describedSurfaces);

  const parts = [
    problemSentences.length
      ? kept("Summary", problemSentences.slice(0, 2))
      : sentences.length
        ? kept("Summary", sentences.slice(0, 2))
        : guidance("Summary", summaryGuidance(title)),
    story
      ? storyIsOriginal
        ? section("User story", story)
        : suggested("User story", story)
      : guidance(
          "User story",
          "Name the person this is for, what they need to do, and why it matters. Use the form: As a [person], I want to [action], so that [result].",
        ),
    problemSentences.length
      ? kept("Problem", problemSentences)
      : guidance(
          "Problem",
          "Describe what happens today. Name the part of the product and what is wrong or missing.",
        ),
    resolutionSentences.length
      ? kept("Intended resolution", resolutionSentences)
      : flipped
        ? suggested("Intended resolution", flipped)
        : guidance(
            "Intended resolution",
            "Describe what should be true when the work is done, in a full sentence.",
          ),
    frontendSentences.length
      ? kept("Frontend", frontendSentences)
      : screenChange
        ? suggested("Frontend", screenChange)
        : guidance(
            "Frontend",
            "Name the screen and what the person should see or select. If nothing on screen changes, say that.",
          ),
    backendSentences.length
      ? kept("Backend", backendSentences)
      : guidance(
          "Backend",
          "Say what must change on the server, in stored data, or in an integration. If this is only a change to what people see, say that.",
        ),
    valueSentences.length
      ? kept("Business value", valueSentences)
      : guidance(
          "Business value",
          "Say what becomes easier for people or clients, what increases use of the tools, what reduces support friction, or what can affect revenue. The draft does not state that result yet.",
        ),
  ];

  if (input.ticketType === "bug") {
    const numbered = [...text.matchAll(/(?:^|\n)\s*(?:\d+[.)]|step\s*\d+)\s+([^\n]+)/gi)].map((match) =>
      match[1].trim(),
    );
    const place = placeFrom(describedSurfaces);
    if (numbered.length) {
      parts.push(`<h2>Steps to reproduce</h2>${listHtml(numbered)}`);
    } else if (place && problemSentences.length) {
      const control = controlFrom(describedSurfaces);
      parts.push(
        `<h2>Steps to reproduce</h2><p><strong>Suggested copy:</strong></p>${listHtml([
          `Open the ${place}`,
          control ? `Use the ${control} on that screen` : "Take the action that should work",
          problemSentences[0],
        ])}`,
      );
    } else {
      parts.push(
        guidance(
          "Steps to reproduce",
          "List the steps a teammate can follow: which screen to open, what to select, and what happens instead.",
        ),
      );
    }
  }

  if (longer && leftover.length) parts.push(kept("Other details", leftover));
  return sanitizeIntakeHtml(parts.join(""));
}

/** Gaps a submitter can still fill, using the same wording as the refined draft. */
export function liveDraftRecommendations(input: {
  title: string;
  ticketType: string;
  description: string;
}): string[] {
  const html = buildRulesRefinedHtml(input);
  const messages: string[] = [];
  for (const part of html.split("<h2>").slice(1)) {
    const heading = part.match(/^([^<]+)<\/h2>/)?.[1]?.trim();
    const detail = part.match(/<strong>Add detail:<\/strong>\s*([^<]+)/);
    if (heading && detail) messages.push(`${heading}: ${detail[1].trim()}`);
  }
  return messages;
}

export function rulesRefine(input: {
  title: string;
  ticketType: string;
  description: string;
  attachmentCount: number;
}): RefineResult {
  const findings = evaluateTicketDraft(input);
  const warnings = findings
    .filter((finding) => finding.criterion === "attachments")
    .map((finding) => finding.message);
  return {
    findings,
    refinedHtml: buildRulesRefinedHtml(input),
    warnings,
    source: "rules",
  };
}

function isPlaceholderDraft(html: string): boolean {
  return /\[(?:role|goal|benefit)\]|replace the brackets|describe the problem|describe the screens|describe the first step|describe what you expected|complete the change for|no longer blocked on|current experience for/i.test(
    html,
  );
}

function readModelJson(raw: string): {
  findings?: RefineFinding[];
  refinedHtml?: string;
  warnings?: string[];
} | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1)) as {
      findings?: RefineFinding[];
      refinedHtml?: string;
      warnings?: string[];
    };
  } catch {
    return null;
  }
}

export async function refineTicketDraft(input: {
  title: string;
  ticketType: string;
  description: string;
  attachmentCount: number;
}): Promise<RefineResult> {
  const fallback = rulesRefine(input);
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return fallback;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You refine product ticket drafts. Return JSON only with keys findings, refinedHtml, and warnings. findings is an array of {criterion, severity, message}. criterion is one of readability, scope, user_story, business_value, bug_replication, attachments. Check: readable structure; problem, intended resolution, and frontend vs backend boundary; user story syntax for Story tickets; explicit business value; bug replication steps when type is bug; attachments when the description refers to visual or UI details. refinedHtml may use only p, br, strong, em, u, ul, ol, li, h2, h3, and a. Use headings for Summary, User story, Problem, Intended resolution, Frontend, Backend, and Business value. Do not paste the ticket title into a sentence. Keep the writer's labels and lists intact. A label such as Problem, Actual, Current, or Today stays the problem. Solution, Desired, Expected, or Request stays the intended resolution. When the draft says one area should work the same way as another, the description of the reference area is the resolution and the description of how things work now is the problem. Do not move a bullet because it contains a word like add. Keep an existing As a / I want / so that sentence unchanged. Keep numbered steps in order. Treat Goal or Goal State as the summary, Current or Actual as the problem, and Proposed, Proposed Change, Solution, Desired, or Expected as the resolution. Treat Pros, benefits, easier work, adoption, fewer errors, less support friction, and revenue effects as business value. Do not add a Suggested copy section made of quoted fragments. When you write a sentence that was not in the draft, begin that paragraph with \"Suggested copy:\". When a section cannot be written without guessing, do not invent it. Under that heading write \"Add detail:\" and one sentence saying what the submitter should add.",
          },
          {
            role: "user",
            content: JSON.stringify({
              title: input.title,
              ticketType: input.ticketType,
              description: input.description,
              attachmentCount: input.attachmentCount,
              ruleFindings: fallback.findings,
            }),
          },
        ],
      }),
    });
    if (!response.ok) return fallback;
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const parsed = readModelJson(payload.choices?.[0]?.message?.content ?? "");
    if (!parsed?.refinedHtml || isPlaceholderDraft(parsed.refinedHtml)) return fallback;
    const findings = Array.isArray(parsed.findings) && parsed.findings.length
      ? parsed.findings
      : fallback.findings;
    const warnings = [
      ...fallback.warnings,
      ...(Array.isArray(parsed.warnings) ? parsed.warnings.filter((item) => typeof item === "string") : []),
    ];
    return {
      findings,
      refinedHtml: sanitizeIntakeHtml(parsed.refinedHtml),
      warnings: [...new Set(warnings)],
      source: "model",
    };
  } catch {
    return fallback;
  }
}
