import { describe, expect, it } from "vitest";
import { matchesBacklogReviewView, needsIntakeReview } from "@/lib/intake/review";

describe("needsIntakeReview", () => {
  it("flags unreviewed intake tickets only", () => {
    expect(needsIntakeReview({ source: "intake", reviewed_at: null })).toBe(true);
    expect(needsIntakeReview({ source: "intake", reviewed_at: "2026-12-14T00:00:00Z" })).toBe(false);
    expect(needsIntakeReview({ source: "app", reviewed_at: null })).toBe(false);
  });
});

describe("matchesBacklogReviewView", () => {
  const intakeOpen = { source: "intake", reviewed_at: null };
  const intakeDone = { source: "intake", reviewed_at: "2026-12-14T00:00:00Z" };
  const created = { source: "app", reviewed_at: null };

  it("keeps every ticket on All", () => {
    expect(matchesBacklogReviewView(intakeOpen, "all")).toBe(true);
    expect(matchesBacklogReviewView(intakeDone, "all")).toBe(true);
    expect(matchesBacklogReviewView(created, "all")).toBe(true);
  });

  it("separates intake tickets that still need review from ones already reviewed", () => {
    expect(matchesBacklogReviewView(intakeOpen, "needs_review")).toBe(true);
    expect(matchesBacklogReviewView(intakeDone, "needs_review")).toBe(false);
    expect(matchesBacklogReviewView(created, "needs_review")).toBe(false);

    expect(matchesBacklogReviewView(intakeDone, "reviewed")).toBe(true);
    expect(matchesBacklogReviewView(intakeOpen, "reviewed")).toBe(false);
    expect(matchesBacklogReviewView(created, "reviewed")).toBe(false);
  });
});
