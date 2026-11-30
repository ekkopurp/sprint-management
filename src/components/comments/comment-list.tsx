import { DeleteCommentButton } from "@/components/comments/delete-comment-button";
import { segmentComment, type MentionableMember } from "@/lib/comments/mentions";
import { formatTimestamp } from "@/lib/format";
import type { CommentRow } from "@/types/app";

export function CommentList({
  workspaceSlug,
  comments,
  members,
  currentUserId,
  isAdmin,
  canDelete,
}: {
  workspaceSlug: string;
  comments: CommentRow[];
  members: MentionableMember[];
  currentUserId: string;
  isAdmin: boolean;
  canDelete: boolean;
}) {
  if (!comments.length) {
    return <p className="text-sm text-[var(--muted)]">No comments yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span>
              <strong className="text-[var(--ink)]">{comment.author_label}</strong> ·{" "}
              {formatTimestamp(comment.created_at)}
            </span>
            {canDelete && (comment.author_id === currentUserId || isAdmin) ? (
              <DeleteCommentButton workspaceSlug={workspaceSlug} commentId={comment.id} />
            ) : null}
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--ink)]">
            {segmentComment(comment.body, members).map((segment, index) =>
              segment.member ? (
                <span
                  key={index}
                  title={segment.member.email}
                  className="rounded bg-teal-100 px-1 font-medium text-teal-900"
                >
                  {segment.text}
                </span>
              ) : (
                <span key={index}>{segment.text}</span>
              ),
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
