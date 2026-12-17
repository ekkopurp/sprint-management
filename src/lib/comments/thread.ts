import type { CommentReaction, CommentRow } from "@/types/app";

export const COMMENT_EMOJI_GROUPS: { label: string; emojis: readonly string[] }[] = [
  {
    label: "Faces",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣",
      "🙂", "😉", "😊", "😇", "😍", "😘", "😗", "😙",
      "😋", "😛", "😜", "🤪", "😝", "🤗", "🤭", "🤔",
      "😐", "😑", "😶", "😏", "😒", "🙄", "😬", "😌",
      "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢",
      "🤠", "😎", "🤓", "😕", "😟", "😮", "😯", "😲",
      "😳", "🥺", "😨", "😰", "😢", "😭", "😱", "😖",
      "😞", "😓", "😩", "😫", "😤", "😡", "😠", "🤯",
    ],
  },
  {
    label: "Gestures",
    emojis: [
      "👍", "👎", "👏", "🙌", "👐", "🤝", "👊", "✊",
      "🤞", "✌️", "🤟", "🤘", "👌", "🤌", "👋", "🙏",
    ],
  },
  {
    label: "Hearts",
    emojis: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "💕", "💖", "💗"],
  },
  {
    label: "Marks",
    emojis: ["✅", "❌", "❗", "❓", "💯", "🔥", "⭐", "🌟", "💥", "✨", "🎉", "👀", "🚀", "💡"],
  },
];

export const COMMENT_EMOJIS: readonly string[] = COMMENT_EMOJI_GROUPS.flatMap(
  (group) => group.emojis,
);

const COMMENT_EMOJI_SET = new Set(COMMENT_EMOJIS);

export function isCommentEmoji(value: string): boolean {
  return COMMENT_EMOJI_SET.has(value);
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
  names: ReadonlyMap<string, string>,
): CommentReaction[] {
  const grouped = new Map<string, CommentReaction>();
  for (const row of rows) {
    const current = grouped.get(row.emoji) ?? {
      emoji: row.emoji,
      count: 0,
      reacted: false,
      names: [],
    };
    current.count += 1;
    if (row.user_id === currentUserId) current.reacted = true;
    current.names.push(names.get(row.user_id) || "Someone");
    grouped.set(row.emoji, current);
  }
  const order = new Map(COMMENT_EMOJIS.map((emoji, index) => [emoji, index]));
  return [...grouped.values()].sort((a, b) => {
    const aIndex = order.get(a.emoji) ?? COMMENT_EMOJIS.length;
    const bIndex = order.get(b.emoji) ?? COMMENT_EMOJIS.length;
    return aIndex - bIndex;
  });
}

/**
 * When a thread has more than one reply, the middle ones can be hidden.
 * The original comment stays, and `latest` is the newest reply in the thread.
 */
export function threadPreview(node: CommentNode): {
  hiddenCount: number;
  latest: CommentNode | null;
} {
  let count = 0;
  let latest: CommentNode | null = null;
  const walk = (current: CommentNode) => {
    for (const reply of current.replies) {
      count += 1;
      if (!latest || reply.comment.created_at >= latest.comment.created_at) latest = reply;
      walk(reply);
    }
  };
  walk(node);
  if (count <= 1) return { hiddenCount: 0, latest: null };
  return { hiddenCount: count - 1, latest };
}
