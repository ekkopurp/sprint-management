import { describe, expect, it } from "vitest";
import { htmlToPlainText, sanitizeIntakeHtml } from "@/lib/intake/sanitize";

describe("sanitizeIntakeHtml", () => {
  it("keeps allowed formatting and removes scripts", () => {
    const html = sanitizeIntakeHtml(
      `<p>Hello <strong>team</strong></p><script>alert(1)</script><img src=x onerror=alert(1)>`,
    );
    expect(html).toContain("<strong>team</strong>");
    expect(html).not.toContain("script");
    expect(html).not.toContain("img");
    expect(html).not.toContain("alert");
  });

  it("drops unsafe links and keeps https links", () => {
    const html = sanitizeIntakeHtml(
      `<a href="javascript:alert(1)">bad</a><a href="https://example.com">good</a>`,
    );
    expect(html).toContain('href="https://example.com"');
    expect(html).not.toContain("javascript:");
  });

  it("marks add-detail paragraphs so they can be shown in red", () => {
    const html = sanitizeIntakeHtml("<h2>Problem</h2><p><strong>Add detail:</strong> Name what is wrong.</p>");
    expect(html).toContain('<p class="text-red-700"><strong>Add detail:</strong> Name what is wrong.</p>');
  });

  it("extracts plain text", () => {
    expect(htmlToPlainText("<h2>Title</h2><p>Body text</p>")).toContain("Body text");
  });

  it("keeps underline and app-hosted images, and drops unsafe image sources", () => {
    const html = sanitizeIntakeHtml(
      `<p><u>note</u></p><img src="/api/ticket-images/123e4567-e89b-42d3-a456-426614174000" alt="shot" onerror="alert(1)"><img src="javascript:alert(1)" alt="bad">`,
    );
    expect(html).toContain("<u>note</u>");
    expect(html).toContain(
      'src="/api/ticket-images/123e4567-e89b-42d3-a456-426614174000"',
    );
    expect(html).toContain('alt="shot"');
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
  });

  it("keeps a person mention chip and drops other span attributes", () => {
    const html = sanitizeIntakeHtml(
      `<p>Hi <span data-user-mention="123e4567-e89b-42d3-a456-426614174000" onclick="alert(1)">@Erin Test 4</span></p>`,
    );
    expect(html).toContain('data-user-mention="123e4567-e89b-42d3-a456-426614174000"');
    expect(html).toContain("@Erin Test 4");
    expect(html).not.toContain("onclick");
  });
});
