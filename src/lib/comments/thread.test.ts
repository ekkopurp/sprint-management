import { describe, expect, it } from "vitest";
import { buildCommentTree, COMMENT_EMOJIS, groupReactions, isCommentEmoji, threadPreview } from "@/lib/comments/thread";
import type { CommentRow } from "@/types/app";

function comment(
  id: string,
  parent_id: string | null,
  body: string,
  created_at = "2026-12-17T00:00:00Z",
): CommentRow {
  return {
    id,
    author_id: "author",
    author_label: "Erin Test 4",
    body,
    created_at,
    edited_at: null,
    parent_id,
    reactions: [],
  };
}

describe("buildCommentTree", () => {
  it("keeps every comment, with replies nested under their parent", () => {
    const tree = buildCommentTree([
      comment("a", null, "first"),
      comment("b", null, "second"),
      comment("c", "a", "reply"),
      comment("d", "missing", "orphan"),
    ]);
    expect(tree.map((node) => node.comment.id)).toEqual(["a", "b", "d"]);
    expect(tree[0].replies.map((node) => node.comment.body)).toEqual(["reply"]);
    expect(tree).toHaveLength(3);
  });
});

describe("groupReactions", () => {
  it("counts an emoji, records who used it, and remembers the current user", () => {
    const names = new Map([
      ["me", "Erin Test 4"],
      ["them", "Sam Rivera"],
    ]);
    expect(
      groupReactions(
        [
          { emoji: "👍", user_id: "me" },
          { emoji: "👍", user_id: "them" },
          { emoji: "🎉", user_id: "them" },
        ],
        "me",
        names,
      ),
    ).toEqual([
      { emoji: "👍", count: 2, reacted: true, names: ["Erin Test 4", "Sam Rivera"] },
      { emoji: "🎉", count: 1, reacted: false, names: ["Sam Rivera"] },
    ]);
  });

  it("offers a large library that still includes the original reactions", () => {
    expect(COMMENT_EMOJIS.length).toBeGreaterThan(40);
    expect(isCommentEmoji("👍")).toBe(true);
    expect(isCommentEmoji("👀")).toBe(true);
    expect(isCommentEmoji("not-an-emoji")).toBe(false);
  });
});

describe("threadPreview", () => {
  it("hides the replies between the original comment and the newest one", () => {
    const root = comment("a", null, "original", "2026-12-17T00:00:00Z");
    const tree = buildCommentTree([
      root,
      comment("b", "a", "first reply", "2026-12-17T00:01:00Z"),
      comment("c", "b", "nested", "2026-12-17T00:02:00Z"),
      comment("d", "a", "latest", "2026-12-17T00:03:00Z"),
    ]);
    expect(threadPreview(tree[0])).toEqual({
      hiddenCount: 2,
      latest: expect.objectContaining({
        comment: expect.objectContaining({ id: "d" }),
      }),
    });
  });

  it("leaves a single reply visible with nothing to expand", () => {
    const tree = buildCommentTree([
      comment("a", null, "original"),
      comment("b", "a", "only reply", "2026-12-17T00:01:00Z"),
    ]);
    expect(threadPreview(tree[0])).toEqual({ hiddenCount: 0, latest: null });
  });
});
