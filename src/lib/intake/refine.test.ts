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
    expect(result.findings.length).toBeGreaterThan(0);
  });
});
