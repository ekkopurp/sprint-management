"use client";

import { useState } from "react";
import { deleteCommentAction } from "@/lib/actions/comment-actions";

export function DeleteCommentButton({
  workspaceSlug,
  commentId,
  onDeleted,
}: {
  workspaceSlug: string;
  commentId: string;
  onDeleted?: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setPending(true);
        setError(null);
        void deleteCommentAction(null, data).then((result) => {
          setPending(false);
          if (result?.error) setError(result.error);
          else onDeleted?.();
        });
      }}
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="comment_id" value={commentId} />
      <button
        type="submit"
        disabled={pending}
        className="text-xs text-[var(--muted)] underline hover:text-red-700 disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error ? (
        <span role="alert" className="text-xs text-red-700">
          {error}
        </span>
      ) : null}
    </form>
  );
}
