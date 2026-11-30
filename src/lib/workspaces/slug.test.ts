import { describe, expect, it } from "vitest";
import {
  slugify,
  slugWithSuffix,
  validateWorkspaceName,
} from "@/lib/workspaces/slug";

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Team Rocket!")).toBe("team-rocket");
  });
  it("strips accents and symbols", () => {
    expect(slugify("  Café & Co.  ")).toBe("cafe-co");
  });
  it("falls back when nothing usable remains", () => {
    expect(slugify("!!!")).toBe("workspace");
  });
  it("limits length without trailing hyphen", () => {
    const slug = slugify(`${"a".repeat(47)} bbbbbb`);
    expect(slug.length).toBeLessThanOrEqual(48);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("slugWithSuffix", () => {
  it("appends a cleaned suffix", () => {
    expect(slugWithSuffix("team", "K3X9")).toBe("team-k3x9");
  });
  it("keeps total length within the limit", () => {
    expect(slugWithSuffix("a".repeat(48), "abcd").length).toBeLessThanOrEqual(48);
  });
});

describe("validateWorkspaceName", () => {
  it("rejects too short and too long", () => {
    expect(validateWorkspaceName(" a ")).not.toBeNull();
    expect(validateWorkspaceName("x".repeat(61))).not.toBeNull();
  });
  it("accepts normal names", () => {
    expect(validateWorkspaceName("Product & Eng")).toBeNull();
  });
});
