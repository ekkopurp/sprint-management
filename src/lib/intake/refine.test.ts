import { describe, expect, it } from "vitest";
import { evaluateTicketDraft, liveDraftRecommendations, rulesRefine } from "@/lib/intake/refine";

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

  it("shows specific gaps before a draft is written and drops them as sections are filled", () => {
    const empty = liveDraftRecommendations({
      title: "",
      ticketType: "story",
      description: "",
    });
    expect(empty.some((item) => item.startsWith("User story:"))).toBe(true);
    expect(empty.some((item) => item.startsWith("Business value:"))).toBe(true);
    expect(empty.join(" ")).toMatch(/easier for people or clients/i);

    const filled = liveDraftRecommendations({
      title: "Payroll giving shortcode",
      ticketType: "story",
      description: [
        "Goal State: Add a payroll giving shortcode.",
        "Current State: Payroll giving has no shortcode.",
        "Proposed Change: Create the shortcode and document it on the settings page. It calls the API.",
        "Pros: This increases adoption and reduces implementation errors.",
      ].join("\n"),
    });
    expect(filled.some((item) => item.startsWith("Business value:"))).toBe(false);
    expect(filled.some((item) => item.startsWith("Problem:"))).toBe(false);
    expect(filled.some((item) => item.startsWith("Intended resolution:"))).toBe(false);
  });

  it("asks for detail instead of pasting a thin title into sentences", () => {
    const result = rulesRefine({
      title: "Hosted Page",
      ticketType: "story",
      description: "Need a change",
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(/Add detail:/);
    expect(html).toMatch(/title points at the hosted page/i);
    expect(html).not.toMatch(/complete the change for|no longer blocked on|Deliver Hosted Page/i);
    expect(html).not.toMatch(/As a user, I want/i);
    expect(html).not.toMatch(/donor|donation revenue|operational efficiency/i);
    expect(html).not.toMatch(/replace the brackets|describe the problem|\[role\]/i);
    expect(result.findings.length).toBeGreaterThan(0);
  });

  it("writes suggested copy from a clear description and leaves unsupported sections open", () => {
    const result = rulesRefine({
      title: "Hosted Page checkout",
      ticketType: "story",
      description: "The button on the hosted page screen is broken, so donors cannot finish checkout.",
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(
      /Suggested copy:[\s\S]*As a donor, I want to use the button on the hosted page, so that I can finish checkout/i,
    );
    expect(html).toMatch(/button on the hosted page screen is broken, so donors cannot finish checkout/i);
    expect(html).toMatch(
      /Suggested copy:[\s\S]*When this is done, the button on the hosted page screen works, so donors can finish checkout/i,
    );
    expect(html).toMatch(/On the hosted page, the button should let donors finish checkout/i);
    expect(html).toMatch(/<h2>Backend<\/h2><p class="text-red-700"><strong>Add detail:<\/strong>/);
    expect(html).toMatch(/<h2>Business value<\/h2><p class="text-red-700"><strong>Add detail:<\/strong>/);
    expect(html).not.toMatch(/store and return the data|operational efficiency|complete the change for/i);
    expect(html).not.toMatch(/donation revenue|hosted donation page/i);
    expect(html).not.toContain("Details from the draft");
  });

  it("keeps a longer description intact under the matching sections", () => {
    const result = rulesRefine({
      title: "Payroll export",
      ticketType: "story",
      description:
        "Finance admins cannot export payroll giving from the reports page. The export should download a spreadsheet. The server needs a report endpoint. This saves time during month-end review.",
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toContain("Finance admins cannot export payroll giving from the reports page.");
    expect(html).toContain("The export should download a spreadsheet.");
    expect(html).toContain("The server needs a report endpoint.");
    expect(html).toContain("This saves time during month-end review.");
    expect(html).toMatch(/<h2>Problem<\/h2>[\s\S]*cannot export payroll giving/);
    expect(html).toMatch(/<h2>Intended resolution<\/h2>[\s\S]*download a spreadsheet/);
    expect(html).toMatch(/<h2>Backend<\/h2>[\s\S]*report endpoint/);
    expect(html).toMatch(/<h2>Business value<\/h2>[\s\S]*saves time during month-end review/);
    expect(html).not.toMatch(/complete the change for Payroll export/i);
  });

  it("keeps requested button wording in the draft without a suggested-copy section", () => {
    const result = rulesRefine({
      title: "Checkout button label",
      ticketType: "story",
      description: 'The checkout button label is unclear. The button should say "Finish checkout".',
      attachmentCount: 0,
    });
    expect(result.refinedHtml).toMatch(/Finish checkout/);
    expect(result.refinedHtml).not.toMatch(/<h2>Suggested copy<\/h2>/);
  });

  it("reads goal, current state, proposed change, and pros as ticket sections", () => {
    const result = rulesRefine({
      title: "Payroll giving shortcode",
      ticketType: "story",
      description: [
        "Goal State: Add a payroll giving shortcode to the donation plugin.",
        "Current State:",
        "Matching gifts have a shortcode. Payroll giving does not. Users paste a raw HTML block.",
        "Proposed Change:",
        "Create a payroll giving shortcode in the plugin.",
        "Document it on the plugin settings page next to the other shortcodes.",
        "The shortcode calls the payroll script with the client's API key.",
        "Pros:",
        "Reduces implementation errors from broken HTML pastes.",
        "Increases adoption by making payroll giving easier to deploy.",
        "Cons:",
        "Requires a minor plugin version update.",
      ].join("\n"),
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(/<h2>Summary<\/h2>[\s\S]*payroll giving shortcode/i);
    expect(html).toMatch(/<h2>Problem<\/h2>[\s\S]*Payroll giving does not/);
    expect(html).toMatch(/<h2>Intended resolution<\/h2>[\s\S]*Create a payroll giving shortcode/);
    expect(html).toMatch(/<h2>Business value<\/h2>[\s\S]*Increases adoption/);
    expect(html).toMatch(/<h2>Business value<\/h2>[\s\S]*implementation errors/);
    expect(html).toMatch(/<h2>Frontend<\/h2>[\s\S]*settings page/);
    expect(html).toMatch(/<h2>Backend<\/h2>[\s\S]*API key/);
    expect(html).toMatch(/<h2>Other details<\/h2>[\s\S]*minor plugin version/);
    expect(html).not.toMatch(/<h2>Suggested copy<\/h2>/);
    expect(html).not.toMatch(/Proposed Change Create/);
  });

  it("splits section labels that share one paragraph in the editor", () => {
    const description =
      "Goal State: Add a payroll giving shortcode to the donation plugin. Current State: Payroll giving has no shortcode. Users paste raw HTML. Proposed Change: Create the shortcode and document it on the settings page. Pros: This increases adoption and reduces implementation errors. Cons: Requires a minor plugin update.";
    const html = rulesRefine({
      title: "Payroll giving shortcode",
      ticketType: "story",
      description,
      attachmentCount: 0,
    }).refinedHtml;
    expect(html).toMatch(/<h2>Problem<\/h2>[\s\S]*no shortcode/);
    expect(html).not.toMatch(/<h2>Summary<\/h2>[\s\S]*Current State:/);
    expect(html).toMatch(/<h2>Business value<\/h2>[\s\S]*increases adoption/i);
    expect(html).not.toMatch(/Proposed Change Create/);
    const gaps = liveDraftRecommendations({
      title: "Payroll giving shortcode",
      ticketType: "story",
      description,
    });
    expect(gaps.some((item) => item.startsWith("Problem:"))).toBe(false);
    expect(gaps.some((item) => item.startsWith("Business value:"))).toBe(false);
  });

  it("keeps a comparison draft under the headings the writer used", () => {
    const result = rulesRefine({
      title: "Volunteering blocklist",
      ticketType: "story",
      description: [
        "<p>The blocklist for the volunteering module doesn't work like the blocklist for the matching module. Make the volunteering module blocklist work the same way as the matching module blocklist.</p>",
        "<p>How the matching module works:</p>",
        "<ul><li>Matching Settings → Blocklist navigates the matching blocklist.</li>",
        "<li>An individual can click \"add emails\" and type email addresses to add. They can type as many emails as they want, separated by commas. Once they hit enter, all the emails are separated into the datatable of the blocklist.</li></ul>",
        "<p>How the volunteering module currently works:</p>",
        "<ul><li>Volunteering Settings → Blocklist navigates the volunteering blocklist.</li>",
        "<li>An individual clicks \"add emails\" but then they are presented with a dropdown of all the emails that have ever flowed into the volunteering module. This is a long list to parse through and it's difficult to scroll and select the desired emails.</li></ul>",
      ].join(""),
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(/<h2>Problem<\/h2>[\s\S]*How the volunteering module currently works[\s\S]*dropdown of all the emails/);
    expect(html).toMatch(/<h2>Intended resolution<\/h2>[\s\S]*same way as the matching module blocklist[\s\S]*Matching Settings/);
    expect(html).toMatch(/separated by commas/);
    expect(html).not.toMatch(/<h2>Intended resolution<\/h2>[\s\S]*dropdown of all the emails/);
    expect(html).toMatch(/As an individual, I want the volunteering module blocklist to work the same way as the matching module blocklist, so that I do not have to scroll a long list to select the desired emails/i);
    expect(html).toMatch(/People do not have to scroll a long list to select the desired emails/i);
    expect(html).toMatch(/Volunteering Settings → Blocklist should let the person do what Matching Settings → Blocklist already allows/);
    expect(html).toMatch(/<h2>Backend<\/h2><p class="text-red-700"><strong>Add detail:<\/strong>[\s\S]*stored/);
    expect(html).not.toMatch(/currently works:\./i);
    expect(html).not.toMatch(/<h2>Suggested copy<\/h2>/);
  });

  it("keeps a comparison when the editor puts the headings inside the list", () => {
    const result = rulesRefine({
      title: "Volunteering blocklist",
      ticketType: "story",
      description: [
        "<p>The blocklist for the volunteering module doesn't work like the blocklist for the matching module. Make the volunteering module blocklist work the same way as the matching module blocklist.</p>",
        "<ul>",
        "<li>How the matching module works:</li>",
        "<li>Matching Settings → Blocklist navigates the matching blocklist.</li>",
        "<li>An individual can click \"add emails\" and type email addresses to add.</li>",
        "<div>How the volunteering module currently works:</div>",
        "<li>Volunteering Settings → Blocklist navigates the volunteering blocklist.</li>",
        "<li>An individual clicks \"add emails\" but then they are presented with a dropdown of all the emails. This is a long list and it's difficult to scroll and select the desired emails.</li>",
        "</ul>",
      ].join(""),
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(/<h2>Intended resolution<\/h2>[\s\S]*Matching Settings → Blocklist/);
    expect(html).toMatch(/<h2>Problem<\/h2>[\s\S]*dropdown of all the emails/);
    expect(html).not.toMatch(/<h2>Intended resolution<\/h2>[\s\S]*dropdown of all the emails/);
    expect(html).toMatch(/Volunteering Settings → Blocklist should let the person do what Matching Settings → Blocklist already allows/);
  });

  it("keeps reference bullets that were not given their own heading", () => {
    const result = rulesRefine({
      title: "Volunteering blocklist",
      ticketType: "story",
      description: [
        "<p>The blocklist for the volunteering module doesn't work like the blocklist for the matching module. Make the volunteering module blocklist work the same way as the matching module blocklist.</p>",
        "<ul><li>Matching Settings → Blocklist navigates the matching blocklist.</li>",
        "<li>An individual can click \"add emails\" and type email addresses to add.</li></ul>",
        "<p>How the volunteering module currently works:</p>",
        "<ul><li>Volunteering Settings → Blocklist navigates the volunteering blocklist.</li>",
        "<li>An individual clicks \"add emails\" but then they are presented with a dropdown of all the emails. This is a long list and it's difficult to scroll and select the desired emails.</li></ul>",
      ].join(""),
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(/<h2>Intended resolution<\/h2>[\s\S]*Matching Settings → Blocklist/);
    expect(html).toMatch(/<h2>Problem<\/h2>[\s\S]*dropdown of all the emails/);
    expect(html).not.toMatch(/<h2>Intended resolution<\/h2>[\s\S]*dropdown of all the emails/);
  });

  it("keeps a problem and solution list from being split by the word add", () => {
    const result = rulesRefine({
      title: "Invite teammates",
      ticketType: "story",
      description:
        "<p>Problem:</p><ul><li>Admins cannot invite a teammate from the people screen.</li></ul><p>Solution:</p><ul><li>Add an invite button on the people screen.</li></ul>",
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    const problem = html.slice(html.indexOf("<h2>Problem</h2>"), html.indexOf("<h2>Intended resolution</h2>"));
    expect(problem).toMatch(/cannot invite a teammate/);
    expect(problem).not.toMatch(/invite button/);
    expect(html).toMatch(/<h2>Intended resolution<\/h2>[\s\S]*Add an invite button on the people screen/);
    expect(html).toMatch(/As an admin, I want to add an invite button on the people screen/i);
  });

  it("keeps expected and actual behavior apart and preserves numbered steps", () => {
    const result = rulesRefine({
      title: "Report save",
      ticketType: "bug",
      description:
        "<p>Actual:</p><ul><li>The save button on the report screen does nothing.</li></ul><p>Expected:</p><ul><li>The report downloads.</li></ul><p>Steps:</p><ol><li>Open the report screen.</li><li>Click Save.</li></ol>",
      attachmentCount: 0,
    });
    const html = result.refinedHtml;
    expect(html).toMatch(/<h2>Problem<\/h2>[\s\S]*does nothing/);
    expect(html).toMatch(/<h2>Intended resolution<\/h2>[\s\S]*The report downloads/);
    expect(html).not.toMatch(/<h2>Intended resolution<\/h2>[\s\S]*does nothing/);
    const steps = html.slice(html.indexOf("<h2>Steps to reproduce</h2>"));
    expect(steps.indexOf("Open the report screen.")).toBeLessThan(steps.indexOf("Click Save."));
  });

  it("leaves a user story the writer already finished unchanged", () => {
    const result = rulesRefine({
      title: "Roster export",
      ticketType: "story",
      description:
        "<p>As a coordinator, I want to export the roster, so that event check-in is faster.</p><p>Problem:</p><ul><li>The roster screen cannot export.</li></ul><p>Solution:</p><ul><li>Add an export button on the roster screen.</li></ul>",
      attachmentCount: 0,
    });
    const story = result.refinedHtml.slice(
      result.refinedHtml.indexOf("<h2>User story</h2>"),
      result.refinedHtml.indexOf("<h2>Problem</h2>"),
    );
    expect(story).toBe(
      "<h2>User story</h2><p>As a coordinator, I want to export the roster, so that event check-in is faster.</p>",
    );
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
    expect(result.refinedHtml).toMatch(/Use the button on that screen/i);
    expect(result.refinedHtml).not.toMatch(/Broken button|Describe the first step/i);
  });
});
