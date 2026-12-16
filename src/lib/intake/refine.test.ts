import { describe, expect, it } from "vitest";
import { evaluateTicketDraft, rulesRefine } from "@/lib/intake/refine";

describe("refinement criteria", () => {
  it("flags a thin story draft", () => {
    const findings = evaluateTicketDraft({
      title: "Hosted page",
      ticketType: "story",
      description: "please fix",
      attachmentCount: 0,
    });
    const criteria = findings.map((finding) => finding.criterion);
    expect(criteria).toContain("readability");
    expect(criteria).toContain("user_story");
    expect(criteria).toContain("business_value");
    expect(criteria).toContain("scope");
  });

  it("flags missing bug steps and missing visual attachments", () => {
    const findings = evaluateTicketDraft({
      title: "Broken button",
      ticketType: "bug",
      description: "The button on the checkout screen does not work.",
      attachmentCount: 0,
    });
    const criteria = findings.map((finding) => finding.criterion);
    expect(criteria).toContain("bug_replication");
    expect(criteria).toContain("attachments");
  });

  it("accepts a structured story", () => {
    const findings = evaluateTicketDraft({
      title: "Payroll giving export",
      ticketType: "story",
      description:
        "<h2>Request</h2><p>As a finance admin, I want to export payroll giving, so that month-end review is faster.</p><p>The problem is the current screen cannot export. The intended resolution is a download button on the frontend and a backend report endpoint.</p><p>Business value: operational efficiency for finance.</p>",
      attachmentCount: 1,
    });
    expect(findings.map((finding) => finding.criterion)).not.toContain("user_story");
    expect(findings.map((finding) => finding.criterion)).not.toContain("business_value");
  });

  it("builds a refined draft", () => {
    const result = rulesRefine({
      title: "Hosted Page",
      ticketType: "story",
      description: "Need a change",
      attachmentCount: 0,
    });
    expect(result.refinedHtml).toContain("Hosted Page");
    expect(result.refinedHtml).toMatch(/As a user, I want to complete the change for Hosted Page/i);
    expect(result.refinedHtml).not.toMatch(/donor|donation revenue/i);
    expect(result.refinedHtml).not.toMatch(/replace the brackets|describe the problem|\[role\]/i);
    expect(result.findings.length).toBeGreaterThan(0);
  });

  it("fills missing sections from the draft instead of leaving prompts", () => {
    const result = rulesRefine({
      title: "Hosted Page checkout",
      ticketType: "story",
      description: "The button on the hosted page screen is broken, so donors cannot finish checkout.",
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(/As a donor, I want to use a working button on the hosted page, so that donors can finish checkout/i);
    expect(html).toMatch(/button on the hosted page screen is broken/i);
    expect(html).toMatch(/When this is done, the button on the hosted page screen works, so donors can finish checkout/i);
    expect(html).toMatch(/On the hosted page, change what the person sees and uses\. The result is that the button/i);
    expect(html).toMatch(/store and return the data the hosted page needs/i);
    expect(html).not.toContain("Details from the draft");
    expect(html).toMatch(/operational efficiency because donors can finish checkout/i);
    expect(html).not.toMatch(/donation revenue|hosted donation page/i);
    expect(html).not.toMatch(/request in the draft is true/i);
    expect(html).toContain("<h2>Frontend</h2>");
    expect(html).toContain("<h2>Backend</h2>");
    expect(html).not.toMatch(/describe the|replace the brackets|\[goal\]/i);
  });

  it("turns a bug description into concrete reproduction steps", () => {
    const result = rulesRefine({
      title: "Broken button",
      ticketType: "bug",
      description: "The button on the checkout screen does not work.",
      attachmentCount: 0,
    });
    expect(result.refinedHtml).toContain("<h2>Steps to reproduce</h2>");
    expect(result.refinedHtml).toMatch(/Open the checkout screen/i);
    expect(result.refinedHtml).not.toMatch(/Describe the first step/i);
  });
});
