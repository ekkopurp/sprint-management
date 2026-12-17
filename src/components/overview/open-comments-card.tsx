"use client";

import Link from "next/link";
import { startTransition, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { cardClass, secondaryButtonClass } from "@/components/ui/styles";
import {
  dismissOverviewCommentAction,
  reactToOverviewCommentAction,
} from "@/lib/actions/overview-actions";
import { formatTimestamp } from "@/lib/format";
import { htmlToPlainText, looksLikeHtml } from "@/lib/intake/sanitize";
import type { OpenCommentItem } from "@/lib/overview/dashboard";

export function OpenCommentsCard({
  workspaceSlug,
  comments,
}: {
  workspaceSlug: string;
  comments: OpenCommentItem[];
}) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const visible = comments.filter((comment) => !hidden[comment.id]);

  return (
    <section className={`${cardClass} lg:col-span-2`} aria-labelledby="open-comments-heading">
      <h2 id="open-comments-heading" className="text-base font-medium text-[var(--ink)]">
        Open Comments
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Mentions that still need a reply or a reaction from you.
      </p>
      {visible.length ? (
        <ul className="mt-4 flex flex-col gap-3">
          {visible.map((comment) => (
            <li
              key={comment.id}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-xs text-[var(--muted)]">
                  <strong className="text-[var(--ink)]">{comment.author_label}</strong> mentioned
                  you on{" "}
                  <Link
                    href={`/w/${workspaceSlug}/backlog/${comment.ticket_number}`}
                    className="underline"
                  >
                    #{comment.ticket_number} {comment.ticket_title}
                  </Link>{" "}
                  · {formatTimestamp(comment.created_at)}
                </p>
                <div className="flex items-center gap-2">
                  <CommentAction
                    workspaceSlug={workspaceSlug}
                    commentId={comment.id}
                    label="React"
                    pendingLabel="Saving…"
                    action={reactToOverviewCommentAction}
                    onDone={() => setHidden((prev) => ({ ...prev, [comment.id]: true }))}
                  />
                  <CommentAction
                    workspaceSlug={workspaceSlug}
                    commentId={comment.id}
                    label="Dismiss"
                    pendingLabel="Dismissing…"
                    action={dismissOverviewCommentAction}
                    onDone={() => setHidden((prev) => ({ ...prev, [comment.id]: true }))}
                  />
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--ink)]">
                {looksLikeHtml(comment.body) ? htmlToPlainText(comment.body) : comment.body}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState className="mt-4">
          No open comments. Mentions that still need a reply or reaction will show up here.
        </EmptyState>
      )}
    </section>
  );
}

function CommentAction({
  workspaceSlug,
  commentId,
  label,
  pendingLabel,
  action,
  onDone,
}: {
  workspaceSlug: string;
  commentId: string;
  label: string;
  pendingLabel: string;
  action: (
    prev: { error?: string; success?: string } | null,
    formData: FormData,
  ) => Promise<{ error?: string; success?: string } | null>;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setPending(true);
        setError(null);
        startTransition(async () => {
          const result = await action(null, data);
          setPending(false);
          if (result?.error) setError(result.error);
          else onDone();
        });
      }}
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="comment_id" value={commentId} />
      <button
        type="submit"
        disabled={pending}
        className={`${secondaryButtonClass} h-8 px-2.5 py-0 text-xs`}
      >
        {pending ? pendingLabel : label}
      </button>
      {error ? (
        <span role="alert" className="text-xs text-red-700">
          {error}
        </span>
      ) : null}
    </form>
  );
}
