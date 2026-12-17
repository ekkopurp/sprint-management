import type { CommentReaction, CommentRow } from "@/types/app";

export const COMMENT_EMOJIS = ["👍", "❤️", "🎉", "😄", "👀", "✅", "🚀", "🙌"] as const;

export type CommentEmoji = (typeof COMMENT_EMOJIS)[number];

export function isCommentEmoji(value: string): value is CommentEmoji {
  return (COMMENT_EMOJIS as readonly string[]).includes(value);
}

export type CommentNode = {
  comment: CommentRow;
  replies: CommentNode[];
};

/** Oldest first. A reply whose parent is missing is shown at the top level. */
export function buildCommentTree(comments: readonly CommentRow[]): CommentNode[] {
  const ids = new Set(comments.map((comment) => comment.id));
  const byParent = new Map<string | null, CommentRow[]>();
  for (const comment of comments) {
    const parent =
      comment.parent_id && ids.has(comment.parent_id) ? comment.parent_id : null;
    const list = byParent.get(parent) ?? [];
    list.push(comment);
    byParent.set(parent, list);
  }

  function nodes(parentId: string | null): CommentNode[] {
    return (byParent.get(parentId) ?? []).map((comment) => ({
      comment,
      replies: nodes(comment.id),
    }));
  }

  return nodes(null);
}

export function groupReactions(
  rows: readonly { emoji: string; user_id: string }[],
  currentUserId: string,
): CommentReaction[] {
  const grouped = new Map<string, CommentReaction>();
  for (const row of rows) {
    const current = grouped.get(row.emoji) ?? {
      emoji: row.emoji,
      count: 0,
      reacted: false,
    };
    current.count += 1;
    if (row.user_id === currentUserId) current.reacted = true;
    grouped.set(row.emoji, current);
  }
  return COMMENT_EMOJIS.flatMap((emoji) => {
    const reaction = grouped.get(emoji);
    return reaction ? [reaction] : [];
  });
}
