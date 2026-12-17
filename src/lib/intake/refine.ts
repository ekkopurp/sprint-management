import type { TicketType } from "@/types/database";
import { escapeHtml, htmlToPlainText, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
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
  /\b(revenue|cost|efficiency|save time|saves time|customer|conversion|retention|operational|business value|roi|reduce|increase|faster|manual)\b/i;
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

function quotedCopy(text: string): string[] {
  return [...text.matchAll(/[“"]([^”"]{2,160})[”"]/g)]
    .map((match) => match[1].trim())
    .filter(Boolean);
}

function needsVisibleCopy(text: string): boolean {
  return /\b(copy|wording|microcopy|placeholder|headline|error message|button text|empty state|should say|label(?:ed|led)?)\b/i.test(
    text,
  );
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
          "Say the result this creates, such as more completed tasks, less manual work, or a lower cost. The draft does not state that result yet.",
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

  if (needsVisibleCopy(text) || quotedCopy(text).length) {
    const quotes = quotedCopy(text);
    parts.push(
      quotes.length
        ? suggested("Suggested copy", quotes.map((quote) => `“${quote}”`).join(" "))
        : guidance(
            "Suggested copy",
            "Write the exact words people should see, including the label or message and what it replaces.",
          ),
    );
  }

  if (longer && leftover.length) parts.push(kept("Other details", leftover));
  return sanitizeIntakeHtml(parts.join(""));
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
              "You refine product ticket drafts. Return JSON only with keys findings, refinedHtml, and warnings. findings is an array of {criterion, severity, message}. criterion is one of readability, scope, user_story, business_value, bug_replication, attachments. Check: readable structure; problem, intended resolution, and frontend vs backend boundary; user story syntax for Story tickets; explicit business value; bug replication steps when type is bug; attachments when the description refers to visual or UI details. refinedHtml may use only p, br, strong, em, u, ul, ol, li, h2, h3, and a. Use headings for Summary, User story, Problem, Intended resolution, Frontend, Backend, and Business value. Do not paste the ticket title into a sentence. Read what the title refers to and which part of the product the description actually names, then write grammatical sentences from that. When the description is a paragraph or longer, keep its sentences and meaning and place them under the right headings. When you write a sentence that was not in the draft, begin that paragraph with \"Suggested copy:\". When a section cannot be written without guessing a role, a backend change, a business result, or a screen, do not invent it. Under that heading write \"Add detail:\" and one sentence saying what the submitter should add. For a bug, write numbered steps only when the draft names the screen and the failure. If the draft needs words a person will see on screen, add a Suggested copy heading with those words, or ask for the exact wording.",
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
