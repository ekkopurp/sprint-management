import { describe, expect, it } from "vitest";
import {
  buildMentionHandles,
  extractMentionedUserIds,
  mentionHandleFor,
  segmentComment,
} from "@/lib/comments/mentions";

const jane = { user_id: "u1", email: "Jane.Doe@acme.com", display_name: "Jane" };
const bob = { user_id: "u2", email: "bob@acme.com", display_name: null };
const members = [jane, bob];

describe("mention handles", () => {
  it("uses the part before the @ in lower case", () => {
    expect([...buildMentionHandles(members).keys()].sort()).toEqual([
      "bob",
      "jane.doe",
    ]);
  });

  it("falls back to the full email when two people share the first part", () => {
    const other = { user_id: "u3", email: "bob@other.org", display_name: null };
    const handles = buildMentionHandles([bob, other]);
    expect([...handles.keys()].sort()).toEqual(["bob@acme.com", "bob@other.org"]);
    expect(mentionHandleFor(other, [bob, other])).toBe("bob@other.org");
  });
});

describe("extractMentionedUserIds", () => {
  it("finds members, ignoring case and duplicates", () => {
    expect(extractMentionedUserIds("hi @Bob and @bob, cc @jane.doe", members).sort()).toEqual([
      "u1",
      "u2",
    ]);
  });

  it("ignores names that are not members", () => {
    expect(extractMentionedUserIds("hello @stranger", members)).toEqual([]);
  });

  it("ignores trailing sentence punctuation", () => {
    expect(extractMentionedUserIds("thanks @bob.", members)).toEqual(["u2"]);
    expect(extractMentionedUserIds("ask @jane.doe.", members)).toEqual(["u1"]);
  });

  it("does not treat the domain of an email address as a mention", () => {
    expect(extractMentionedUserIds("write to someone@bob.com", members)).toEqual([]);
  });

  it("matches a full email when it is unambiguous or required", () => {
    const other = { user_id: "u3", email: "bob@other.org", display_name: null };
    expect(extractMentionedUserIds("ping @bob@other.org", [bob, other])).toEqual(["u3"]);
    expect(extractMentionedUserIds("ping @bob", [bob, other])).toEqual([]);
  });
});

describe("segmentComment", () => {
  it("keeps the original text and marks mentions", () => {
    const segments = segmentComment("Hey @bob, please look. @nobody too", members);
    expect(segments.map((s) => s.text).join("")).toBe("Hey @bob, please look. @nobody too");
    expect(segments.filter((s) => s.member).map((s) => s.text)).toEqual(["@bob"]);
  });

  it("handles a mention at the very start and end", () => {
    const segments = segmentComment("@bob @jane.doe", members);
    expect(segments.filter((s) => s.member).map((s) => s.member!.user_id)).toEqual([
      "u2",
      "u1",
    ]);
    expect(segments.map((s) => s.text).join("")).toBe("@bob @jane.doe");
  });
});
