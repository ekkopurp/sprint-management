import { describe, expect, it } from "vitest";
import { needsIntakeReview } from "@/lib/intake/review";

describe("needsIntakeReview", () => {
  it("flags unreviewed intake tickets only", () => {
    expect(needsIntakeReview({ source: "intake", reviewed_at: null })).toBe(true);
    expect(needsIntakeReview({ source: "intake", reviewed_at: "2026-12-14T00:00:00Z" })).toBe(false);
    expect(needsIntakeReview({ source: "app", reviewed_at: null })).toBe(false);
  });
});
