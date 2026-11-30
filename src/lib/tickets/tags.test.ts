import { describe, expect, it } from "vitest";
import { MAX_TAGS_PER_TICKET, TAG_NAME_MAX, parseTagNames } from "@/lib/tickets/tags";

describe("parseTagNames", () => {
  it("splits on commas and new lines, trims, strips #", () => {
    expect(parseTagNames(" Frontend, #urgent\n  api  ,, ")).toEqual({
      ok: true,
      names: ["Frontend", "urgent", "api"],
    });
  });

  it("collapses case-insensitive duplicates, keeping the first spelling", () => {
    expect(parseTagNames("Bug, bug, BUG")).toEqual({ ok: true, names: ["Bug"] });
  });

  it("allows an empty list", () => {
    expect(parseTagNames("")).toEqual({ ok: true, names: [] });
  });

  it("rejects overly long names", () => {
    const result = parseTagNames("a".repeat(TAG_NAME_MAX + 1));
    expect(result.ok).toBe(false);
  });

  it("rejects too many tags", () => {
    const many = Array.from({ length: MAX_TAGS_PER_TICKET + 1 }, (_, i) => `t${i}`).join(",");
    expect(parseTagNames(many).ok).toBe(false);
  });
});
