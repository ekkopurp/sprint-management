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

  it("extracts plain text", () => {
    expect(htmlToPlainText("<h2>Title</h2><p>Body text</p>")).toContain("Body text");
  });
});
