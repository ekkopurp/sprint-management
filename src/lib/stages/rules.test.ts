import { describe, expect, it } from "vitest";
import { STAGE_NAME_MAX, moveStageId, parseStageName } from "@/lib/stages/rules";

describe("parseStageName", () => {
  it("trims and collapses spaces", () => {
    expect(parseStageName("  Code   Review ")).toEqual({ ok: true, name: "Code Review" });
  });

  it("rejects empty and overlong names", () => {
    expect(parseStageName("   ").ok).toBe(false);
    expect(parseStageName("x".repeat(STAGE_NAME_MAX + 1)).ok).toBe(false);
    expect(parseStageName("x".repeat(STAGE_NAME_MAX)).ok).toBe(true);
  });
});

describe("moveStageId", () => {
  const ids = ["a", "b", "c"];

  it("swaps with the neighbour", () => {
    expect(moveStageId(ids, "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveStageId(ids, "b", "down")).toEqual(["a", "c", "b"]);
  });

  it("returns null at the ends or for an unknown id", () => {
    expect(moveStageId(ids, "a", "up")).toBeNull();
    expect(moveStageId(ids, "c", "down")).toBeNull();
    expect(moveStageId(ids, "z", "up")).toBeNull();
  });

  it("does not mutate the input", () => {
    moveStageId(ids, "b", "up");
    expect(ids).toEqual(["a", "b", "c"]);
  });
});
