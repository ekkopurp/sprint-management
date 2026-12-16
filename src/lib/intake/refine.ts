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

function clip(value: string, max = 360): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trim()}…`;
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

function screenName(text: string): string | undefined {
  const match = text.match(/\b([A-Za-z][\w'-]*)\s+(page|screen|form)\b/i);
  if (!match || /^(?:the|a|an|on|in|of|for|to|and)$/i.test(match[1])) return undefined;
  return `${match[1]} ${match[2].toLowerCase()}`;
}

type ProductHint = { test: RegExp; actor: string; place: string; benefit: string; value: string };

const PRODUCT_HINTS: ProductHint[] = [
  {
    test: /hosted page/i,
    actor: "donor",
    place: "hosted donation page",
    benefit: "donors can finish the hosted page and complete the gift",
    value:
      "This protects donation revenue. Donors who cannot finish the hosted page leave before the gift is completed.",
  },
  {
    test: /payroll giving/i,
    actor: "payroll administrator",
    place: "payroll giving flow",
    benefit: "payroll giving no longer needs manual follow-up",
    value:
      "This reduces the operational cost of payroll giving by removing manual follow-up after the request.",
  },
];

function hintFor(title: string, text: string): ProductHint | undefined {
  const source = `${title} ${text}`;
  return PRODUCT_HINTS.find((hint) => hint.test.test(source));
}

function actorFrom(title: string, text: string): string {
  const explicit = text.match(/\bas an?\s+([^,.]{2,40})/i);
  if (explicit) return explicit[1].trim().toLowerCase();
  if (/\bdonors?\b/i.test(text)) return "donor";
  if (/\bfinance\b/i.test(text)) return "finance admin";
  if (/\badmins?\b/i.test(text)) return "admin";
  if (/\bcustomers?\b/i.test(text)) return "customer";
  return hintFor(title, text)?.actor ?? "user";
}

function article(actor: string): string {
  if (/^(?:user|university|unique|one)\b/i.test(actor)) return "a";
  return /^[aeiou]/i.test(actor) ? "an" : "a";
}

function goalFrom(title: string, text: string): string {
  const want = text.match(/\bi want(?: to)?\s+([^.]{3,140})/i);
  if (want) {
    const goal = want[1].trim().replace(/^to\s+/i, "");
    return /^(?:a|an|the)\b/i.test(goal) ? `have ${goal}` : goal;
  }
  if (/\bbutton\b/i.test(text) && /page|screen|form/i.test(`${title} ${text}`)) {
    const place = screenName(text) ?? hintFor(title, text)?.place ?? "screen in this request";
    return `use a working button on the ${place}`;
  }
  const name = title.trim();
  return name ? `complete the change for ${name}` : "complete this request";
}

function benefitFrom(title: string, text: string, actor: string): string {
  const soThat = text.match(/\bso that\s+([^.]{3,160})/i);
  if (soThat) return soThat[1].trim();
  const blocked = text.match(
    /\b(?:donors?|users?|customers?|admins?|people)\b[^.]{0,60}\b(?:cannot|can't|unable to)\s+([^.]{3,80})/i,
  );
  if (blocked) {
    const who = /\bdonors?\b/i.test(blocked[0])
      ? "donors"
      : /\busers?\b/i.test(blocked[0])
        ? "users"
        : /\bcustomers?\b/i.test(blocked[0])
          ? "customers"
          : "they";
    return `${who} can ${blocked[1].trim()}`;
  }
  const valued = splitSentences(text).find((sentence) => BUSINESS_VALUE_RE.test(sentence));
  if (valued) return valued.replace(/[.!?]+$/, "");
  const hint = hintFor(title, text);
  if (hint) return hint.benefit;
  const name = title.trim() || "this work";
  return `${actor}s are no longer blocked on ${name}`;
}

function problemFrom(title: string, text: string): string {
  const hits = splitSentences(text).filter(
    (sentence) => PROBLEM_RE.test(sentence) || /\b(broken|does not|doesn't|unable)\b/i.test(sentence),
  );
  if (hits.length) return joinSentences(hits);
  const name = title.trim() || "this request";
  if (text.trim()) {
    return `The current experience for ${name} does not cover what the draft asks for: ${clip(text)}.`;
  }
  return `The current experience for ${name} needs to change.`;
}

function resolutionFrom(title: string, text: string): string {
  const hits = splitSentences(text).filter((part) => RESOLUTION_RE.test(part) && !isFailure(part));
  if (hits.length) return joinSentences(hits);
  const name = title.trim() || "this request";
  if (text.trim() && isFailure(text)) {
    const outcome = uncapitalize(desiredOutcome(clip(text)).replace(/[.!?]+$/, ""));
    return sentence(`When this is done, ${outcome}`);
  }
  return sentence(`Deliver ${name} so that ${benefitFrom(title, text, actorFrom(title, text))}`);
}

function boundaryFrom(title: string, text: string): { frontend: string; backend: string } {
  const parts = splitSentences(text);
  const frontendHits = parts.filter((part) => FRONTEND_RE.test(part) && !isFailure(part));
  const backendHits = parts.filter((part) => BACKEND_RE.test(part) && !isFailure(part));
  const hint = hintFor(title, text);
  const place = hint?.place ?? screenName(text) ?? (title.trim() || "the related screen");
  const outcome = text.trim() && isFailure(text)
    ? uncapitalize(desiredOutcome(clip(text)).replace(/[.!?]+$/, ""))
    : benefitFrom(title, text, actorFrom(title, text));
  return {
    frontend: frontendHits.length
      ? `The screen change follows the draft: ${joinSentences(frontendHits)}`
      : sentence(`On the ${place}, change what the person sees and uses. The result is that ${outcome}`),
    backend: backendHits.length
      ? `The server change follows the draft: ${joinSentences(backendHits)}`
      : sentence(`Behind that screen, store and return the data the ${place} needs. The result is that ${outcome}`),
  };
}

function valueFrom(title: string, text: string, benefit: string): string {
  const hits = splitSentences(text).filter((sentence) => BUSINESS_VALUE_RE.test(sentence));
  if (hits.length) return joinSentences(hits);
  const hint = hintFor(title, text);
  if (hint) return hint.value;
  return `This improves operational efficiency because ${benefit}.`;
}

function userStoryFrom(title: string, text: string): string {
  const existing = text.match(/\bas an?\b[\s\S]{0,200}\bso that\b[^.]*/i);
  if (existing && USER_STORY_RE.test(existing[0])) {
    const story = existing[0].trim();
    return /[.!?]$/.test(story) ? story : `${story}.`;
  }
  const actor = actorFrom(title, text);
  return `As ${article(actor)} ${actor}, I want to ${goalFrom(title, text)}, so that ${benefitFrom(title, text, actor)}.`;
}

function stepsFrom(title: string, text: string): string {
  const numbered = [...text.matchAll(/(?:^|\n)\s*(?:\d+[.)]|step\s*\d+)\s+([^\n]+)/gi)].map((match) =>
    match[1].trim(),
  );
  const place = screenName(text) ?? hintFor(title, text)?.place ?? (title.trim() || "affected screen");
  const items = numbered.length
    ? numbered
    : [
        `Open the ${place}.`,
        /\bbutton\b/i.test(text)
          ? "Use the button described in the draft."
          : `Try the action described for ${title.trim() || "this ticket"}.`,
        problemFrom(title, text),
      ];
  return `<ol>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>`;
}

/**
 * Rewrite the draft into the sections a ticket should have.
 * Missing sections are filled from the title and description, not left as blank prompts.
 */
export function buildRulesRefinedHtml(input: {
  title: string;
  ticketType: string;
  description: string;
}): string {
  const text = htmlToPlainText(input.description) || input.description.trim();
  const title = input.title.trim();
  const problem = problemFrom(title, text);
  const boundary = boundaryFrom(title, text);
  const parts = [
    section("Summary", title || "Untitled request"),
    section("User story", userStoryFrom(title, text)),
    section("Problem", problem),
    section("Intended resolution", resolutionFrom(title, text)),
    section("Frontend", boundary.frontend),
    section("Backend", boundary.backend),
    section("Business value", valueFrom(title, text, benefitFrom(title, text, actorFrom(title, text)))),
  ];
  if (input.ticketType === "bug") {
    parts.push(`<h2>Steps to reproduce</h2>${stepsFrom(title, text)}`);
  }
  if (text && !problem.includes(text.trim())) parts.push(section("Details from the draft", text));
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
  return /\[(?:role|goal|benefit)\]|replace the brackets|describe the problem|describe the screens|describe the first step|describe what you expected/i.test(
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
              "You refine product ticket drafts. Return JSON only with keys findings, refinedHtml, and warnings. findings is an array of {criterion, severity, message}. criterion is one of readability, scope, user_story, business_value, bug_replication, attachments. Check: readable structure; problem, intended resolution, and frontend vs backend boundary; user story syntax for Story tickets; explicit business value; bug replication steps when type is bug; attachments when the description refers to visual or UI details. refinedHtml may use only p, br, strong, em, u, ul, ol, li, h2, h3, and a. Write a complete draft with headings for Summary, User story, Problem, Intended resolution, Frontend, Backend, and Business value. Fill every section from the title and description, including details that are only implied. For a bug, add numbered steps to reproduce from the screen and failure in the draft. Do not leave bracket placeholders or tell the submitter to fill a section in.",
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
