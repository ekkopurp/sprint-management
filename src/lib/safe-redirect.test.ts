import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-redirect";

describe("safeNextPath", () => {
  it("allows same-site paths including invite links", () => {
    expect(safeNextPath("/invite/abc_DEF-123")).toBe("/invite/abc_DEF-123");
    expect(safeNextPath("/w/team/settings/members")).toBe("/w/team/settings/members");
  });
  it("rejects external or malformed targets", () => {
    expect(safeNextPath("https://evil.com")).toBe("/home");
    expect(safeNextPath("//evil.com")).toBe("/home");
    expect(safeNextPath("/\\evil.com")).toBe("/home");
    expect(safeNextPath(undefined)).toBe("/home");
    expect(safeNextPath(null, "/x")).toBe("/x");
  });
});
