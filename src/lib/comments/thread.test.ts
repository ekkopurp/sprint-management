import { describe, expect, it } from "vitest";
import { buildCommentTree, groupReactions } from "@/lib/comments/thread";
import type { CommentRow } from "@/types/app";

function comment(id: string, parent_id: string | null, body: string): CommentRow {
  return {
    id,
    author_id: "author",
    author_label: "Erin Test 4",
    body,
    created_at: "2026-12-17T00:00:00Z",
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
  it("counts an emoji and remembers whether the current user used it", () => {
    expect(
      groupReactions(
        [
          { emoji: "👍", user_id: "me" },
          { emoji: "👍", user_id: "them" },
          { emoji: "🎉", user_id: "them" },
        ],
        "me",
      ),
    ).toEqual([
      { emoji: "👍", count: 2, reacted: true },
      { emoji: "🎉", count: 1, reacted: false },
    ]);
  });
});
