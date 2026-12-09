import { describe, expect, it } from "vitest";
import {
  MAX_TAGS_PER_TICKET,
  TAG_NAME_MAX,
  isTagColor,
  isTagsUnavailableError,
  nextTagColor,
  parseTagNames,
  parseTicketTags,
} from "@/lib/tickets/tags";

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

describe("parseTicketTags", () => {
  const UUID = "123e4567-e89b-42d3-a456-426614174000";

  it("reads chip picker fields", () => {
    const result = parseTicketTags(
      (key) => (key === "tags_mode" ? "chips" : ""),
      (key) => {
        if (key === "tag_ids") return [UUID];
        if (key === "new_tag_names") return ["urgent"];
        if (key === "new_tag_colors") return ["#dc2626"];
        return [];
      },
    );
    expect(result).toEqual({
      ok: true,
      tagIds: [UUID],
      newTags: [{ name: "urgent", color: "#dc2626" }],
    });
  });

  it("auto-assigns a palette color when the new tag color is missing", () => {
    const result = parseTicketTags(
      (key) => (key === "tags_mode" ? "chips" : ""),
      (key) => (key === "new_tag_names" ? ["ops"] : []),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.newTags).toHaveLength(1);
      expect(isTagColor(result.newTags[0].color)).toBe(true);
    }
  });
});

describe("nextTagColor / isTagColor", () => {
  it("returns palette values", () => {
    expect(isTagColor(nextTagColor(0))).toBe(true);
    expect(isTagColor(nextTagColor("frontend"))).toBe(true);
    expect(isTagColor("#ffffff")).toBe(false);
  });
});

describe("isTagsUnavailableError", () => {
  it("matches PostgREST schema-cache misses for tags", () => {
    expect(
      isTagsUnavailableError(
        "Could not find the table 'public.tags' in the schema cache",
      ),
    ).toBe(true);
    expect(
      isTagsUnavailableError('relation "public.ticket_tags" does not exist'),
    ).toBe(true);
  });

  it("ignores unrelated errors", () => {
    expect(isTagsUnavailableError("permission denied for table tickets")).toBe(false);
  });
});
