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

/** Build a structured draft from the submitter's own words. Does not invent missing facts. */
export function buildRulesRefinedHtml(input: {
  title: string;
  ticketType: string;
  description: string;
}): string {
  const text = htmlToPlainText(input.description) || input.description.trim();
  const parts = [
    section("Summary", input.title.trim() || "Untitled request"),
    section("Description", text),
  ];

  if (input.ticketType === "story" && !USER_STORY_RE.test(text)) {
    parts.push(
      section(
        "User story",
        "As a [role], I want to [goal], so that [benefit]. Replace the brackets with the people, goal, and benefit for this request.",
      ),
    );
  }
  if (!PROBLEM_RE.test(text)) {
    parts.push(section("Problem", "Describe the problem this request should solve."));
  }
  if (!RESOLUTION_RE.test(text)) {
    parts.push(section("Intended resolution", "Describe what should happen when this is done."));
  }
  if (!FRONTEND_RE.test(text) || !BACKEND_RE.test(text)) {
    parts.push(
      section(
        "Frontend and backend",
        "Frontend: describe the screens or user-facing change. Backend: describe the data, API, or processing change.",
      ),
    );
  }
  if (!BUSINESS_VALUE_RE.test(text)) {
    parts.push(
      section(
        "Business value",
        "State the business value, such as revenue, cost reduction, or operational efficiency.",
      ),
    );
  }
  if (input.ticketType === "bug" && !REPRO_RE.test(text)) {
    parts.push(
      "<h2>Steps to reproduce</h2><ol><li>Describe the first step.</li><li>Describe what you expected.</li><li>Describe what happened instead.</li></ol>",
    );
  }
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
              "You refine product ticket drafts. Return JSON only with keys findings, refinedHtml, and warnings. findings is an array of {criterion, severity, message}. criterion is one of readability, scope, user_story, business_value, bug_replication, attachments. Check: readable structure; problem, intended resolution, and frontend vs backend boundary; user story syntax for Story tickets; explicit business value; bug replication steps when type is bug; attachments when the description refers to visual or UI details. refinedHtml may use only p, br, strong, em, u, ul, ol, li, h2, h3, and a. Do not invent facts the submitter did not provide; use bracketed prompts for missing details.",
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
    if (!parsed?.refinedHtml) return fallback;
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
