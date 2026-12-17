import { describe, expect, it } from "vitest";
import {
  buildMentionHandles,
  extractMentionedUserIds,
  filterPeopleByName,
  mentionHandleFor,
  mentionName,
  mentionPeople,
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

describe("name mentions", () => {
  it("uses the display name in the suggestion list", () => {
    expect(mentionName(jane)).toBe("Jane");
    expect(mentionName(bob)).toBe("Bob");
    const erin = {
      user_id: "u4",
      email: "erin.lavender+cursortest@example.com",
      display_name: "Erin Test 4",
    };
    expect(mentionPeople([jane, erin], jane.user_id).map((person) => person.name)).toEqual([
      "Erin Test 4",
    ]);
  });

  it("matches a prefix of the name or of a later word", () => {
    const choices = [
      { id: "1", name: "Erin Test 4" },
      { id: "2", name: "Eric" },
      { id: "3", name: "Sam Rivera" },
    ];
    expect(filterPeopleByName(choices, "Eri").map((choice) => choice.name)).toEqual([
      "Erin Test 4",
      "Eric",
    ]);
    expect(filterPeopleByName(choices, "test").map((choice) => choice.id)).toEqual(["1"]);
    expect(filterPeopleByName(choices, "zzz")).toEqual([]);
  });

  it("reads a person chip as well as an older @handle", () => {
    const erin = {
      user_id: "123e4567-e89b-42d3-a456-426614174099",
      email: "erin.lavender+cursortest@example.com",
      display_name: "Erin Test 4",
    };
    const body = `<p>Hi <span data-user-mention="${erin.user_id}">@Erin Test 4</span> and @bob</p>`;
    expect(extractMentionedUserIds(body, [jane, bob, erin]).sort()).toEqual([
      "123e4567-e89b-42d3-a456-426614174099",
      "u2",
    ]);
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
