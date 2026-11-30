"use client";

import { useActionState } from "react";
import { deleteCommentAction } from "@/lib/actions/comment-actions";

export function DeleteCommentButton({
  workspaceSlug,
  commentId,
}: {
  workspaceSlug: string;
  commentId: string;
}) {
  const [state, action, pending] = useActionState(deleteCommentAction, null);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="comment_id" value={commentId} />
      <button
        type="submit"
        disabled={pending}
        className="text-xs text-[var(--muted)] underline hover:text-red-700 disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {state?.error ? (
        <span role="alert" className="text-xs text-red-700">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
